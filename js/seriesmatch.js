// Finds the owner's series for a scanned volume. No imports, DOM or network access, so Node can test it.

/** "Re: Zero – Życie" -> "re zero zycie": no case, diacritics or punctuation. */
export function normalizeName(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/gi, 'l').toLowerCase()
    .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const compact = value => normalizeName(value).replaceAll(' ', '');
const words = value => normalizeName(value).split(' ').filter(Boolean);
const startsWithWords = (longer, shorter) => `${longer} `.startsWith(`${shorter} `);

/** Series that have any of the given series ISBNs. */
export function seriesByIsbn(series, isbns) {
  return series.filter(s => Array.isArray(s.seriesIsbns) && s.seriesIsbns.some(isbn => isbns.includes(isbn)));
}

function bigrams(value) {
  const counts = new Map();
  for (let i = 0; i < value.length - 1; i++) {
    const pair = value.slice(i, i + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return counts;
}

/** 0 (nothing in common) to 1 (the same name). */
export function similarity(a, b) {
  const [x, y] = [normalizeName(a), normalizeName(b)];
  if (!x || !y) return 0;
  const [cx, cy] = [compact(a), compact(b)];
  if (cx === cy) return 1;
  // "Re Zero" and "Re Zero: Życie w innym świecie od zera"
  if (startsWithWords(x, y) || startsWithWords(y, x)) return 0.9;
  const [p, q] = [bigrams(cx), bigrams(cy)];
  const common = [...p].reduce((sum, [pair, n]) => sum + Math.min(n, q.get(pair) ?? 0), 0);
  const score = (2 * common) / Math.max(1, cx.length + cy.length - 2);
  // "Persona 3" and "Persona 5" are nearly the same text and different series.
  const numbers = value => words(value).filter(w => /^\d+$/.test(w)).join(' ');
  return numbers(a) === numbers(b) ? score : score * 0.5;
}

const MIN_SIMILARITY = 0.55;

/** The most similar series, best first, at most `limit`. Only a hint: the owner confirms it. */
export function suggestSeries(series, title, limit = 3) {
  return series
    .map(s => ({ s, score: Math.max(similarity(s.name, title), similarity(s.shortName, title)) }))
    .filter(({ score }) => score >= MIN_SIMILARITY)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ s }) => s);
}

const containsWords = (longer, shorter) => compact(shorter).length >= 4 && ` ${normalizeName(longer)} `.includes(` ${normalizeName(shorter)} `);

// In short names a few common letter pairs mean nothing: "Seraph" and "Erased" score 0.6.
const isAlike = (a, b) => similarity(a, b) >= (Math.min(compact(a).length, compact(b).length) < 10 ? 0.7 : MIN_SIMILARITY);

/** The catalogue clearly names another series than `series` (null = a new one). A title read from a photo proves nothing. */
export function isOtherSeries(draft, series) {
  if (!series || !['bn', 'openlibrary'].includes(draft.titleSource) || !normalizeName(draft.title)) return false;
  return [series.name, series.shortName].every(name =>
    !isAlike(name, draft.title) && !containsWords(name, draft.title) && !containsWords(draft.title, name));
}

/** Series whose name, short name or publisher contains every typed word, names starting with the text first. */
export function searchSeries(series, text) {
  const typed = words(text);
  if (!typed.length) return [...series];
  const start = normalizeName(text);
  const starts = s => [s.name, s.shortName].some(name => normalizeName(name).startsWith(start));
  return series
    .filter(s => {
      const haystack = normalizeName([s.name, s.shortName, s.publisher].join(' '));
      return typed.every(word => haystack.includes(word));
    })
    .sort((a, b) => Number(starts(b)) - Number(starts(a)));
}

/**
 * Publisher in the owner's spelling ("Wydawnictwo Studio JG" -> "Studio JG"), or the first given name when it is new.
 * `names` are all the names a catalogue gives for one book.
 */
export function matchPublisher(names, series) {
  const known = [...new Set(series.map(s => s.publisher).filter(Boolean))].sort((a, b) => b.length - a.length);
  for (const name of names) {
    const padded = ` ${normalizeName(name)} `;
    const match = known.find(k => padded.includes(` ${normalizeName(k)} `)
      // "J. P. Fantastica" and "JP Fantastica"
      || (compact(k).length >= 8 && compact(name).includes(compact(k)))
      || startsWithWords(normalizeName(k), normalizeName(name)));
    if (match) return match;
  }
  return names[0] ?? '';
}

// ---- MEMORY OF ONE SESSION ----
const titleKey = draft => `${normalizeName(draft.title)}|${normalizeName(draft.publishers[0])}`;

/**
 * Remembers which series the owner chose for the title from the catalogue. `memory` is a Map that lives as long as the page.
 * A title read from a photo is skipped: it may be the author or an advertisement, so it would lead other books to this series.
 */
export function rememberTitle(memory, draft, seriesId) {
  if (draft.titleSource !== 'photo' && normalizeName(draft.title)) memory.set(titleKey(draft), seriesId);
}

/** The series chosen before for the same title, or null. Also null when another series fits the title as well (Toradora: manga and novel). */
export function rememberedSeries(memory, draft, series) {
  const known = series.find(s => s.id === memory.get(titleKey(draft)));
  if (!known) return null;
  const score = s => Math.max(similarity(s.name, draft.title), similarity(s.shortName, draft.title));
  const own = Math.max(score(known), MIN_SIMILARITY);
  return series.some(s => s !== known && score(s) >= own) ? null : known;
}
