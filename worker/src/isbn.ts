/** At most this many ISBNs are returned by /scan and accepted by /lookup. */
export const MAX_ISBNS = 5;

/** Uppercase digits (and X) of an ISBN as typed or read from a photo, without prefix, spaces and dashes. */
export function compactIsbn(value: string): string {
  return value
    .toUpperCase()
    .replace(/^\s*ISBN(?:-1[03](?!\d))?\s*:?/, "")
    .replace(/[\s\-‐-―]/g, "");
}

function isbn13CheckDigit(digits: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  return String((10 - (sum % 10)) % 10);
}

function isbn10Valid(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (digits[i] === "X" ? 10 : Number(digits[i])) * (10 - i);
  return sum % 11 === 0;
}

/**
 * ISBN-13 or ISBN-10 with a correct check digit, always returned as 13 digits; otherwise null.
 * Other EAN-13 barcodes (no 978/979 prefix) are not ISBNs.
 */
export function cleanIsbn(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const d = compactIsbn(value);
  if (/^97[89]\d{10}$/.test(d)) return isbn13CheckDigit(d) === d[12] ? d : null;
  if (!/^\d{9}[\dX]$/.test(d) || !isbn10Valid(d)) return null;
  const digits = `978${d.slice(0, 9)}`;
  return digits + isbn13CheckDigit(digits);
}

/** The old 10-digit form; null for 979 numbers, which have none. */
export function isbn10From13(isbn: string): string | null {
  if (!isbn.startsWith("978")) return null;
  const digits = isbn.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
  const check = (11 - (sum % 11)) % 11;
  return digits + (check === 10 ? "X" : check);
}
