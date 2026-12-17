import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTEMPTS, MAX_BYTES, MAX_SIDE, fitSize } from '../js/photo.js';

test('fitSize: shrinks the longer side, keeps the proportions, never enlarges', () => {
  assert.deepEqual(fitSize(4096, 3072, 2048), { width: 2048, height: 1536 });
  assert.deepEqual(fitSize(3000, 4000, 2048), { width: 1536, height: 2048 });
  assert.deepEqual(fitSize(800, 600, 2048), { width: 800, height: 600 });
  assert.deepEqual(fitSize(10000, 1, 2048), { width: 2048, height: 1 });
});

test('attempts start at full quality, then only get smaller; the limit is below 2 MiB', () => {
  assert.deepEqual(ATTEMPTS[0], { maxSide: MAX_SIDE, quality: 0.85 });
  const sizes = ATTEMPTS.map(a => a.maxSide);
  assert.deepEqual(sizes, sizes.toSorted((a, b) => b - a));
  assert.ok(MAX_BYTES < 2 * 1024 * 1024);
});
