// Open Library answers -> values for the scan form. No DOM or network access, so Node can test it.
import { parseIsbn } from './inputs.js';

export const openLibraryUrl = isbns =>
  `https://openlibrary.org/api/books?bibkeys=${isbns.map(isbn => `ISBN:${isbn}`).join(',')}&format=json&jscmd=details`;

const MAX_TEXT = 200;
const text = value => (typeof value === 'string' && value.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)) || null;
const list = value => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);

// "Vol. 3", "Volume 3", "v. 3", "#3", but not a range such as "Vol. 1-2".
const MARKED = /[\s,:;(–-]*(?:\b(?:volume|vol|v)\b\.?|#)\s*(\d{1,3}(?:[.,]5)?)(?![\d.,]*\d|\s*[-–]\s*\d)\)?/i;
// "Some Title 3": may also be a part of the name ("Mob Psycho 100"), so the form asks to check it.
const TRAILING = /(?<=\p{L}.*)[\s,]+(\d{1,3}(?:\.5)?)$/u;
const FORMAT = /\s*[([](?:light novel|manga|graphic novel)[)\]]/gi;

/** Splits "Title, Vol. 3 (light novel)" into the title and the number (null when there is none). */
export function splitTitle(value) {
  const bare = value.replace(FORMAT, '').trim();
  const match = MARKED.exec(bare) ?? TRAILING.exec(bare);
  if (!match) return { title: bare || value, volume: null };
  const title = bare.replace(match[0], '').replace(/[\s,:;–-]+$/, '').trim();
  return { title: title || bare, volume: Number(match[1].replace(',', '.')) };
}

function readBook(isbn, details) {
  const title = text(details.title);
  if (!title) return null;
  const main = splitTitle(title);
  const series = list(details.series).map(splitTitle);
  const subtitle = text(details.subtitle);
  // A number with "Vol." anywhere is more certain than a bare one at the end of the title.
  const marked = [title, subtitle, ...list(details.series)].find(t => t && MARKED.test(t.replace(FORMAT, '')));
  return {
    isbn,
    title: main.title,
    volume: marked ? splitTitle(marked).volume : main.volume ?? series[0]?.volume ?? null,
    publishers: list(details.publishers),
    pages: Number.isInteger(details.number_of_pages) && details.number_of_pages > 0 && details.number_of_pages < 10000
      ? details.number_of_pages : null,
  };
}

/** Books found for the given ISBNs, possibly none. Throws when the answer is not what Open Library documents. */
export function parseOpenLibrary(raw, isbns) {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new TypeError('unexpected answer');
  return isbns.flatMap(isbn => {
    const entry = Object.entries(raw).find(([key]) => parseIsbn(key.replace(/^ISBN:/, '')) === isbn)?.[1];
    const details = entry?.details;
    const book = typeof details === 'object' && details !== null ? readBook(isbn, details) : null;
    return book ? [book] : [];
  });
}
