// Records of the National Library -> volumes of one series. No imports, DOM or network access, so Node can test it.

/** The newest record. A volume often has several, because reprints are catalogued separately. */
const newest = records => records.reduce((best, r) => ((r.year ?? 0) > (best.year ?? 0) ? r : best));

/**
 * One entry per volume number, sorted: { volume, isbn, volumeTitle, pages, otherPages, heightMm }. `isbn` is null when the library does not
 * settle it: there is none, there are several, or the same one is also in the records of other volumes (a mistake that happens there).
 * `otherPages` are different page counts from the other records of the volume.
 */
export function listVolumes(seriesIsbn, records) {
  const byVolume = new Map(), numbersOf = new Map(), seriesIsbns = new Set([seriesIsbn]);
  for (const record of records) {
    for (const { isbn, series } of record.isbns) if (series) seriesIsbns.add(isbn);
    if (record.volume === null) continue;
    byVolume.set(record.volume, [...(byVolume.get(record.volume) ?? []), record]);
    for (const { isbn } of record.isbns) numbersOf.set(isbn, (numbersOf.get(isbn) ?? new Set()).add(record.volume));
  }
  return [...byVolume].sort(([a], [b]) => a - b).map(([volume, own]) => {
    const isbns = [...new Set(own.flatMap(r => r.isbns.map(i => i.isbn)))].filter(i => !seriesIsbns.has(i) && numbersOf.get(i).size === 1);
    const counts = [...new Set(own.map(r => r.pages).filter(p => p !== null))];
    const best = newest(own);
    const pages = best.pages ?? counts[0] ?? null;
    return {
      volume, isbn: isbns.length === 1 ? isbns[0] : null, volumeTitle: best.volumeTitle, pages, otherPages: counts.filter(p => p !== pages),
      heightMm: best.heightMm ?? own.find(r => r.heightMm !== null)?.heightMm ?? null,
    };
  });
}
