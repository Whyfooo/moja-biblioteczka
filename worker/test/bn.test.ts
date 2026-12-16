import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanText, fetchRecords, parseHeightMm, parsePages, parseRecord, parseVolume } from "../src/bn.ts";
import { fakeBn } from "./helpers.ts";

const first = async (isbn: string) => {
  const [{ id, isbns, ...rest }] = await fetchRecords(isbn, fakeBn());
  return rest;
};

test("volume number in 245 (ERASED 1, Zerowa Maria 6 and [4])", async () => {
  assert.deepEqual(await first("9788380012080"), {
    series: "Erased", volume: 1, volumeTitle: null, publisher: "Wydawnictwo Studio JG", year: 2017, pages: 196, heightMm: 190,
  });
  assert.deepEqual(await first("9788365229939"), {
    series: "Zerowa Maria i puste pudełko", volume: 6, volumeTitle: null, publisher: "Waneko", year: 2016, pages: 162, heightMm: 200,
  });
  assert.equal((await first("9788365229915")).volume, 4);
});

test("volume number in 490 (Bleach 71): series from 490, 245 is the volume title", async () => {
  assert.deepEqual(await first("9788374716710"), {
    series: "Bleach", volume: 71, volumeTitle: "Baby, hold your hand",
    publisher: 'Shin Yasuda, Publishing House "J. P. Fantastica"', year: 2022, pages: 192, heightMm: 170,
  });
});

test("book catalogued under the old ISBN-10 is found by its ISBN-13 (Chobits 1)", async () => {
  const calls: string[] = [];
  const records = await fetchRecords("9788389505149", fakeBn(calls));
  assert.deepEqual(calls.sort(), ["8389505142", "9788389505149"]);
  assert.equal(records.length, 1);
  assert.deepEqual([records[0].series, records[0].volume], ["Chobits", 1]);
});

test("unknown ISBN gives an empty list; records without the asked ISBN are ignored", async () => {
  assert.deepEqual(await fetchRecords("9781975324193", fakeBn()), []);
  const other = fakeBn([], { "9781975324193": [{ id: 1, marc: { fields: [{ "020": { subfields: [{ a: "9788380012080" }] } }] } }] });
  assert.deepEqual(await fetchRecords("9781975324193", other), []);
});

test("parseVolume", () => {
  const cases: [string | undefined, number | null][] = [
    ["6 /", 6], ["[4] /", 4], ["(4) /", 4], ["T. 1,", 1], ["[T. 3] /", 3], ["[T.] 9 /", 9], ["t. 71", 71],
    ["Vol. 1,", 1], ["Cz. 2 /", 2], ["album 1", 1], ["Część 2 /", 2], ["T. 10,5 /", 10.5], ["6.5", 6.5], ["0 /", 0],
    ["T. 1-2 /", null], ["1/2", null], ["", null], [undefined, null], ["II", null], ["3.25", null], ["Rok 2016", null],
  ];
  for (const [text, expected] of cases) assert.equal(parseVolume(text), expected, String(text));
});

test("parsePages", () => {
  const cases: [string | undefined, number | null][] = [
    ["151, [45] stron :", 196], ["178, [3] s. :", 181], ["191, [1] strona :", 192], ["[160] s. :", 160],
    ["197, 3 s. :", 200], ["[2], 190, [4] s. :", 196], ["195 stron ;", 195],
    ["181, [7] stron, [1] karta tablic złożona :", 188], ["173, [3] strony, [1] karta tablic luzem :", 176],
    ["268, [1] s. (w tym złoż.) :", 269],
    ["Strony [3], 6-207, [3], [1] karta tablic złożona :", null], ["225 [właściwie 219], [1] strona (w tym 4) :", null],
    ["2 t. w 1 wol. (217, [3] ; [9], 230-368 s.) :", null], ["1 CD (7 godz. 14 min) :", null], ["", null], [undefined, null],
  ];
  for (const [text, expected] of cases) assert.equal(parsePages(text), expected, String(text));
});

test("parseHeightMm", () => {
  const cases: [string | undefined, number | null][] = [
    ["19 cm.", 190], ["17 cm,", 170], ["20,5 cm", 205], ["21 x 15 cm", 210], ["20-25 cm", null], ["3 cm", null], ["", null], [undefined, null],
  ];
  for (const [text, expected] of cases) assert.equal(parseHeightMm(text), expected, String(text));
});

test("texts: no HTML, control or invisible characters, at most 200 characters", () => {
  assert.equal(cleanText("A<script>alert(1)</script>\u0000B\u202e\u200b\n C"), "A alert(1) B C");
  assert.equal(cleanText("<img src=x onerror=alert(1)"), "img src=x onerror=alert(1)");
  assert.equal(cleanText("\u0098The \u009cEnd"), "The End");
  assert.equal([...cleanText("😀".repeat(300))!].length, 200);
  assert.equal(cleanText(" \u200b "), null);
});

test("publisher without cataloguer's brackets, title brackets kept", () => {
  const r = parseRecord({ id: 1, marc: { fields: [{ "245": { subfields: [{ a: "[Oshi no Ko]." }, { n: "2 /" }] } }, { "264": { subfields: [{ b: "[Studio JG]," }] } }] } });
  assert.deepEqual([r?.series, r?.volume, r?.publisher], ["[Oshi no Ko]", 2, "Studio JG"]);
});

test("malformed records do not crash", () => {
  for (const raw of [null, 5, {}, { id: 1 }, { id: 1, marc: null }, { id: 1, marc: { fields: "x" } }]) assert.equal(parseRecord(raw), null);
  const r = parseRecord({ id: 1, marc: { fields: [null, 3, { "245": null }, { "245": { subfields: [null, { a: 7 }] } }, { "020": { subfields: "x" } }] } });
  assert.deepEqual(r, {
    id: "1", series: null, volume: null, volumeTitle: null, publisher: null, year: null, pages: null, heightMm: null, isbns: [],
  });
});

test("BN failures throw an UpstreamError without details", async () => {
  const reply = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;
  const failing = (async () => { throw new Error("secret detail"); }) as unknown as typeof fetch;
  await assert.rejects(fetchRecords("9788380012080", reply("", 500)), /^Error: bn: HTTP 500$/);
  await assert.rejects(fetchRecords("9788380012080", reply("<html>")), /bn: invalid JSON/);
  await assert.rejects(fetchRecords("9788380012080", reply("{}")), /bn: unexpected response/);
  await assert.rejects(fetchRecords("9788380012080", reply(" ".repeat(2 * 1024 * 1024 + 1))), /bn: response too large/);
  await assert.rejects(fetchRecords("9788380012080", failing), /^Error: bn: network error or timeout$/);
});
