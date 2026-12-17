import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchRecords } from "../src/bn.ts";
import { classify } from "../src/choose.ts";
import type { Env } from "../src/env.ts";
import { handle } from "../src/index.ts";
import { isbn10From13 } from "../src/isbn.ts";
import type { SeriesPortion } from "../src/series.ts";
import { bnFixtures, fakeBn } from "./helpers.ts";

const env: Env = {
  FIREBASE_PROJECT_ID: "p", OWNER_UID: "u", ALLOWED_ORIGINS: "https://whyfooo.github.io", MISTRAL_MODEL: "m", MISTRAL_API_KEY: "k",
};
const CHAINSAW = "9788380969223";
const allow = async () => ({ ok: true }) as const;

function req(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://w.example/series", {
    method: "POST", headers: { Origin: "https://whyfooo.github.io", "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
async function ask(isbn: string, since?: string, fetchImpl = fakeBn()): Promise<SeriesPortion> {
  const r = await handle(req({ isbn, ...(since && { since }) }), env, { verify: allow, fetchImpl });
  assert.equal(r.status, 200);
  return (await r.json()) as SeriesPortion;
}

test("Chainsaw Man in two portions, volume 22 with its own ISBN", async () => {
  const first = await ask(CHAINSAW);
  assert.equal(first.records.length, 40);
  assert.deepEqual(first.records[39], {
    volume: 22, volumeTitle: null, year: 2026, pages: 192, heightMm: 200,
    isbns: [{ isbn: "9788383894959", series: false }, { isbn: CHAINSAW, series: true }],
  });
  assert.equal(first.next, "1000007928889");
  const second = await ask(CHAINSAW, first.next!);
  assert.deepEqual([second.records.length, second.next], [5, null]);
});

test("a number that BN lists in several volumes is shared in /lookup", async () => {
  const shared = { "9788380969254": bnFixtures[CHAINSAW].filter((b) => JSON.stringify(b).includes("9788380969254")) };
  assert.equal(classify("9788380969254", await fetchRecords("9788380969254", fakeBn([], shared))), "shared");
});

test("the old number is asked for too; an unknown one gives nothing", async () => {
  assert.ok((await ask("9788389505132")).records.length > 1); // Chobits, catalogued as ISBN-10
  assert.deepEqual(await ask("9781975324193"), { records: [], next: null });
});

test("portions: both forms of the number in one order, nothing lost or repeated, the address from the answer is not followed", async () => {
  const bib = (id: number) => ({
    id, publicationYear: "2020",
    marc: { fields: [{ "020": { subfields: [{ a: CHAINSAW }] } }, { "245": { subfields: [{ a: "S" }, { n: String(id) }] } }] },
  });
  const range = (from: number, count: number, step = 1) => Array.from({ length: count }, (_, i) => bib(from + i * step));
  const run = async (data: Record<string, unknown[]>) => {
    const urls: string[] = [];
    const bn = fakeBn([], data);
    const fetchImpl = (async (url: string) => { urls.push(url); return bn(url); }) as unknown as typeof fetch;
    const volumes: (number | null)[] = [];
    let since: string | undefined;
    let portions = 0;
    do {
      const answer = await ask(CHAINSAW, since, fetchImpl);
      assert.ok(answer.records.length <= 40);
      volumes.push(...answer.records.map((r) => r.volume));
      since = answer.next ?? undefined;
      portions++;
    } while (since && portions < 20);
    assert.ok(urls.every((u) => u.startsWith("https://data.bn.org.pl/")));
    return { volumes, portions };
  };
  const old = isbn10From13(CHAINSAW)!;
  const mixed = await run({ [CHAINSAW]: range(1000, 60, 2), [old]: range(1001, 60, 2) });
  assert.deepEqual(mixed.volumes, Array.from({ length: 120 }, (_, i) => 1000 + i));
  const exact = await run({ [CHAINSAW]: range(1000, 40) });
  assert.deepEqual([exact.volumes.length, exact.portions], [40, 2]);
  assert.equal((await run({ [CHAINSAW]: range(1000, 39) })).portions, 1);
});

test("same protection as /lookup: 400, 401, 403, 413, 415, 502, and BN is not asked before the checks", async () => {
  const calls: string[] = [];
  const deps = { verify: allow, fetchImpl: fakeBn(calls) };
  for (const body of ["x", "null", "[]", {}, { isbn: 5 }, { isbn: "9788365229933" }, { isbn: [CHAINSAW] }, { isbn: `${CHAINSAW}&title=x` },
    { isbn: CHAINSAW, since: 5 }, { isbn: CHAINSAW, since: "1&limit=1" }]) {
    assert.equal((await handle(req(body), env, deps)).status, 400, JSON.stringify(body));
  }
  assert.equal((await handle(req({ isbn: CHAINSAW }), env, { fetchImpl: deps.fetchImpl })).status, 401);
  const other = async () => ({ ok: false, status: 403 }) as const;
  assert.equal((await handle(req({ isbn: CHAINSAW }), env, { ...deps, verify: other })).status, 403);
  assert.equal((await handle(req({ isbn: CHAINSAW }, { Origin: "https://evil.example" }), env, deps)).status, 403);
  assert.equal((await handle(req(" ".repeat(1025)), env, deps)).status, 413);
  assert.equal((await handle(req({ isbn: CHAINSAW }, { "Content-Type": "text/plain" }), env, deps)).status, 415);
  assert.deepEqual(calls, []);

  const original = console.error;
  console.error = () => {};
  try {
    const broken = (async () => new Response("secret", { status: 500 })) as unknown as typeof fetch;
    const r = await handle(req({ isbn: CHAINSAW }), env, { verify: allow, fetchImpl: broken });
    assert.deepEqual([r.status, await r.json()], [502, { error: "catalogue unavailable" }]);
  } finally {
    console.error = original;
  }
});
