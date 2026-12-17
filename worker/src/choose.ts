import type { BnRecord } from "./bn.ts";

/** "shared" = a volume ISBN that BN also lists, by mistake, in the records of other volumes of its series. */
export type Kind = "volume" | "series" | "unnumbered" | "shared" | "none";

export type Reason =
  /** Exactly one ISBN of a numbered volume. */
  | "single-volume"
  /** No numbered volume, exactly one record without a number (e.g. a one-shot). */
  | "single-unnumbered"
  /** Several ISBNs of the same record; the barcode decided. */
  | "barcode"
  /** Several ISBNs of the same record and no usable barcode hint. */
  | "same-record"
  /** ISBNs of different books: the owner has to pick. */
  | "different-books"
  /** Only series or shared ISBNs (and perhaps numbers unknown to BN). */
  | "series-only"
  | "not-found";

export interface LookupRecord {
  series: string | null;
  volume: number | null;
  volumeTitle: string | null;
  publisher: string | null;
  year: number | null;
  pages: number | null;
  heightMm: number | null;
  heightSource: "bn" | null;
  /** Other ISBNs in the records of this volume, usually of the whole series; `series` = catalogued as such. */
  relatedIsbns: RelatedIsbn[];
}

export interface RelatedIsbn {
  isbn: string;
  series: boolean;
}

/** More than any real volume has, so one odd record cannot inflate the answer. */
const MAX_RELATED = 10;

export type LookupResult =
  | { isbn: string; kind: "volume" | "unnumbered"; record: LookupRecord }
  | { isbn: string; kind: "shared"; record: Pick<LookupRecord, "series" | "publisher" | "relatedIsbns"> }
  | { isbn: string; kind: "series"; record: Pick<LookupRecord, "series" | "publisher"> }
  | { isbn: string; kind: "none"; record: null };

export interface Lookup {
  chosen: string | null;
  reason: Reason;
  results: LookupResult[];
}

const distinct = <T>(values: T[]) => new Set(values).size;

/** Does every record also carry another number that BN describes as the ISBN of the whole series? */
function hasOtherSeriesIsbn(isbn: string, records: BnRecord[]): boolean {
  const marked = new Set(records.flatMap((r) => r.isbns).filter((i) => i.series && i.isbn !== isbn).map((i) => i.isbn));
  return records.every((r) => r.isbns.some((i) => marked.has(i.isbn)));
}

/**
 * What an ISBN stands for, judging by its BN records. A series ISBN is listed in the record of every
 * volume, so having a volume number proves nothing: the records must all point to one volume.
 * A number without a series note in records that do mark another one belongs to a volume ("shared").
 */
export function classify(isbn: string, records: BnRecord[]): Kind {
  if (!records.length) return "none";
  if (records.some((r) => r.isbns.some((i) => i.isbn === isbn && i.series))) return "series";
  const volumes = records.map((r) => r.volume).filter((v) => v !== null);
  if (distinct(volumes) > 1) return hasOtherSeriesIsbn(isbn, records) ? "shared" : "series";
  if (volumes.length) return "volume";
  const titles = distinct(records.map((r) => `${r.series}|${r.volumeTitle}`.toLowerCase()));
  return titles > 1 ? "series" : "unnumbered";
}

/** The newest record, numbered ones first (a reprint can be catalogued separately). */
export function bestRecord(records: BnRecord[]): BnRecord {
  return records.reduce((best, r) => {
    if ((r.volume !== null) !== (best.volume !== null)) return r.volume !== null ? r : best;
    return (r.year ?? 0) > (best.year ?? 0) ? r : best;
  });
}

/** Every other ISBN from all records of a volume, marked series ISBNs first. */
function relatedIsbns(isbn: string, records: BnRecord[]): RelatedIsbn[] {
  const marks = new Map<string, boolean>();
  for (const other of records.flatMap((r) => r.isbns)) {
    if (other.isbn !== isbn) marks.set(other.isbn, marks.get(other.isbn) || other.series);
  }
  return [...marks]
    .map(([number, series]) => ({ isbn: number, series }))
    .sort((a, b) => Number(b.series) - Number(a.series))
    .slice(0, MAX_RELATED);
}

function toResult(isbn: string, kind: Kind, records: BnRecord[]): LookupResult {
  if (kind === "none") return { isbn, kind, record: null };
  const { series, volume, volumeTitle, publisher, year, pages, heightMm } = bestRecord(records);
  if (kind === "series") return { isbn, kind, record: { series, publisher } };
  if (kind === "shared") return { isbn, kind, record: { series, publisher, relatedIsbns: relatedIsbns(isbn, records) } };
  return {
    isbn,
    kind,
    record: {
      series, volume, volumeTitle, publisher, year, pages, heightMm,
      heightSource: heightMm === null ? null : "bn",
      relatedIsbns: relatedIsbns(isbn, records),
    },
  };
}

/** Picks the ISBN of the scanned volume, or none when the records do not settle it. */
export function chooseIsbn(found: { isbn: string; records: BnRecord[] }[], barcodeIsbn: string | null): Lookup {
  const items = found.map((f) => ({ ...f, kind: classify(f.isbn, f.records) }));
  const results = items.map((i) => toResult(i.isbn, i.kind, i.records));
  const answer = (chosen: string | null, reason: Reason): Lookup => ({ chosen, reason, results });

  const volumes = items.filter((i) => i.kind === "volume");
  const candidates = volumes.length ? volumes : items.filter((i) => i.kind === "unnumbered");
  if (!candidates.length) return answer(null, items.some((i) => i.kind === "series" || i.kind === "shared") ? "series-only" : "not-found");
  if (candidates.length === 1) {
    return answer(candidates[0].isbn, volumes.length ? "single-volume" : "single-unnumbered");
  }
  const sameRecord = candidates[0].records.some((r) =>
    candidates.every((c) => c.records.some((other) => other.id === r.id)),
  );
  if (!sameRecord) return answer(null, "different-books");
  const hinted = candidates.find((c) => c.isbn === barcodeIsbn);
  return hinted ? answer(hinted.isbn, "barcode") : answer(null, "same-record");
}
