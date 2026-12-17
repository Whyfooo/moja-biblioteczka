import test from 'node:test';
import assert from 'node:assert/strict';
import { createCodeFilter, createDetector, watchBarcode } from '../js/barcode.js';

const A = '9788365229939', B = '9788380012080';

test('a code counts after two equal readings', () => {
  const read = createCodeFilter();
  assert.deepEqual([[A], [], [A]].map(read), [{}, {}, { isbn: A }]);
  const changed = createCodeFilter();
  assert.deepEqual([[A], [B], [A], [A]].map(changed), [{}, {}, {}, { isbn: A }]);
});

test('other codes, misreads and two books are not accepted', () => {
  const read = createCodeFilter();
  for (const codes of [['5901234123457'], ['9788365229933'], ['978'], [A, B], [A, B], [A], [A, B], [A]]) assert.deepEqual(read(codes), {});
  assert.deepEqual(read([A, A, '5901234123457']), { isbn: A });
});

test('the previous volume is skipped until it disappears', () => {
  const ignored = new Set([A]);
  const read = createCodeFilter(ignored);
  assert.deepEqual([read([A]), read([A])], [{ isSame: true }, { isSame: true }]);
  assert.deepEqual([read([B]), read([B])], [{}, { isbn: B }]);
  for (let i = 0; i < 9; i++) read([]);
  assert.deepEqual(read([A]), { isSame: true }); // only a moment of blur
  for (let i = 0; i < 10; i++) read([]);
  assert.deepEqual([read([A]), read([A])], [{}, { isbn: A }]);
});

test('createDetector: only with EAN-13', async () => {
  const fake = formats => class { static getSupportedFormats = async () => formats; };
  assert.equal(await createDetector(undefined), null);
  assert.equal(await createDetector(fake(['qr_code'])), null);
  assert.ok(await createDetector(fake(['qr_code', 'ean_13'])));
});

test('watchBarcode: goes on after errors, stops when aborted', async () => {
  let broken = 0;
  const run = (answers, signal = new AbortController().signal) => watchBarcode({
    detector: { detect: async () => { const a = answers.shift(); if (!a) throw new Error('not ready'); return a.map(rawValue => ({ rawValue })); } },
    video: {}, signal, onSame() {}, onBroken() { broken++; }, pause: 0, errorPause: 0,
  });
  assert.equal(await run([null, [A], null, [A]]), A);
  assert.equal(await run([[A], [A]], AbortSignal.abort()), null);
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal(broken, 0);
    assert.equal(await run([...Array(7).fill(null), [A], [A]]), A); // told once, and works again when the detector does
    assert.equal(broken, 1);
  } finally { console.error = original; }
});
