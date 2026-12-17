import { readLimited } from "./image.ts";
import { cleanIsbn, isbn10From13 } from "./isbn.ts";
import { UpstreamError } from "./upstream.ts";

const BN_URL = "https://data.bn.org.pl/api/institutions/bibs.json";
const TIMEOUT_MS = 10_000;
/** Enough to tell a series ISBN (many records) from a volume ISBN. */
const MAX_RECORDS = 20;
/** The whole series: the largest page BN allows, and at most this many pages. */
const PAGE_SIZE = 100;
const MAX_PAGES = 3;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_TEXT = 200;

/** One catalogue record reduced to the values the admin form needs. */
export interface BnRecord {
  id: string;
  series: string | null;
  volume: number | null;
  /** Title of the volume itself when it differs from the series title. */
  volumeTitle: string | null;
  publisher: string | null;
  year: number | null;
  pages: number | null;
  /** From whole centimetres, so an approximation and not a measurement. */
  heightMm: number | null;
  /** ISBNs in the record; `series` = catalogued as the number of the whole series. */
  isbns: { isbn: string; series: boolean }[];
}

type Subfield = [code: string, value: string];

/** Plain text from the catalogue: no tags, control or invisible characters, at most 200 characters. */
export function cleanText(value: string): string | null {
  const text = value
    .normalize("NFC")
    .replace(/<\/?[a-z!][^>]*>/gi, " ")
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\u0080-\u009f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return [...text].slice(0, MAX_TEXT).join("").trim() || null;
}

/** Removes the punctuation that separates catalogue fields ("Erased :", "1 /", "Waneko,"). */
function cleanField(value: string | undefined): string | null {
  const text = cleanText(value ?? "");
  if (!text) return null;
  const bare = text.replace(/[\s/:;,=]+$/, "");
  // A single full stop ends the field, unless it belongs to an ellipsis or an abbreviation ("J. P. F.").
  return bare.replace(/(?<=[\p{L}\p{N}]{3}|[)\]"!?])\.$/u, "") || null;
}

/** "6 /", "[4] /", "t. 71", "[T.] 9", "Vol. 1", "10.5" → number; ranges and anything else → null. */
export function parseVolume(value: string | undefined): number | null {
  const text = (value ?? "").replace(/[[\]()]/g, "").replace(/[\s/:;,.]+$/, "").trim();
  const match = /^(?:(?:tom|t|vol|volume|v|część|cz|album|nr|no)(?!\p{L})\.?|#)?\s*(\d{1,4}(?:[.,]5)?)$/iu.exec(text);
  return match ? Number(match[1].replace(",", ".")) : null;
}

/** "156, [6] stron :" → 162 (numbered and unnumbered pages); unusual notation → null. */
export function parsePages(value: string | undefined): number | null {
  const match = /^((?:\[?\d{1,4}\]?\s*,\s*)*\[?\d{1,4}\]?)\s*(?:stron[ay]?|str\.?|s\.?)\s*(?:\(w tym [^)]*\)|,[^,]*\bkart[ay]?\b.*)?[\s:;,.]*$/iu.exec(
    (value ?? "").trim(),
  );
  if (!match) return null;
  const total = match[1].match(/\d+/g)!.reduce((sum, n) => sum + Number(n), 0);
  return total > 0 && total < 10000 ? total : null;
}

/** "20 cm." → 200. In "21 x 15 cm" the height comes first; ranges → null. */
export function parseHeightMm(value: string | undefined): number | null {
  const match = /^(\d{1,2}(?:[.,]\d)?)\s*(?:[x×]\s*\d{1,2}(?:[.,]\d)?\s*)?cm\b/iu.exec((value ?? "").trim());
  if (!match) return null;
  const mm = Math.round(Number(match[1].replace(",", ".")) * 10);
  return mm >= 50 && mm <= 500 ? mm : null;
}

function parseYear(value: unknown): number | null {
  const match = /(?<!\d)(?:19|20)\d{2}(?!\d)/.exec(typeof value === "string" ? value : "");
  return match ? Number(match[0]) : null;
}

/** All occurrences of a MARC field as lists of subfields; anything malformed is skipped. */
function marcFields(fields: unknown[], tag: string): Subfield[][] {
  const found: Subfield[][] = [];
  for (const field of fields) {
    const subfields = (field as Record<string, { subfields?: unknown } | undefined> | null)?.[tag]?.subfields;
    if (!Array.isArray(subfields)) continue;
    found.push(
      subfields.flatMap((s) =>
        typeof s === "object" && s !== null
          ? Object.entries(s).filter((e): e is Subfield => typeof e[1] === "string")
          : [],
      ),
    );
  }
  return found;
}

const sub = (field: Subfield[] | undefined, code: string) => field?.find(([c]) => c === code)?.[1];

function recordIsbns(fields: unknown[]): BnRecord["isbns"] {
  const isbns: BnRecord["isbns"] = [];
  for (const field of marcFields(fields, "020")) {
    const note = field.filter(([c]) => c === "q").map(([, v]) => v).join(" ");
    const series = /\bseri[aei]\b|całoś|komplet/iu.test(note) && !/\b(?:t|tom|vol)\b\.?\s*\d/iu.test(note);
    for (const [code, value] of field) {
      // $z holds numbers that are not the record's own, in practice also the series ISBN.
      if (code !== "a" && code !== "z") continue;
      const isbn = cleanIsbn(/^[\d\s-]+X?/i.exec(value)?.[0]);
      if (isbn) isbns.push({ isbn, series });
    }
  }
  return isbns;
}

export function parseRecord(raw: unknown): BnRecord | null {
  const bib = raw as { id?: unknown; publicationYear?: unknown; marc?: { fields?: unknown } } | null;
  const fields = bib?.marc?.fields;
  if (!Array.isArray(fields) || (typeof bib?.id !== "number" && typeof bib?.id !== "string")) return null;

  const title = marcFields(fields, "245")[0];
  const physical = marcFields(fields, "300")[0];
  const imprint = [...marcFields(fields, "260"), ...marcFields(fields, "264")];
  const part = sub(title, "n");
  // Field 490 may also name a publisher's line, so it only counts when 245 has no part number at all.
  const seriesField =
    part === undefined
      ? marcFields(fields, "490").find((f) => parseVolume(sub(f, "v")) !== null)
      : undefined;
  const mainTitle = cleanField(sub(title, "a"));

  return {
    id: String(bib.id),
    // 490 $a is "Bleach / Kubotite ;": the part after the slash is the author.
    series: seriesField ? cleanField(sub(seriesField, "a")?.split(" / ")[0]) : mainTitle,
    volume: parseVolume(seriesField ? sub(seriesField, "v") : part),
    volumeTitle: seriesField ? mainTitle : cleanField(sub(title, "p")),
    // Brackets mark a name that is not printed in the book.
    publisher: cleanField(imprint.map((f) => sub(f, "b")).find(Boolean)?.replace(/[[\]]/g, "")),
    year: imprint.map((f) => parseYear(sub(f, "c"))).find((y) => y !== null) ?? parseYear(bib.publicationYear),
    pages: parsePages(sub(physical, "a")),
    heightMm: parseHeightMm(sub(physical, "c")),
    isbns: recordIsbns(fields),
  };
}

/** One page of raw answers. `sinceId` is the first record ID to return; BN sorts by ID. */
async function query(number: string, fetchImpl: typeof fetch, limit = MAX_RECORDS, sinceId?: string): Promise<unknown[]> {
  let text: string;
  try {
    const response = await fetchImpl(`${BN_URL}?isbnIssn=${number}&limit=${limit}${sinceId ? `&sinceId=${sinceId}` : ""}`, {
      headers: { Accept: "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new UpstreamError(`bn: HTTP ${response.status}`);
    const bytes = await readLimited(response.body, MAX_RESPONSE_BYTES);
    if (!bytes) throw new UpstreamError("bn: response too large");
    text = new TextDecoder().decode(bytes);
  } catch (err) {
    if (err instanceof UpstreamError) throw err;
    throw new UpstreamError("bn: network error or timeout");
  }
  let bibs: unknown;
  try {
    bibs = (JSON.parse(text) as { bibs?: unknown } | null)?.bibs;
  } catch {
    throw new UpstreamError("bn: invalid JSON");
  }
  if (!Array.isArray(bibs)) throw new UpstreamError("bn: unexpected response");
  return bibs;
}

/** Where the next page starts. Built here from the last ID, so the address in the answer is never followed. */
function nextId(bibs: unknown[]): string {
  const id = (bibs.at(-1) as { id?: unknown } | null)?.id;
  if (!/^\d{1,18}$/.test(String(id))) throw new UpstreamError("bn: unexpected record id");
  return String(BigInt(String(id)) + 1n);
}

async function queryAll(number: string, fetchImpl: typeof fetch): Promise<{ bibs: unknown[]; truncated: boolean }> {
  const bibs: unknown[] = [];
  let sinceId: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const answer = await query(number, fetchImpl, PAGE_SIZE, sinceId);
    bibs.push(...answer);
    if (answer.length < PAGE_SIZE) return { bibs, truncated: false };
    sinceId = nextId(answer);
  }
  return { bibs, truncated: true };
}

/** BN does not convert between ISBN-10 and ISBN-13, and books from before 2007 are catalogued under the old number. */
function bothForms(isbn: string): string[] {
  const old = isbn10From13(isbn);
  return old ? [isbn, old] : [isbn];
}

/** Parsed records without repetitions that really contain the given ISBN-13. */
function ownRecords(isbn: string, bibs: unknown[]): BnRecord[] {
  const records = bibs.map(parseRecord).filter((r) => r !== null);
  return [...new Map(records.map((r) => [r.id, r])).values()].filter((r) => r.isbns.some((i) => i.isbn === isbn));
}

/** The first records with the given ISBN-13, possibly none. Enough to tell what the number stands for. */
export async function fetchRecords(isbn: string, fetchImpl: typeof fetch = fetch): Promise<BnRecord[]> {
  const answers = await Promise.all(bothForms(isbn).map((n) => query(n, fetchImpl)));
  return ownRecords(isbn, answers.flat());
}

/** All records with the given ISBN-13. `truncated`: there are more than MAX_PAGES pages. */
export async function fetchAllRecords(isbn: string, fetchImpl: typeof fetch = fetch): Promise<{ records: BnRecord[]; truncated: boolean }> {
  const answers = await Promise.all(bothForms(isbn).map((n) => queryAll(n, fetchImpl)));
  return { records: ownRecords(isbn, answers.flatMap((a) => a.bibs)), truncated: answers.some((a) => a.truncated) };
}
