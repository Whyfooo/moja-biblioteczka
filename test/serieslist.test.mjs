import test from 'node:test';
import assert from 'node:assert/strict';
import { listVolumes } from '../js/serieslist.js';

const SERIES = '9788380969223', A = '9788380969254', B = '9788380969261', C = '9788380969285';
const rec = (volume, isbns, values = {}) => ({
  volume, volumeTitle: null, year: 2020, pages: 192, heightMm: 200, isbns: [...isbns.map(isbn => ({ isbn, series: false })), { isbn: SERIES, series: true }], ...values,
});

test('one entry per number, sorted, records without a number are skipped', () => {
  const list = listVolumes(SERIES, [rec(6.5, [B]), rec(null, [C]), rec(6, [A])]);
  assert.deepEqual(list.map(v => [v.volume, v.isbn]), [[6, A], [6.5, B]]);
  assert.deepEqual(list[0], { volume: 6, isbn: A, volumeTitle: null, pages: 192, otherPages: [], heightMm: 200 });
  assert.deepEqual(listVolumes(SERIES, []), []);
});

test('an ISBN listed in several volumes is given to none of them', () => {
  const list = listVolumes(SERIES, [rec(3, [A]), rec(4, [B, A]), rec(5, [A]), rec(6, [C]), rec(7, [])]);
  assert.deepEqual(list.map(v => v.isbn), [null, B, null, C, null]);
});

test('the series ISBN is never a volume ISBN, also when the note is missing; two own numbers are not certain', () => {
  const bare = volume => ({ ...rec(volume, []), isbns: [{ isbn: SERIES, series: false }] });
  assert.equal(listVolumes(SERIES, [bare(1)])[0].isbn, null);
  assert.equal(listVolumes(SERIES, [rec(1, [A]), rec(1, [B])])[0].isbn, null);
  assert.equal(listVolumes(SERIES, [rec(1, [A]), rec(1, [A])])[0].isbn, A);
});

test('page counts that differ: the newest record first, the rest listed', () => {
  const [v] = listVolumes(SERIES, [rec(6, [A], { year: 2015, pages: 217 }), rec(6, [A], { pages: 218, heightMm: null }), rec(6, [A], { year: 2018, pages: null })]);
  assert.deepEqual([v.pages, v.otherPages, v.heightMm], [218, [217], 200]);
  const [old] = listVolumes(SERIES, [rec(6, [A], { year: 2015, pages: 217 }), rec(6, [A], { pages: null })]);
  assert.deepEqual([old.pages, old.otherPages], [217, []]);
});
