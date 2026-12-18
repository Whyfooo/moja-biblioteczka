// Choosing a series by hand: what to put at the top of the list, and when to ask again. No DOM or network access, so Node can test it.
// Separate from js/seriesmatch.js, because a page served with an old copy of a module must not miss an export.
import { normalizeName, similarity } from './seriesmatch.js';

const compact = value => normalizeName(value).replaceAll(' ', '');
// In short names a few common letter pairs mean nothing: "Seraph" and "Erased" score 0.6.
const isAlike = (a, b) => similarity(a, b) >= (Math.min(compact(a).length, compact(b).length) < 10 ? 0.7 : 0.55);
const containsWords = (longer, shorter) => compact(shorter).length >= 4 && ` ${normalizeName(longer)} `.includes(` ${normalizeName(shorter)} `);

/** The catalogue clearly names another series than `series` (null = a new one). A title read from a photo proves nothing. */
export function isOtherSeries(draft, series) {
  if (!series || !['bn', 'openlibrary'].includes(draft.titleSource) || !normalizeName(draft.title)) return false;
  return [series.name, series.shortName].every(name =>
    !isAlike(name, draft.title) && !containsWords(name, draft.title) && !containsWords(draft.title, name));
}

/**
 * Replaced by rankSeries in js/seriesrank.js, kept only for a scan.html from the cache of Pages.
 * Groups for the top of the series list: [{ title, series }], without empty ones and without repeated series. `similar` come from
 * suggestSeries, `recent` are the IDs of the series used in this session, the last one first, `publisher` is in the owner's spelling or null.
 */
export function seriesGroups({ series, similar, recent, publisher }) {
  const isSame = s => Boolean(publisher) && normalizeName(s.publisher) === normalizeName(publisher);
  const used = recent.map(id => series.find(s => s.id === id)).filter(Boolean);
  const shown = new Set();
  return [
    { title: 'Najbardziej podobne', series: similar },
    { title: 'Z tej sesji', series: [...used.filter(isSame), ...used.filter(s => !isSame(s))] },
    { title: `Wydawca: ${publisher}`, series: series.filter(isSame) },
  ].map(group => ({ ...group, series: group.series.filter(s => !shown.has(s.id) && shown.add(s.id)) })).filter(group => group.series.length);
}
