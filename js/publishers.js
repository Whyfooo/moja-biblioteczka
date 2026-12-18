// Publisher of a Polish book by the prefix of its ISBN, for new releases that no catalogue knows yet. No DOM or network access.
import { matchPublisher } from './seriesmatch.js';

/**
 * Prefixes (the part after 978-83) of the owner's Polish publishers, counted in the National Library on 18.12.2026 (all records of each
 * publisher). Left out: numbers found in fewer than 9 records, which are mostly misprints. 8257 is in one record of JP Fantastica and
 * 1005 of Studio JG, 66568 in 3 of Waneko and 119 of Kotori. Tenko has no records.
 */
const PREFIXES = {
  Waneko: ['8096', '8242', '8389', '61023', '62866', '63769', '64508', '64891', '64981', '65229', '88272', '89893'],
  'Studio JG': ['8001', '8257', '8434', '61356', '926040'],
  'JP Fantastica': ['7471', '8264', '87877', '88803', '89505', '906786'],
  Kotori: ['63650', '63722', '65722', '66132', '66429', '66568', '67303', '67386', '68051', '68646'],
  Dango: ['65856', '66596', '67389', '68167', '942386'],
  Hanami: ['60740', '65520', '67799'],
};

/** The publisher's part of a Polish ISBN-13 ("9788380012080" -> "8001"), or null for other countries. Its length depends on the first two digits. */
export function registrant(isbn) {
  if (!/^97883\d{8}$/.test(isbn ?? '')) return null;
  const start = Number(isbn.slice(5, 7));
  const length = start < 20 ? 2 : start < 60 ? 3 : start < 70 ? 5 : start < 85 ? 4 : start < 90 ? 5 : 6;
  return isbn.slice(5, 5 + length);
}

/** Publisher in the owner's spelling, or null when the number says nothing. Stored series ISBNs come first, so a new prefix works by itself. */
export function publisherByIsbn(isbn, series) {
  const prefix = registrant(isbn);
  if (!prefix) return null;
  const own = new Set(series.filter(s => s.publisher && s.seriesIsbns?.some(i => registrant(i) === prefix)).map(s => s.publisher));
  if (own.size === 1) return [...own][0];
  const name = Object.keys(PREFIXES).find(key => PREFIXES[key].includes(prefix));
  return name ? matchPublisher([name], series) : null;
}
