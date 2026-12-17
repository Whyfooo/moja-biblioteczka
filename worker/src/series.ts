import { fetchPortion, type BnRecord } from "./bn.ts";
import { cleanIsbn } from "./isbn.ts";

export interface SeriesRequest {
  isbn: string;
  /** Record ID to start from, as given in `next` of the previous answer. */
  since: string | undefined;
}

export interface SeriesPortion {
  records: Pick<BnRecord, "volume" | "volumeTitle" | "year" | "pages" | "heightMm" | "isbns">[];
  /** Pass it as `since` to get the next portion; null = that was the last one. */
  next: string | null;
}

/** Validated request body ({ isbn, since? }), or null. */
export function parseSeriesRequest(bytes: Uint8Array): SeriesRequest | null {
  let data: { isbn?: unknown; since?: unknown } | null;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  const isbn = cleanIsbn(data?.isbn);
  const since = data?.since ?? undefined;
  if (!isbn || (since !== undefined && (typeof since !== "string" || !/^\d{1,18}$/.test(since)))) return null;
  return { isbn, since };
}

/** Records of one portion. The page puts the portions together (js/serieslist.js), because one request has too little CPU time for a long series. */
export async function series({ isbn, since }: SeriesRequest, fetchImpl?: typeof fetch): Promise<SeriesPortion> {
  const { records, next } = await fetchPortion(isbn, since, fetchImpl);
  return {
    records: records.map(({ volume, volumeTitle, year, pages, heightMm, isbns }) => ({ volume, volumeTitle, year, pages, heightMm, isbns })),
    next,
  };
}
