// Order of the series list for a scanned volume, with the help of the volumes already stored. No DOM or network access, so Node can test it.
// Separate from js/seriespick.js, because a page served with an old copy of a module must not miss an export.
import { registrant } from './publishers.js';
import { normalizeName } from './seriesmatch.js';

/** With more matching series than this the number says little (volume 2 fits 13 series of one publisher), so they get no group of their own. */
export const MAX_NEXT = 5;

/**
 * IDs of the series in which `number` would be the next volume: it is missing and the whole number before it is there. Gaps count too,
 * and 6.5 follows 6. Volume 1 follows nothing. `volumes`: [{ seriesId, volNumber, isbn }].
 */
export function nextVolumeSeries(volumes, number) {
  if (!(number > 1)) return new Set();
  const having = wanted => new Set(volumes.filter(v => v.volNumber === wanted).map(v => v.seriesId));
  const owned = having(number);
  return new Set([...having(Math.ceil(number) - 1)].filter(id => !owned.has(id)));
}

/** Series ID -> its newest ISBN with the same publisher's prefix as `isbn`. Publishers give the numbers out in order, so the highest is the newest. */
export function newestWithPrefix(volumes, isbn) {
  const prefix = registrant(isbn);
  const newest = new Map();
  if (!prefix) return newest;
  for (const v of volumes) {
    if (registrant(v.isbn) === prefix && v.isbn > (newest.get(v.seriesId) ?? '')) newest.set(v.seriesId, v.isbn);
  }
  return newest;
}

/**
 * Groups for the top of the series list: [{ title, series }], without empty ones and without repeated series. `similar` come from
 * suggestSeries, `recent` are the IDs of the series used in this session, the last one first, `publisher` is in the owner's spelling or
 * null. `volumes` is empty when they could not be read: then only the groups that need them are missing.
 */
export function rankSeries({ series, volumes, draft, similar, recent, publisher }) {
  const isSame = s => Boolean(publisher) && normalizeName(s.publisher) === normalizeName(publisher);
  const fitting = nextVolumeSeries(volumes, draft.volume);
  const fittingFirst = list => [...list.filter(s => fitting.has(s.id)), ...list.filter(s => !fitting.has(s.id))];
  const newest = newestWithPrefix(volumes, draft.isbn);
  const used = recent.map(id => series.find(s => s.id === id)).filter(Boolean);
  const next = series.filter(s => fitting.has(s.id) && (!publisher || isSame(s)));

  const similarGroup = { title: 'Najbardziej podobne', series: similar };
  const nextGroup = { title: `Pasuje: kolejny tom ${draft.volume}`, series: next.length <= MAX_NEXT ? next : [] };
  // A title from a catalogue is surer than the number. One read from a photo may be the author or an advertisement.
  const isSureTitle = ['bn', 'openlibrary'].includes(draft.titleSource);
  const shown = new Set();
  return [
    ...(isSureTitle ? [similarGroup, nextGroup] : [nextGroup, similarGroup]),
    { title: 'Z tej sesji', series: [...used.filter(isSame), ...used.filter(s => !isSame(s))] },
    { title: 'Ten sam prefiks ISBN', series: fittingFirst(series.filter(s => newest.has(s.id)).sort((a, b) => (newest.get(a.id) < newest.get(b.id) ? 1 : -1))) },
    { title: `Wydawca: ${publisher}`, series: fittingFirst(series.filter(isSame)) },
  ].map(group => ({ ...group, series: group.series.filter(s => !shown.has(s.id) && shown.add(s.id)) })).filter(group => group.series.length);
}
