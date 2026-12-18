// Choosing a series by hand: when to ask again. What goes to the top of the list is in js/seriesrank.js. No DOM or network access, so Node can test it.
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
