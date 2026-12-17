import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchRecords, type BnRecord } from "../src/bn.ts";
import { classify } from "../src/choose.ts";
import type { Env } from "../src/env.ts";
import { handle } from "../src/index.ts";
import { seriesVolumes, type SeriesAnswer } from "../src/series.ts";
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
async function ask(isbn: string, fetchImpl = fakeBn()): Promise<SeriesAnswer> {
  const r = await handle(req({ isbn }), env, { verify: allow, fetchImpl });
  assert.equal(r.status, 200);
  return (await r.json()) as SeriesAnswer;
}

test("Chainsaw Man 22 from the series ISBN, although its record is the 40th", async () => {
  const answer = await ask(CHAINSAW);
  assert.deepEqual([answer.kind, answer.publisher, answer.truncated], ["series", "Waneko", false]);
  assert.deepEqual(answer.volumes.map((v) => v.volume), Array.from({ length: 22 }, (_, i) => i + 1));
  assert.deepEqual(answer.volumes[21], {
    volume: 22, isbn: "9788383894959", volumeTitle: null, year: 2026, pages: 192, otherPages: [], heightMm: 200,
  });
});

test("an ISBN that BN lists in several volumes is given to none of them", async () => {
  const { volumes } = await ask(CHAINSAW);
  const isbn = (n: number) => volumes[n - 1].isbn;
  assert.deepEqual([3, 4, 5].map(isbn), [null, "9788380969261", null]); // 9788380969254 is in 3, 4 and 5
  assert.deepEqual([11, 14].map(isbn), [null, "9788382424546"]);
  assert.ok(volumes.every((v) => v.isbn !== CHAINSAW && v.pages));
  const shared = { "9788380969254": bnFixtures[CHAINSAW].filter((b) => JSON.stringify(b).includes("9788380969254")) };
  assert.equal(classify("9788380969254", await fetchRecords("9788380969254", fakeBn([], shared))), "shared");
});

test("Zerowa Maria: the series note is only in some records", async () => {
  const { volumes } = await ask("9788365229878");
  assert.deepEqual(volumes.map((v) => [v.volume, v.isbn, v.pages])[5], [6, "9788365229939", 162]);
  assert.equal(volumes.length, 7);
});

test("the old number is asked for too; a volume ISBN and an unknown one give no volumes", async () => {
  assert.ok((await ask("9788389505132")).volumes.length > 1); // Chobits, catalogued as ISBN-10
  const one = await ask("9788365229939");
  assert.deepEqual([one.kind, one.volumes], ["volume", []]);
  assert.deepEqual(await ask("9781975324193"), { kind: "none", series: null, publisher: null, truncated: false, volumes: [] });
});

test("page counts that differ: the newest record first, the rest listed", () => {
  const rec = (id: string, year: number, pages: number | null): BnRecord => ({
    id, series: "S", volume: 6, volumeTitle: null, publisher: "P", year, pages, heightMm: null, isbns: [{ isbn: "9788365229939", series: false }],
  });
  const [v] = seriesVolumes(CHAINSAW, [rec("1", 2015, 217), rec("2", 2020, 218), rec("3", 2018, null)]);
  assert.deepEqual([v.pages, v.otherPages, v.isbn], [218, [217], "9788365229939"]);
  assert.equal(seriesVolumes(CHAINSAW, [rec("1", 2015, 217), rec("2", 2020, null)])[0].pages, 217);
});

test("paging: continues after the last ID, never follows the address from the answer, stops after 3 pages", async () => {
  const many = (count: number) => Array.from({ length: count }, (_, i) => ({
    id: 1000 + i, publicationYear: "2020",
    marc: { fields: [{ "020": { subfields: [{ a: CHAINSAW }, { q: "(seria)" }] } }, { "245": { subfields: [{ a: "S" }, { n: String(i + 1) }] } }] },
  }));
  const run = async (count: number) => {
    const urls: string[] = [];
    const bn = fakeBn([], { [CHAINSAW]: many(count) });
    const answer = await ask(CHAINSAW, (async (url: string) => { urls.push(url); return bn(url); }) as unknown as typeof fetch);
    return { answer, pages: urls.filter((u) => u.includes(CHAINSAW)) };
  };
  const two = await run(150);
  assert.equal(two.answer.volumes.length, 150);
  assert.equal(two.answer.truncated, false);
  assert.match(two.pages[1], /^https:\/\/data\.bn\.org\.pl\/.*limit=100&sinceId=1100$/);
  const exact = await run(100);
  assert.deepEqual([exact.answer.volumes.length, exact.answer.truncated, exact.pages.length], [100, false, 2]);
  const big = await run(400);
  assert.deepEqual([big.answer.volumes.length, big.answer.truncated, big.pages.length], [300, true, 3]);
});

test("same protection as /lookup: 400, 401, 403, 413, 415, 502, and BN is not asked before the checks", async () => {
  const calls: string[] = [];
  const deps = { verify: allow, fetchImpl: fakeBn(calls) };
  for (const body of ["x", "null", "[]", {}, { isbn: 5 }, { isbn: "9788365229933" }, { isbn: [CHAINSAW] }, { isbn: `${CHAINSAW}&title=x` }]) {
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
