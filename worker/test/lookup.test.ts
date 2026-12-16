import { test } from "node:test";
import assert from "node:assert/strict";
import type { Env } from "../src/env.ts";
import { handle } from "../src/index.ts";
import { fakeBn } from "./helpers.ts";

const env: Env = {
  FIREBASE_PROJECT_ID: "p",
  OWNER_UID: "u",
  ALLOWED_ORIGINS: "https://whyfooo.github.io",
  MISTRAL_MODEL: "test-model",
  MISTRAL_API_KEY: "test-key",
};
const ORIGIN = "https://whyfooo.github.io";
const allow = async () => ({ ok: true }) as const;
const SERIES = "9788365229878";
const VOLUME = "9788365229939";

function req(body: unknown, init: { method?: string; origin?: string; type?: string; length?: string } = {}) {
  const method = init.method ?? "POST";
  const headers = new Headers({ Origin: init.origin ?? ORIGIN, "Content-Type": init.type ?? "application/json", Authorization: "Bearer x" });
  if (init.length) headers.set("Content-Length", init.length);
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return new Request("https://w.example/lookup", { method, headers, body: method === "POST" ? text : undefined });
}

async function quietly<T>(run: () => Promise<T>): Promise<T> {
  const original = console.error;
  console.error = () => {};
  try {
    return await run();
  } finally {
    console.error = original;
  }
}

test("Zerowa Maria 6 from the photo to the record: series ISBN, misprint and barcode", async () => {
  const mistral = (async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify({
        title: "Zerowa Maria i puste pudełko", volume: 6, publisher: "Waneko",
        isbns: ["978-83-65229-87-8", "978-83-65229-93-3", VOLUME], barcodeIsbn: VOLUME, confidence: 0.9,
      }) } }],
    })) as unknown as typeof fetch;
  const photo = new Request("https://w.example/scan", {
    method: "POST", headers: { "Content-Type": "image/jpeg" }, body: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
  });
  const scanned = (await (await handle(photo, env, { verify: allow, fetchImpl: mistral })).json()) as Record<string, unknown>;
  assert.equal(scanned.isbnsRead, 3);
  assert.deepEqual(scanned.isbns, [SERIES, VOLUME]);

  const r = await handle(req({ isbns: scanned.isbns, barcodeIsbn: scanned.barcodeIsbn }), env, { verify: allow, fetchImpl: fakeBn() });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.deepEqual(await r.json(), {
    chosen: VOLUME,
    reason: "single-volume",
    results: [
      { isbn: SERIES, kind: "series", record: { series: "Zerowa Maria i puste pudełko", publisher: "Waneko" } },
      { isbn: VOLUME, kind: "volume", record: {
        series: "Zerowa Maria i puste pudełko", volume: 6, volumeTitle: null, publisher: "Waneko",
        year: 2016, pages: 162, heightMm: 200, heightSource: "bn",
        relatedIsbns: [{ isbn: SERIES, series: true }],
      } },
    ],
  });
});

test("the volume wins without a barcode hint and in any order", async () => {
  const r = await handle(req({ isbns: [VOLUME, SERIES] }), env, { verify: allow, fetchImpl: fakeBn() });
  assert.equal(((await r.json()) as { chosen: string }).chosen, VOLUME);
});

test("not found is a normal 200 answer", async () => {
  const r = await handle(req({ isbns: ["9781975324193"] }), env, { verify: allow, fetchImpl: fakeBn() });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { chosen: null, reason: "not-found", results: [{ isbn: "9781975324193", kind: "none", record: null }] });
});

test("duplicates (also as ISBN-10) are asked for once", async () => {
  const calls: string[] = [];
  await handle(req({ isbns: ["8389505142", "978-83-89505-14-9"] }), env, { verify: allow, fetchImpl: fakeBn(calls) });
  assert.deepEqual(calls.sort(), ["8389505142", "9788389505149"]);
});

test("bad bodies: 400 and BN is not asked", async () => {
  const calls: string[] = [];
  const bodies: unknown[] = [
    "not json", "null", "[]", {}, { isbns: [] }, { isbns: VOLUME }, { isbns: ["9788365229933"] }, { isbns: [VOLUME, 5] },
    { isbns: ["5901234123457"] }, { isbns: Array(6).fill(VOLUME) }, { isbns: [VOLUME], barcodeIsbn: "9788365229933" },
    { isbns: [`${VOLUME}&title=x`] },
  ];
  for (const body of bodies) {
    const r = await handle(req(body), env, { verify: allow, fetchImpl: fakeBn(calls) });
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.deepEqual(calls, []);
});

test("401 without a token (real check), 403 for another user or origin, and BN is not asked", async () => {
  const calls: string[] = [];
  const fetchImpl = fakeBn(calls);
  const anonymous = req({ isbns: [VOLUME] });
  anonymous.headers.delete("Authorization");
  assert.equal((await handle(anonymous, env, { fetchImpl })).status, 401);
  const other = async () => ({ ok: false, status: 403 }) as const;
  assert.equal((await handle(req({ isbns: [VOLUME] }), env, { verify: other, fetchImpl })).status, 403);
  const foreign = await handle(req({ isbns: [VOLUME] }, { origin: "https://evil.example" }), env, { verify: allow, fetchImpl });
  assert.equal(foreign.status, 403);
  assert.equal(foreign.headers.get("Access-Control-Allow-Origin"), null);
  assert.deepEqual(calls, []);
});

test("preflight 204, GET 405, wrong type 415, too large 413", async () => {
  const deps = { verify: allow, fetchImpl: fakeBn() };
  assert.equal((await handle(req(null, { method: "OPTIONS" }), env, deps)).status, 204);
  assert.equal((await handle(req(null, { method: "GET" }), env, deps)).status, 405);
  assert.equal((await handle(req({ isbns: [VOLUME] }, { type: "text/plain" }), env, deps)).status, 415);
  assert.equal((await handle(req({ isbns: [VOLUME] }, { length: "5000" }), env, deps)).status, 413);
  assert.equal((await handle(req(" ".repeat(1025)), env, deps)).status, 413);
});

test("one failed BN query fails the lookup: generic 502", async () => {
  const good = fakeBn();
  const broken: Record<string, () => Promise<Response>> = {
    http: async () => new Response("secret", { status: 500 }),
    timeout: async () => { throw new DOMException("timed out", "TimeoutError"); },
    json: async () => new Response("<html>"),
  };
  for (const [name, reply] of Object.entries(broken)) {
    const fetchImpl = (async (url: string) => (url.includes(VOLUME) ? reply() : good(url))) as unknown as typeof fetch;
    const r = await quietly(() => handle(req({ isbns: [SERIES, VOLUME] }), env, { verify: allow, fetchImpl }));
    assert.equal(r.status, 502, name);
    assert.deepEqual(await r.json(), { error: "catalogue unavailable" });
  }
});
