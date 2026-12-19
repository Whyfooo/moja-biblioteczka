import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HEIGHT_MM, drawnHeight, heightNote } from '../js/shelfheight.js';

const height = (heightMm, source) => ({ heightMm, sources: source ? { heightMm: source } : {} });

test('drawnHeight: the volume wins over the series, the series over the default', () => {
  assert.deepEqual(drawnHeight(height(210, 'manual'), height(181, 'bn')), { heightMm: 210, source: 'manual' });
  assert.deepEqual(drawnHeight(height(null), height(181, 'manual')), { heightMm: 181, source: 'manual' });
  assert.deepEqual(drawnHeight(height(null), height(174.5, 'photo')), { heightMm: 174.5, source: 'photo' });
  assert.deepEqual(drawnHeight(height(null), height(200, 'bn')), { heightMm: 200, source: 'bn' });
  assert.deepEqual(drawnHeight(height(null), height(null)), { heightMm: DEFAULT_HEIGHT_MM, source: null });
});

test('drawnHeight: missing documents and fields, and a height without a source', () => {
  assert.deepEqual(drawnHeight({}, undefined), { heightMm: 190, source: null });
  assert.deepEqual(drawnHeight({ heightMm: 182 }, {}), { heightMm: 182, source: 'manual' });
});

test('drawnHeight: a broken value is skipped, so it cannot stretch the shelf or reach a style', () => {
  for (const bad of [0, -5, 19, 5000, NaN, Infinity, '200', '1px;color:red', {}, true]) {
    assert.deepEqual(drawnHeight(height(bad, 'manual'), height(200, 'bn')), { heightMm: 200, source: 'bn' }, String(bad));
    assert.equal(drawnHeight(height(null), height(bad, 'manual')).source, null, String(bad));
  }
  assert.equal(drawnHeight(height(50, 'manual'), null).heightMm, 50);
  assert.equal(drawnHeight(height(500, 'manual'), null).heightMm, 500);
});

test('heightNote: says what is not a measurement, stays silent about measurements', () => {
  assert.equal(heightNote({ heightMm: 200, source: 'bn' }), 'Wysokość ok. 200 mm (BN)');
  assert.equal(heightNote({ heightMm: 203.2, source: 'openlibrary' }), 'Wysokość ok. 203,2 mm (Open Library)');
  assert.equal(heightNote({ heightMm: 190, source: null }), 'Wysokość nieznana, rysuję 190 mm');
  for (const source of ['manual', 'photo', 'constructor']) assert.equal(heightNote({ heightMm: 181, source }), '', source);
});
