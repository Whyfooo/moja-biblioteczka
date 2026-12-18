import { cleanIsbn, compactIsbn, MAX_ISBNS } from "./isbn.ts";

export interface ScanResult {
  author: string | null;
  title: string | null;
  volume: number | null;
  publisher: string | null;
  /** Valid ISBNs seen in the photo, 13 digits each, no duplicates. */
  isbns: string[];
  /** How many different numbers the model read, including the invalid ones. */
  isbnsRead: number;
  /** The number under the barcode according to the model: a hint, not a certainty. */
  barcodeIsbn: string | null;
  confidence: number | null;
}

const MAX_TEXT = 200;

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!text || text.length > MAX_TEXT) return null;
  return text;
}

const nameWords = (value: string): string[] =>
  value.normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/gi, "l").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** The model sometimes gives the author as the title. Also one of several authors, and "Fujimoto Tatsuki" for "Tatsuki Fujimoto". */
function isAuthor(title: string, author: string | null): boolean {
  const key = (value: string) => nameWords(value).sort().join(" ");
  const name = key(title);
  return author !== null && name !== "" && [author, ...author.split(/[,;/&]/)].some((a) => key(a) === name);
}

/** Volume number: positive, at most one decimal place (10.5 is a valid half volume). */
function cleanVolume(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value.trim().replace(",", ".")) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0 || n >= 10000) return null;
  if (Math.round(n * 10) !== n * 10) return null;
  return n;
}

function cleanIsbns(list: unknown, barcode: unknown): Pick<ScanResult, "isbns" | "isbnsRead" | "barcodeIsbn"> {
  const barcodeIsbn = cleanIsbn(barcode);
  // An invalid number is counted by its raw digits, a valid one by its 13-digit form.
  const read = new Set<string>();
  const isbns = new Set<string>();
  for (const value of [...(Array.isArray(list) ? list : []), barcode]) {
    if (typeof value !== "string") continue;
    const isbn = cleanIsbn(value);
    const key = isbn ?? compactIsbn(value);
    if (!/\d/.test(key)) continue;
    read.add(key);
    if (isbn) isbns.add(isbn);
  }
  // When the list has to be cut, the barcode number is never the one dropped.
  const ordered = [...isbns];
  const kept =
    barcodeIsbn && ordered.indexOf(barcodeIsbn) >= MAX_ISBNS
      ? [...ordered.slice(0, MAX_ISBNS - 1), barcodeIsbn]
      : ordered.slice(0, MAX_ISBNS);
  return { isbns: kept, isbnsRead: read.size, barcodeIsbn };
}

function cleanConfidence(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(1, Math.max(0, value));
}

/**
 * Validates the model's raw text answer. Returns null if it is not a JSON object at all
 * (caller answers 502); individual bad or unknown fields become null.
 */
export function parseScanResult(raw: unknown): ScanResult | null {
  if (typeof raw !== "string") return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const o = data as Record<string, unknown>;
  const author = cleanText(o.author);
  const title = cleanText(o.title);
  return {
    author,
    title: title !== null && isAuthor(title, author) ? null : title,
    volume: cleanVolume(o.volume),
    publisher: cleanText(o.publisher),
    ...cleanIsbns(o.isbns, o.barcodeIsbn),
    confidence: cleanConfidence(o.confidence),
  };
}
