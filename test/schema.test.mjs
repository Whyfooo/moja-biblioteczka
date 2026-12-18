import test from 'node:test';
import assert from 'node:assert/strict';
import { newSeries, newVolume, withManualSources } from '../js/schema.js';

test('withManualSources: changed is manual, unchanged keeps its source, empty loses it', () => {
  const current = { spineMm: 12, heightMm: 190, pages: 200, sources: { spineMm: 'estimate', heightMm: 'bn', pages: 'bn' } };
  const saved = withManualSources(current, { spineMm: 12.5, heightMm: 190, widthMm: null, pages: null, note: 'x' });
  assert.deepEqual(saved.sources, { spineMm: 'manual', heightMm: 'bn' });
  assert.equal(saved.schemaVersion, 2);
  assert.equal(saved.note, 'x');
  assert.equal(current.sources.spineMm, 'estimate');
});

test('withManualSources: fields that are not being saved keep their sources', () => {
  assert.deepEqual(withManualSources({ pages: 9, sources: { pages: 'bn' } }, { spineMm: 10 }).sources, { pages: 'bn', spineMm: 'manual' });
});

test('newVolume and newSeries give complete v2 documents without undefined', () => {
  const volume = newVolume({ seriesId: 's', volNumber: 6.5, spineMm: 12.5 });
  assert.deepEqual(volume, {
    seriesId: 's', volNumber: 6.5, spineMm: 12.5, heightMm: null, widthMm: null, pages: null, isbn: null, read: false, coverUrl: '',
    sources: { spineMm: 'manual' }, schemaVersion: 2,
  });
  assert.deepEqual(newVolume({ seriesId: 's', volNumber: 1 }).sources, {});
  assert.deepEqual(newSeries({ name: 'S' }), { name: 'S', heightMm: null, widthMm: null, sources: {}, schemaVersion: 2 });
  assert.ok(!Object.values(volume).includes(undefined));
});
