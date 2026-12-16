import { fetchRecords } from "./bn.ts";
import { chooseIsbn, type Lookup } from "./choose.ts";
import { cleanIsbn, MAX_ISBNS } from "./isbn.ts";

/** Plenty for five ISBNs, so anything larger is not a real request. */
export const MAX_LOOKUP_BYTES = 1024;

export interface LookupRequest {
  isbns: string[];
  barcodeIsbn: string | null;
}

/** Validated request body, or null: 1-5 valid ISBNs (duplicates merged) and an optional valid barcode hint. */
export function parseLookupRequest(bytes: Uint8Array): LookupRequest | null {
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { isbns, barcodeIsbn } = data as Record<string, unknown>;
  if (!Array.isArray(isbns) || isbns.length < 1 || isbns.length > MAX_ISBNS) return null;
  const clean = isbns.map(cleanIsbn);
  if (clean.includes(null)) return null;
  const hint = cleanIsbn(barcodeIsbn);
  if (barcodeIsbn !== undefined && barcodeIsbn !== null && hint === null) return null;
  return { isbns: [...new Set(clean as string[])], barcodeIsbn: hint };
}

/** One failed query fails the whole lookup: a missing answer could make the wrong ISBN win. */
export async function lookup(request: LookupRequest, fetchImpl?: typeof fetch): Promise<Lookup> {
  const found = await Promise.all(
    request.isbns.map(async (isbn) => ({ isbn, records: await fetchRecords(isbn, fetchImpl) })),
  );
  return chooseIsbn(found, request.barcodeIsbn);
}
