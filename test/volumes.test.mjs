import test from 'node:test';
import assert from 'node:assert/strict';
import { formatVolumeNumbers, parseBulkVolumes, parseVolumeNumber, splitExisting, volumesWord } from '../js/volumes.js';

const nums = raw => {
  const { entries, errors } = parseBulkVolumes(raw, 9);
  assert.deepEqual(errors, []);
  return entries.map(e => e.num);
};

test('parseBulkVolumes: single numbers, including 0, blank lines and CRLF', () => {
  assert.deepEqual(nums('0\r\n\r\n  5  \n2'), [0, 2, 5]);
});

test('parseBulkVolumes: ranges with any spaces around the dash', () => {
  for (const raw of ['1-3', '1 - 3', '1- 3', '1   -3', '1\t-\t3', '1–3']) assert.deepEqual(nums(raw), [1, 2, 3], raw);
  assert.deepEqual(nums('4-4'), [4]);
});

test('parseBulkVolumes: number and thickness', () => {
  assert.deepEqual(parseBulkVolumes('1 12\n2', 9).entries, [{ num: 1, spineMm: 12 }, { num: 2, spineMm: 9 }]);
});

test('parseBulkVolumes: half volumes and fractional thickness', () => {
  assert.deepEqual(parseBulkVolumes('7\n6.5 12.5\n6\n10.5\n8 9,5', null).entries, [
    { num: 6, spineMm: null }, { num: 6.5, spineMm: 12.5 }, { num: 7, spineMm: null }, { num: 8, spineMm: 9.5 }, { num: 10.5, spineMm: null },
  ]);
  assert.match(parseBulkVolumes('6,5', 9).errors[0], /z kropką/);
});

test('parseBulkVolumes: repeated numbers are merged, the entry from the failed test gives 53 volumes', () => {
  assert.equal(nums('1-13\n2-53').length, 53);
});

test('parseBulkVolumes: explicit thickness wins over the default in any order', () => {
  for (const raw of ['1-2\n2 12', '2 12\n1-2', '2 12\n1-2\n2', '2 12\n2 12\n1']) {
    assert.deepEqual(parseBulkVolumes(raw, 9).entries, [{ num: 1, spineMm: 9 }, { num: 2, spineMm: 12 }], raw);
  }
});

test('parseBulkVolumes: bad lines are reported', () => {
  for (const raw of ['13-1', '6.3', '6,5', '6,5 12', '1-6.5', '6.5-8', '5 12.55', '5 1.2.3', '1-13 9', '1 - 2 9', 'abc', '-3', '1-', '1 2 3', '5 0', '5 100', '1-100000', '1, 2', '5 12\n5 13']) {
    assert.equal(parseBulkVolumes(raw, 9).errors.length, 1, raw);
  }
});

test('parseBulkVolumes: error names the line number and its content', () => {
  const { errors } = parseBulkVolumes('1\n\nfoo\n2', 9);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^Linia 3 \(„foo”\)/);
});

test('parseBulkVolumes: at most 500 volumes in total', () => {
  assert.equal(nums('1-500').length, 500);
  assert.equal(parseBulkVolumes('1-300\n301-501', 9).errors.length, 1);
  assert.equal(parseBulkVolumes('1-501', 9).errors.length, 1);
});

test('splitExisting: 6.5 is a duplicate of 6.5, not of 65', () => {
  assert.deepEqual(splitExisting([{ num: 6.5 }], [{ volNumber: 6.5 }]).skipped, [6.5]);
  assert.deepEqual(splitExisting([{ num: 6.5 }], [{ volNumber: 65 }]).skipped, []);
});

test('splitExisting: separates new volumes from existing ones', () => {
  const { entries } = parseBulkVolumes('1-3', 9);
  const { toAdd, skipped } = splitExisting(entries, [{ volNumber: 2 }, { volNumber: 7 }]);
  assert.deepEqual(toAdd.map(e => e.num), [1, 3]);
  assert.deepEqual(skipped, [2]);
});

test('formatVolumeNumbers', () => {
  assert.equal(formatVolumeNumbers([13, 1, 3, 4, 5, 4]), '1, 3–5, 13');
  assert.equal(formatVolumeNumbers([7, 6.5, 5, 6, 8]), '5–6, 6.5, 7–8');
  assert.equal(formatVolumeNumbers([]), '');
});

test('volumesWord: Polish plural', () => {
  const words = { 1: 'tom', 2: 'tomy', 4: 'tomy', 5: 'tomów', 12: 'tomów', 14: 'tomów', 21: 'tomów', 22: 'tomy', 112: 'tomów' };
  for (const [count, word] of Object.entries(words)) assert.equal(volumesWord(Number(count)), word, count);
});

test('parseVolumeNumber: whole and half numbers, nothing is cut off silently', () => {
  assert.equal(parseVolumeNumber('0'), 0);
  assert.equal(parseVolumeNumber(' 71 '), 71);
  assert.equal(parseVolumeNumber('6.5'), 6.5);
  assert.equal(parseVolumeNumber(' 6,5 '), 6.5);
  for (const text of ['', '6.3', '6.55', '6.', '-1', '1e3', 'abc']) assert.equal(parseVolumeNumber(text), null, text);
});
