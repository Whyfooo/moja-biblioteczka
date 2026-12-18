import { test } from "node:test";
import assert from "node:assert/strict";
import { handle } from "../src/index.ts";
import type { Env } from "../src/env.ts";

const env: Env = {
  FIREBASE_PROJECT_ID: "p",
  OWNER_UID: "u",
  ALLOWED_ORIGINS: "https://whyfooo.github.io",
  MISTRAL_MODEL: "test-model",
  MISTRAL_API_KEY: "test-key",
};
const ORIGIN = "https://whyfooo.github.io";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const allow = async () => ({ ok: true }) as const;
const deny401 = async () => ({ ok: false, status: 401 }) as const;
const deny403 = async () => ({ ok: false, status: 403 }) as const;

function mistralReply(content: string, status = 200): typeof fetch {
  return (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status })) as unknown as typeof fetch;
}

function req(init: { method?: string; origin?: string | null; type?: string; body?: Uint8Array; length?: string; path?: string } = {}) {
  const headers = new Headers();
  if (init.origin !== null) headers.set("Origin", init.origin ?? ORIGIN);
  headers.set("Content-Type", init.type ?? "image/jpeg");
  if (init.length) headers.set("Content-Length", init.length);
  headers.set("Authorization", "Bearer x");
  return new Request(`https://w.example${init.path ?? "/scan"}`, {
    method: init.method ?? "POST",
    headers,
    body: (init.method ?? "POST") === "POST" ? (init.body ?? JPEG) : undefined,
  });
}

test("preflight from allowed origin", async () => {
  const r = await handle(req({ method: "OPTIONS" }), env);
  assert.equal(r.status, 204);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);
});

test("foreign origin: 403 and no CORS headers", async () => {
  const r = await handle(req({ origin: "https://evil.example" }), env, { verify: allow });
  assert.equal(r.status, 403);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), null);
});

test("auth failures map to 401 / 403", async () => {
  assert.equal((await handle(req(), env, { verify: deny401 })).status, 401);
  assert.equal((await handle(req(), env, { verify: deny403 })).status, 403);
});

test("size and type limits", async () => {
  assert.equal((await handle(req({ length: String(3 * 1024 * 1024) }), env, { verify: allow })).status, 413);
  const big = new Uint8Array(2 * 1024 * 1024 + 1);
  big.set(JPEG);
  assert.equal((await handle(req({ body: big }), env, { verify: allow })).status, 413);
  assert.equal((await handle(req({ type: "image/gif" }), env, { verify: allow })).status, 415);
  assert.equal((await handle(req({ type: "image/png" }), env, { verify: allow })).status, 415);
});

test("success returns the validated result", async () => {
  const r = await handle(req(), env, {
    verify: allow,
    fetchImpl: mistralReply(JSON.stringify({ author: "Tite Kubo", title: "Bleach", volume: 71, publisher: null, isbns: ["9788374716710"], barcodeIsbn: null, confidence: 0.8 })),
  });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { author: "Tite Kubo", title: "Bleach", volume: 71, publisher: null, isbns: ["9788374716710"], isbnsRead: 1, barcodeIsbn: null, confidence: 0.8 });
});

test("Mistral errors and garbage → 502 with a generic message", async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    for (const f of [mistralReply("{}", 500), mistralReply("sorry, I cannot"), (async () => { throw new Error("net"); }) as unknown as typeof fetch]) {
      const r = await handle(req(), env, { verify: allow, fetchImpl: f });
      assert.equal(r.status, 502);
      assert.deepEqual(await r.json(), { error: "recognition service unavailable" });
    }
  } finally {
    console.error = quiet;
  }
});

test("other paths and methods", async () => {
  assert.equal((await handle(req({ path: "/" }), env)).status, 404);
  assert.equal((await handle(req({ method: "GET" }), env)).status, 405);
});
