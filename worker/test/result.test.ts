import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanIsbn, parseScanResult } from "../src/result.ts";

test("valid answer passes through, half volumes kept", () => {
  const r = parseScanResult(
    JSON.stringify({ title: "Oregairu", volume: 10.5, publisher: "Yen On", isbn: "978-0-316-31229-5", confidence: 0.9 }),
  );
  assert.deepEqual(r, { title: "Oregairu", volume: 10.5, publisher: "Yen On", isbn: "9780316312295", confidence: 0.9 });
});

test("non-JSON or non-object answers are rejected", () => {
  assert.equal(parseScanResult("not json"), null);
  assert.equal(parseScanResult("[1,2]"), null);
  assert.equal(parseScanResult("null"), null);
  assert.equal(parseScanResult(undefined), null);
});

test("bad fields become null, extra fields dropped", () => {
  const r = parseScanResult(
    JSON.stringify({ title: "  ", volume: -3, publisher: 42, isbn: "1234567890123", confidence: "high", evil: "<script>" }),
  );
  assert.deepEqual(r, { title: null, volume: null, publisher: null, isbn: null, confidence: null });
});

test("volume: strings and commas accepted, odd fractions rejected", () => {
  const vol = (v: unknown) => parseScanResult(JSON.stringify({ volume: v }))?.volume;
  assert.equal(vol("7,5"), 7.5);
  assert.equal(vol(71), 71);
  assert.equal(vol(3.25), null);
  assert.equal(vol(0), null);
  assert.equal(vol(1e6), null);
});

test("confidence is clamped to 0..1", () => {
  assert.equal(parseScanResult(JSON.stringify({ confidence: 1.7 }))?.confidence, 1);
  assert.equal(parseScanResult(JSON.stringify({ confidence: -1 }))?.confidence, 0);
});

test("text is trimmed, control chars removed, overlong text dropped", () => {
  assert.equal(parseScanResult(JSON.stringify({ title: " Berserk\n\t Deluxe " }))?.title, "Berserk Deluxe");
  assert.equal(parseScanResult(JSON.stringify({ title: "x".repeat(201) }))?.title, null);
});

test("ISBN checksum and normalisation", () => {
  assert.equal(cleanIsbn("ISBN 978-83-7471-123-?"), null);
  assert.equal(cleanIsbn("ISBN-13: 978-0-306-40615-7"), "9780306406157");
  assert.equal(cleanIsbn("978-0-306-40615-8"), null);
  assert.equal(cleanIsbn("0-8044-2957-x"), "080442957X");
  assert.equal(cleanIsbn("0-8044-2957-5"), null);
  assert.equal(cleanIsbn(9780306406157), null);
});
