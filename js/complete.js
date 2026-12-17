// Completing volumes that are already in the database. No DOM or network access, so Node can test it.
// The rule behind everything here: only empty fields are filled, a value that is already stored never changes.
import { seriesPatch } from './scandoc.js';
import { withManualSources } from './schema.js';

const isEmpty = value => value === null || value === undefined;

// A number read by the model or guessed from a title is weaker than a stored ISBN.
const isSureNumber = draft => draft.volume !== null && !['photo', 'openlibrary'].includes(draft.volumeSource);

/** The draft with the number of the stored volume that has its ISBN, when its own number is missing or only guessed. */
export const withStoredNumber = (draft, stored) => (isSureNumber(draft) ? draft : { ...draft, volume: stored.volNumber, volumeSource: 'manual' });

/**
 * Which stored volume the scan is about. `volumes` are the fresh volumes of the chosen series, `byIsbn` the volumes with the
 * scanned ISBN in any series. Returns { kind, ... }:
 * 'none'; 'match' { volume, otherIsbn } (`otherIsbn`: stored under another ISBN, so maybe another edition);
 * 'conflict' { volume, other } (the ISBN says `volume`, the number says something else; `other` may be null);
 * 'several' { volumes } (the owner has to pick).
 */
export function findExisting({ draft, volumes, byIsbn }) {
  const byNumber = draft.volume === null ? [] : volumes.filter(v => v.volNumber === draft.volume);
  if (byIsbn.length > 1) return { kind: 'several', volumes: byIsbn };
  if (byIsbn.length === 1) {
    const [volume] = byIsbn;
    const agrees = byNumber.some(v => v.id === volume.id);
    return agrees || !isSureNumber(draft)
      ? { kind: 'match', volume, otherIsbn: false }
      : { kind: 'conflict', volume, other: byNumber[0] ?? null };
  }
  if (byNumber.length > 1) return { kind: 'several', volumes: byNumber };
  if (!byNumber.length) return { kind: 'none' };
  const [volume] = byNumber;
  return { kind: 'match', volume, otherIsbn: Boolean(volume.isbn && draft.isbn && volume.isbn !== draft.isbn) };
}

/** Is it worth asking for the list of volumes? Returns the series ISBN to ask about, or null. */
export function seriesIsbnToAsk(draft, series) {
  if (draft.volume === null || (draft.pages !== null && draft.isbn !== null)) return null;
  return draft.seriesIsbns[0] ?? series?.seriesIsbns?.[0] ?? null;
}

/**
 * Adds the data of volume `draft.volume` from the list of the whole series. What the draft knows stays, above all the ISBN read from the
 * owner's copy. `fromList` marks what came from here, so a corrected volume number can take it back.
 */
export function withListed(draft, volumes) {
  const entry = volumes.find(v => v.volume === draft.volume);
  if (!entry) return draft;
  const fillPages = draft.pages === null && (entry.pages !== null || entry.heightMm !== null);
  return {
    ...draft,
    isbn: draft.isbn ?? entry.isbn,
    volumeTitle: draft.volumeTitle ?? entry.volumeTitle,
    ...(fillPages && { pages: entry.pages, heightMm: draft.heightMm ?? entry.heightMm, source: 'bn' }),
    fromList: { isbn: draft.isbn === null && entry.isbn !== null, pages: fillPages, title: draft.volumeTitle === null },
  };
}

/** The draft for another volume number: data that belonged to the old number is dropped, so it cannot be saved with the new one. */
export function withNumber(draft, volume) {
  if (volume === draft.volume) return draft;
  const { fromList, ...rest } = draft;
  return {
    ...rest, volume, volumeSource: 'manual',
    ...(fromList?.isbn && { isbn: null }),
    ...(fromList?.title && { volumeTitle: null }),
    ...(fromList?.pages && { pages: null, heightMm: null, source: null }),
  };
}

/** Form texts for a changed draft: a text the owner corrected stays, an untouched proposal is replaced. */
export function mergeTexts(texts, before, after) {
  return Object.fromEntries(Object.entries(texts).map(([name, value]) => [name, value === before[name] ? after[name] : value]));
}

/**
 * What the screen "Masz już ten tom" shows: { fields, seriesIsbns, isComplete }. A field is { name, current, proposed }: an empty `current`
 * can be filled, otherwise it stays and `proposed` is the different value of the catalogue, or null.
 */
export function completionFields({ volume, series, draft, otherIsbn }) {
  // With another ISBN it may be another edition, so its data is not proposed.
  const proposal = { isbn: draft.isbn, pages: draft.pages, heightMm: draft.heightMm };
  const field = (name, current) => {
    const proposed = otherIsbn && (isEmpty(current) || name === 'heightMm') ? null : proposal[name];
    return { name, current: current ?? null, proposed: proposed === current ? null : proposed };
  };
  const fields = [field('isbn', volume.isbn), field('pages', volume.pages), field('heightMm', series.heightMm)];
  const known = series.seriesIsbns ?? [];
  const seriesIsbns = otherIsbn ? [] : draft.seriesIsbns.filter(isbn => !known.includes(isbn));
  const [isbn, pages, height] = fields;
  return {
    fields, seriesIsbns,
    isComplete: isbn.current !== null && pages.current !== null && !seriesIsbns.length && !(height.current === null && height.proposed !== null),
  };
}

/** Fields of `values` that are still empty in the stored volume, as a Firestore update, or null. `source` is where the pages came from. */
function volumePatch(current, values, proposedPages, source) {
  // Documents from before the migration have other fields, so a partial update would be lost there.
  if (!(current.schemaVersion >= 2)) throw Object.assign(new Error('old document format'), { code: 'old-format' });
  const patch = {};
  if (isEmpty(current.isbn) && !isEmpty(values.isbn)) patch.isbn = values.isbn;
  if (isEmpty(current.pages) && !isEmpty(values.pages)) {
    const proposed = source ? { pages: proposedPages, sources: { pages: source } } : {};
    const { sources } = withManualSources(proposed, { pages: values.pages });
    Object.assign(patch, { pages: values.pages, sources: { ...current.sources, ...sources } });
  }
  return Object.keys(patch).length ? patch : null;
}

/**
 * What completing one volume writes: { volumeUpdate, seriesUpdate }, null = nothing. `volume` and `series` must be fresh: a field filled in
 * the meantime is left alone. `values` are { isbn, pages, heightMm } from the form.
 */
export function completionPatch({ volume, series, draft, values, seriesIsbns }) {
  return {
    volumeUpdate: volumePatch(volume, values, draft.pages, draft.source),
    seriesUpdate: seriesPatch(series, draft, { heightMm: values.heightMm ?? null, seriesIsbns }),
  };
}

/**
 * Stored volumes of one series that the list from the library can complete, sorted by number. Never adds volumes.
 * `isbn` and `pages` are what would be filled (null = nothing). `otherPages`: the library is not sure. `isbnUnclear`: it has no certain ISBN.
 */
export function seriesCompletion(stored, volumes) {
  const used = new Set(stored.map(v => v.isbn).filter(Boolean));
  return stored.flatMap(v => {
    const entry = volumes.find(e => e.volume === v.volNumber);
    // Another ISBN than in the library: maybe another edition.
    if (!entry || (v.isbn && entry.isbn && v.isbn !== entry.isbn)) return [];
    const isbn = isEmpty(v.isbn) && !used.has(entry.isbn) ? entry.isbn : null;
    const pages = isEmpty(v.pages) ? entry.pages : null;
    if (isbn === null && pages === null) return [];
    return [{
      id: v.id, volNumber: v.volNumber, isbn, pages,
      otherPages: pages === null ? [] : entry.otherPages, isbnUnclear: isEmpty(v.isbn) && isbn === null,
    }];
  }).sort((a, b) => a.volNumber - b.volNumber);
}

const FILLED = { isbn: 'ISBN', pages: 'strony', heightMm: 'wysokość serii', seriesIsbns: 'ISBN serii' };

/** "ISBN, strony": what a patch from completionPatch fills, or '' when nothing. */
export const describePatch = ({ volumeUpdate, seriesUpdate }) =>
  Object.keys(FILLED).filter(name => name in { ...volumeUpdate, ...seriesUpdate }).map(name => FILLED[name]).join(', ');

/** The update of one row from seriesCompletion, or null when somebody has filled it in the meantime. `current` must be fresh. */
export const rowPatch = (current, row) => volumePatch(current, row, row.pages, 'bn');
