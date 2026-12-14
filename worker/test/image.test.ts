import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesSignature, parseImageType, readLimited, toBase64 } from "../src/image.ts";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const WEBP = new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8 ")]);

test("content type parsing", () => {
  assert.equal(parseImageType("image/jpeg"), "image/jpeg");
  assert.equal(parseImageType("Image/PNG; charset=x"), "image/png");
  assert.equal(parseImageType("image/gif"), null);
  assert.equal(parseImageType(null), null);
});

test("signatures must match the declared type", () => {
  assert.ok(matchesSignature(JPEG, "image/jpeg"));
  assert.ok(matchesSignature(PNG, "image/png"));
  assert.ok(matchesSignature(WEBP, "image/webp"));
  assert.ok(!matchesSignature(PNG, "image/jpeg"));
  assert.ok(!matchesSignature(new TextEncoder().encode("<svg>"), "image/png"));
});

function stream(...chunks: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({
    start(c) {
      chunks.forEach((x) => c.enqueue(x));
      c.close();
    },
  });
}

test("readLimited stops above the limit", async () => {
  assert.equal(await readLimited(stream(new Uint8Array(6), new Uint8Array(6)), 10), null);
  const ok = await readLimited(stream(new Uint8Array([1, 2]), new Uint8Array([3])), 10);
  assert.deepEqual(ok, new Uint8Array([1, 2, 3]));
});

test("toBase64 matches Buffer for large input", () => {
  const big = new Uint8Array(100_000).map((_, i) => i % 256);
  assert.equal(toBase64(big), Buffer.from(big).toString("base64"));
});
