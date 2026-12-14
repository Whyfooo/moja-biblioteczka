import { test } from "node:test";
import assert from "node:assert/strict";
import { corsHeaders, parseAllowedOrigins } from "../src/cors.ts";

const allowed = parseAllowedOrigins(" https://whyfooo.github.io , http://localhost:5500,");

test("allowed origin gets CORS headers", () => {
  const h = corsHeaders("https://whyfooo.github.io", allowed);
  assert.equal(h["Access-Control-Allow-Origin"], "https://whyfooo.github.io");
  assert.equal(h.Vary, "Origin");
});

test("other origins get none (exact match only)", () => {
  assert.deepEqual(corsHeaders("https://evil.example", allowed), {});
  assert.deepEqual(corsHeaders("https://whyfooo.github.io.evil.example", allowed), {});
  assert.deepEqual(corsHeaders("http://whyfooo.github.io", allowed), {});
  assert.deepEqual(corsHeaders(null, allowed), {});
});
