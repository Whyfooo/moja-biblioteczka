import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchRecords, type BnRecord } from "../src/bn.ts";
import { chooseIsbn, classify } from "../src/choose.ts";
import { fakeBn } from "./helpers.ts";

const A = "9788365229939";
const B = "9788380012080";

let nextId = 1;
function rec(isbns: string[], extra: Partial<BnRecord> = {}): BnRecord {
  return {
    id: `r${nextId++}`, series: "S", volume: null, volumeTitle: null, publisher: "P", year: 2020, pages: 100, heightMm: 190,
    isbns: isbns.map((isbn) => ({ isbn, series: false })), ...extra,
  };
}
const pick = (found: Record<string, BnRecord[]>, barcode: string | null = null) => {
  const { chosen, reason } = chooseIsbn(Object.entries(found).map(([isbn, records]) => ({ isbn, records })), barcode);
  return [chosen, reason];
};

test("real records: series ISBN vs volume ISBN", async () => {
  const kind = async (isbn: string) => classify(isbn, await fetchRecords(isbn, fakeBn()));
  assert.equal(await kind("9788365229878"), "series"); // Zerowa Maria
  assert.equal(await kind("9788374711678"), "series"); // Bleach
  assert.equal(await kind("9788389505132"), "series"); // Chobits, catalogued as ISBN-10
  assert.equal(await kind("9788365229939"), "volume");
  assert.equal(await kind("9788374716710"), "volume");
  assert.equal(await kind("9788389505149"), "volume");
  assert.equal(await kind("9781975324193"), "none");
});

test("a series ISBN is recognised by its note even when only one volume is out", () => {
  assert.equal(classify(A, [rec([], { volume: 1, isbns: [{ isbn: A, series: true }, { isbn: B, series: false }] })]), "series");
});

test("exactly one volume ISBN wins, whatever the barcode says", () => {
  assert.deepEqual(pick({ [A]: [rec([A], { volume: 6 })], [B]: [] }, B), [A, "single-volume"]);
  assert.deepEqual(pick({ [A]: [rec([A], { volume: 6 })], [B]: [rec([B])] }, B), [A, "single-volume"]);
});

test("two ISBNs of one record: barcode decides, otherwise nothing", () => {
  const r = rec([A, B], { volume: 1 });
  assert.deepEqual(pick({ [A]: [r], [B]: [r] }, B), [B, "barcode"]);
  assert.deepEqual(pick({ [A]: [r], [B]: [r] }), [null, "same-record"]);
});

test("two different volumes: nothing chosen, even with a barcode hint", () => {
  assert.deepEqual(pick({ [A]: [rec([A], { volume: 1 })], [B]: [rec([B], { volume: 2 })] }, A), [null, "different-books"]);
});

test("no volume number: a single unnumbered record wins", () => {
  assert.deepEqual(pick({ [A]: [rec([A])], [B]: [] }), [A, "single-unnumbered"]);
  assert.deepEqual(pick({ [A]: [rec([A])], [B]: [rec([B])] }), [null, "different-books"]);
});

test("series only, also next to an unknown number; nothing known at all", () => {
  const series = [rec([A], { volume: 1 }), rec([A], { volume: 2 })];
  assert.deepEqual(pick({ [A]: series }), [null, "series-only"]);
  assert.deepEqual(pick({ [A]: series, [B]: [] }, B), [null, "series-only"]);
  assert.deepEqual(pick({ [A]: [], [B]: [] }, B), [null, "not-found"]);
});

test("a volume ISBN that BN lists in several volumes is shared, not a series ISBN", () => {
  const S = "9788380969223";
  const record = (volume: number, marked = true) => rec([], { volume, isbns: [{ isbn: A, series: false }, { isbn: S, series: marked }] });
  const records = [record(3), record(4), record(5, false)];
  assert.equal(classify(A, records), "shared");
  assert.equal(classify(S, records), "series");
  const alone = chooseIsbn([{ isbn: A, records }], A);
  assert.deepEqual([alone.chosen, alone.reason], [null, "series-only"]);
  assert.deepEqual(alone.results[0], { isbn: A, kind: "shared", record: { series: "S", publisher: "P", relatedIsbns: [{ isbn: S, series: true }] } });
  // Without a marked number in every record nothing proves the mistake.
  assert.equal(classify(A, [...records, rec([A], { volume: 6 })]), "series");
});

test("unnumbered records with different titles share a series ISBN", () => {
  assert.equal(classify(A, [rec([A], { series: "X" }), rec([A], { series: "Y" })]), "series");
});

test("several records of one volume: data from the newest", () => {
  const records = [rec([A], { volume: 3, year: 2010, pages: 1 }), rec([A], { volume: 3, year: 2018, pages: 2 }), rec([A], { year: 2020, pages: 3 })];
  const { chosen, results } = chooseIsbn([{ isbn: A, records }], null);
  assert.equal(chosen, A);
  assert.equal(results[0].kind === "volume" && results[0].record.pages, 2);
});

test("related ISBNs: merged from all records, marked ones first, at most 10, never the number itself", async () => {
  const related = async (isbn: string) => {
    const { results } = chooseIsbn([{ isbn, records: await fetchRecords(isbn, fakeBn()) }], null);
    return results[0].kind === "volume" ? results[0].record.relatedIsbns : null;
  };
  assert.deepEqual(await related("9788374716710"), [{ isbn: "9788374711678", series: true }]); // Bleach 71
  assert.deepEqual(await related("9788365229915"), [{ isbn: "9788365229878", series: false }]); // no note in the record
  assert.deepEqual(await related(B), []);

  const marked = rec([], { volume: 1, isbns: [{ isbn: A, series: false }, { isbn: B, series: true }] });
  const many = rec([A, B, ...Array.from({ length: 12 }, (_, i) => `x${i}`)], { volume: 1 });
  const { results } = chooseIsbn([{ isbn: A, records: [many, marked] }], null);
  const list = results[0].kind === "volume" ? results[0].record.relatedIsbns : [];
  assert.equal(list.length, 10);
  assert.deepEqual(list[0], { isbn: B, series: true });
});

test("shape: height source, short series record, null record", () => {
  const r = chooseIsbn(
    [
      { isbn: A, records: [rec([A], { volume: 1, heightMm: null })] },
      { isbn: B, records: [rec([B], { volume: 1 }), rec([B], { volume: 2 })] },
      { isbn: "9781975324193", records: [] },
    ],
    null,
  );
  assert.deepEqual(r.results, [
    { isbn: A, kind: "volume", record: { series: "S", volume: 1, volumeTitle: null, publisher: "P", year: 2020, pages: 100, heightMm: null, heightSource: null, relatedIsbns: [] } },
    { isbn: B, kind: "series", record: { series: "S", publisher: "P" } },
    { isbn: "9781975324193", kind: "none", record: null },
  ]);
});
