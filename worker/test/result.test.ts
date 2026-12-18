import { test } from "node:test";
import assert from "node:assert/strict";
import { parseScanResult } from "../src/result.ts";

test("valid answer passes through, half volumes kept", () => {
  const r = parseScanResult(
    JSON.stringify({ title: "Oregairu", volume: 10.5, publisher: "Yen On", isbns: ["978-0-316-31229-5"], barcodeIsbn: null, confidence: 0.9 }),
  );
  assert.deepEqual(r, { author: null, title: "Oregairu", volume: 10.5, publisher: "Yen On", isbns: ["9780316312295"], isbnsRead: 1, barcodeIsbn: null, confidence: 0.9 });
});

test("non-JSON or non-object answers are rejected", () => {
  assert.equal(parseScanResult("not json"), null);
  assert.equal(parseScanResult("[1,2]"), null);
  assert.equal(parseScanResult("null"), null);
  assert.equal(parseScanResult(undefined), null);
});

test("bad fields become null, extra fields dropped", () => {
  const r = parseScanResult(
    JSON.stringify({ title: "  ", volume: -3, publisher: 42, isbns: "1234567890123", barcodeIsbn: 5, confidence: "high", evil: "<script>" }),
  );
  assert.deepEqual(r, { author: null, title: null, volume: null, publisher: null, isbns: [], isbnsRead: 0, barcodeIsbn: null, confidence: null });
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

test("the author is never the title", () => {
  const read = (title: unknown, author: unknown) => {
    const r = parseScanResult(JSON.stringify({ title, author }));
    return [r?.title, r?.author];
  };
  assert.deepEqual(read("Chainsaw Man", "Tatsuki Fujimoto"), ["Chainsaw Man", "Tatsuki Fujimoto"]);
  assert.deepEqual(read("Tatsuki Fujimoto", "Tatsuki Fujimoto"), [null, "Tatsuki Fujimoto"]);
  assert.deepEqual(read("FUJIMOTO TATSUKI", "Tatsuki Fujimoto"), [null, "Tatsuki Fujimoto"]);
  assert.deepEqual(read("Yūki Tabata", "Johnny Onda, Yuki Tabata"), [null, "Johnny Onda, Yuki Tabata"]);
  assert.deepEqual(read("Tatsuki Fujimoto", null), ["Tatsuki Fujimoto", null]);
  assert.deepEqual(read("呪術廻戦", "芥見下々"), ["呪術廻戦", "芥見下々"]);
  assert.deepEqual(read("!!!", "???"), ["!!!", "???"]);
  assert.deepEqual(read("Lorem", 7), ["Lorem", null]);
});

test("text is trimmed, control chars removed, overlong text dropped", () => {
  assert.equal(parseScanResult(JSON.stringify({ title: " Berserk\n\t Deluxe " }))?.title, "Berserk Deluxe");
  assert.equal(parseScanResult(JSON.stringify({ title: "x".repeat(201) }))?.title, null);
});

const isbnsOf = (isbns: unknown, barcodeIsbn: unknown = null) => {
  const r = parseScanResult(JSON.stringify({ isbns, barcodeIsbn }));
  assert.ok(r);
  return { isbns: r.isbns, isbnsRead: r.isbnsRead, barcodeIsbn: r.barcodeIsbn };
};

test("several ISBNs: invalid ones are dropped but counted (Zerowa Maria 6)", () => {
  assert.deepEqual(isbnsOf(["978-83-65229-87-8", "978-83-65229-93-3", "9788365229939"], "9788365229939"), {
    isbns: ["9788365229878", "9788365229939"],
    isbnsRead: 3,
    barcodeIsbn: "9788365229939",
  });
});

test("the same number in two notations counts once, also as ISBN-10", () => {
  assert.deepEqual(isbnsOf(["0-306-40615-2", "978-0-306-40615-7"], "9780306406157"), {
    isbns: ["9780306406157"],
    isbnsRead: 1,
    barcodeIsbn: "9780306406157",
  });
});

test("barcode number missing from the list is added, an invalid one is only counted", () => {
  assert.deepEqual(isbnsOf([], "9788365229939"), { isbns: ["9788365229939"], isbnsRead: 1, barcodeIsbn: "9788365229939" });
  assert.deepEqual(isbnsOf([], "9788365229933"), { isbns: [], isbnsRead: 1, barcodeIsbn: null });
});

test("entries without digits or of another type are ignored", () => {
  assert.deepEqual(isbnsOf(["", "ISBN", null, 9788365229939, {}]), { isbns: [], isbnsRead: 0, barcodeIsbn: null });
});

test("at most 5 ISBNs, the barcode number always among them", () => {
  const many = ["9788365229878", "9788365229885", "9788365229892", "9788365229908", "9788365229915", "9788365229922"];
  const r = isbnsOf(many, "9788365229922");
  assert.deepEqual(r.isbns, [...many.slice(0, 4), "9788365229922"]);
  assert.equal(r.isbnsRead, 6);
});
