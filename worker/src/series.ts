import { fetchAllRecords, type BnRecord } from "./bn.ts";
import { bestRecord, classify, type Kind } from "./choose.ts";
import { cleanIsbn } from "./isbn.ts";

export interface SeriesVolume {
  volume: number;
  /** Null when BN does not settle it: no own number, several, or one that is also listed in other volumes. */
  isbn: string | null;
  volumeTitle: string | null;
  year: number | null;
  pages: number | null;
  /** Other page counts in the records of this volume, so the owner knows the first one is not certain. */
  otherPages: number[];
  /** From whole centimetres, so an approximation. */
  heightMm: number | null;
}

export interface SeriesAnswer {
  kind: Kind;
  series: string | null;
  publisher: string | null;
  /** BN has more records than were read, so some volumes may be missing. */
  truncated: boolean;
  /** One entry per volume number, sorted. Empty when the ISBN is not of a whole series. */
  volumes: SeriesVolume[];
}

/** Validated request body ({ isbn }) as ISBN-13, or null. */
export function parseSeriesRequest(bytes: Uint8Array): string | null {
  try {
    const data = JSON.parse(new TextDecoder().decode(bytes)) as { isbn?: unknown } | null;
    return cleanIsbn(data?.isbn);
  } catch {
    return null;
  }
}

/** Volumes of a series from all its records. */
export function seriesVolumes(seriesIsbn: string, records: BnRecord[]): SeriesVolume[] {
  const byVolume = new Map<number, BnRecord[]>();
  const numbersOf = new Map<string, Set<number>>(); // ISBN -> volumes that list it
  const seriesIsbns = new Set([seriesIsbn]);
  for (const record of records) {
    for (const { isbn, series } of record.isbns) if (series) seriesIsbns.add(isbn);
    if (record.volume === null) continue;
    byVolume.set(record.volume, [...(byVolume.get(record.volume) ?? []), record]);
    for (const { isbn } of record.isbns) numbersOf.set(isbn, (numbersOf.get(isbn) ?? new Set()).add(record.volume));
  }
  return [...byVolume]
    .sort(([a], [b]) => a - b)
    .map(([volume, own]) => {
      const isbns = [...new Set(own.flatMap((r) => r.isbns.map((i) => i.isbn)))]
        .filter((isbn) => !seriesIsbns.has(isbn) && numbersOf.get(isbn)?.size === 1);
      const { volumeTitle, year, pages, heightMm } = bestRecord(own);
      const counts = [...new Set(own.map((r) => r.pages).filter((p) => p !== null))];
      const best = pages ?? counts[0] ?? null;
      return {
        volume, isbn: isbns.length === 1 ? isbns[0] : null, volumeTitle, year,
        pages: best, otherPages: counts.filter((p) => p !== best),
        heightMm: heightMm ?? own.find((r) => r.heightMm !== null)?.heightMm ?? null,
      };
    });
}

export async function series(isbn: string, fetchImpl?: typeof fetch): Promise<SeriesAnswer> {
  const { records, truncated } = await fetchAllRecords(isbn, fetchImpl);
  const kind = classify(isbn, records);
  if (kind === "none") return { kind, series: null, publisher: null, truncated, volumes: [] };
  const best = bestRecord(records);
  return {
    kind, series: best.series, publisher: best.publisher, truncated,
    volumes: kind === "series" ? seriesVolumes(isbn, records) : [],
  };
}
