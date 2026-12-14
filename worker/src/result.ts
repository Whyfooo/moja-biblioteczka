export interface ScanResult {
  title: string | null;
  volume: number | null;
  publisher: string | null;
  isbn: string | null;
  confidence: number | null;
}

const MAX_TEXT = 200;

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!text || text.length > MAX_TEXT) return null;
  return text;
}

/** Volume number: positive, at most one decimal place (10.5 is a valid half volume). */
function cleanVolume(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value.trim().replace(",", ".")) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0 || n >= 10000) return null;
  if (Math.round(n * 10) !== n * 10) return null;
  return n;
}

function isbn10Valid(d: string): boolean {
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (d[i] === "X" ? 10 : Number(d[i])) * (10 - i);
  return sum % 11 === 0;
}

function isbn13Valid(d: string): boolean {
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(d[i]) * (i % 2 === 0 ? 1 : 3);
  return sum % 10 === 0;
}

/** Normalised ISBN (digits only, uppercase X) when the checksum is valid; otherwise null. */
export function cleanIsbn(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const d = value.toUpperCase().replace(/^ISBN(-1[03])?:?/, "").replace(/[\s-]/g, "");
  if (/^\d{13}$/.test(d)) return isbn13Valid(d) ? d : null;
  if (/^\d{9}[\dX]$/.test(d)) return isbn10Valid(d) ? d : null;
  return null;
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
  return {
    title: cleanText(o.title),
    volume: cleanVolume(o.volume),
    publisher: cleanText(o.publisher),
    isbn: cleanIsbn(o.isbn),
    confidence: cleanConfidence(o.confidence),
  };
}
