import test from 'node:test';
import assert from 'node:assert/strict';
import { moveSeries, nextOrder, parseOrder } from '../js/shelves.js';

const cases = () => [['a', 'b', 'c', 'd'], ['x', 'y'], []];
const move = (id, target) => moveSeries(cases(), id, target)?.map(ids => ids.join('')) ?? null;

test('moveSeries: before the first series gives the first place (B2)', () => {
  assert.deepEqual(move('c', { caseIdx: 0, before: 'a' }), ['cabd', 'xy', '']);
  assert.deepEqual(move('c', { caseIdx: 1, before: 'x' }), ['abd', 'cxy', '']);
});

test('moveSeries: before and after another series, in both directions', () => {
  assert.deepEqual(move('a', { caseIdx: 0, before: 'd' }), ['bcad', 'xy', '']);
  assert.deepEqual(move('a', { caseIdx: 0, after: 'b' }), ['bacd', 'xy', '']);
  assert.deepEqual(move('d', { caseIdx: 0, after: 'a' }), ['adbc', 'xy', '']);
  assert.deepEqual(move('d', { caseIdx: 0, before: 'b' }), ['adbc', 'xy', '']);
  assert.deepEqual(move('a', { caseIdx: 1, after: 'x' }), ['bcd', 'xay', '']);
});

test('moveSeries: no target series means the end, also in an empty bookcase', () => {
  assert.deepEqual(move('a', { caseIdx: 0 }), ['bcda', 'xy', '']);
  assert.deepEqual(move('a', { caseIdx: 2 }), ['bcd', 'xy', 'a']);
});

test('moveSeries: the same place is not a change, also next to its own neighbours (B2)', () => {
  assert.equal(move('b', { caseIdx: 0, before: 'c' }), null);
  assert.equal(move('b', { caseIdx: 0, after: 'a' }), null);
  assert.equal(move('b', { caseIdx: 0, after: 'b' }), null);
  assert.equal(move('b', { caseIdx: 0, before: 'b' }), null);
  assert.equal(move('d', { caseIdx: 0 }), null);
});

test('moveSeries: unknown IDs change nothing', () => {
  assert.equal(move('zzz', { caseIdx: 0 }), null);
  assert.equal(move('a', { caseIdx: 0, before: 'x' }), null);
  assert.equal(move('a', { caseIdx: 7 }), null);
});

test('moveSeries: the input is not modified', () => {
  const input = cases();
  moveSeries(input, 'a', { caseIdx: 1, before: 'x' });
  assert.deepEqual(input, cases());
});

test('nextOrder: one after the highest, never 999 for an empty list', () => {
  assert.equal(nextOrder([]), 0);
  assert.equal(nextOrder([{ order: 46 }, { order: 3 }, {}, { order: NaN }]), 47);
});

test('parseOrder: empty means the end, 0 stays 0, bad text is rejected', () => {
  const series = [{ order: 5 }];
  assert.equal(parseOrder('  ', series), 6);
  assert.equal(parseOrder('0', series), 0);
  assert.equal(parseOrder('12', series), 12);
  for (const text of ['-1', '1.5', 'abc']) assert.equal(parseOrder(text, series), null, text);
});
