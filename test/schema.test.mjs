import test from 'node:test';
import assert from 'node:assert/strict';
import { HALF_VOLUMES, newSeries, newVolume, seriesToV2, volumeToV2, withManualSources } from '../js/schema.js';

const v1 = (volNumber, data) => ({ seriesId: 's', volNumber, width: 12, read: true, coverUrl: 'u', ...data });
const [halfId, half] = Object.entries(HALF_VOLUMES)[0];

test('volumeToV2: renames width and fills the new fields', () => {
  assert.deepEqual(volumeToV2('a', v1(3, { note: 'n' })), {
    seriesId: 's', volNumber: 3, read: true, coverUrl: 'u', note: 'n',
    spineMm: 12, heightMm: null, widthMm: null, pages: null, isbn: null, sources: { spineMm: 'manual' }, schemaVersion: 2,
  });
  assert.equal('note' in volumeToV2('a', v1(3)), false);
});

test('volumeToV2: v2 data is untouched, mapping twice gives the same, input is not modified', () => {
  const data = Object.freeze(v1(3));
  const once = volumeToV2('a', data);
  assert.equal(volumeToV2('a', once), once);
  assert.deepEqual(data, v1(3));
});

test('volumeToV2: only listed half volumes change, and only from the expected number', () => {
  assert.deepEqual(Object.values(HALF_VOLUMES), [{ from: 65, to: 6.5 }, { from: 75, to: 7.5 }]);
  assert.equal(volumeToV2(halfId, v1(half.from)).volNumber, half.to);
  assert.equal(volumeToV2(halfId, v1(half.to)).volNumber, half.to);
  assert.equal(volumeToV2(halfId, v1(half.from * 2)).volNumber, half.from * 2);
  for (const number of [0, 15, 65, 71, 75]) assert.equal(volumeToV2('other', v1(number)).volNumber, number);
  assert.equal(volumeToV2('constructor', v1(65)).volNumber, 65);
});

test('volumeToV2: unusable width means unknown thickness without a source', () => {
  for (const width of [undefined, null, 0, -1, NaN, '12']) {
    const { spineMm, sources } = volumeToV2('a', v1(1, { width }));
    assert.equal(spineMm, null, String(width));
    assert.deepEqual(sources, {});
  }
});

test('mapping keeps the id added by docsToArray', () => {
  assert.equal(volumeToV2('a', { id: 'a', ...v1(1) }).id, 'a');
  assert.equal(seriesToV2({ id: 's', name: 'S' }).id, 's');
});

test('seriesToV2: adds format fields, v2 data is untouched', () => {
  const once = seriesToV2({ name: 'S', order: 1 });
  assert.deepEqual(once, { name: 'S', order: 1, heightMm: null, widthMm: null, sources: {}, schemaVersion: 2 });
  assert.equal(seriesToV2(once), once);
});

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
  assert.deepEqual(Object.keys(volume).sort(), Object.keys(volumeToV2('a', v1(1))).sort());
  assert.deepEqual(volume.sources, { spineMm: 'manual' });
  assert.deepEqual(newVolume({ seriesId: 's', volNumber: 1 }).sources, {});
  assert.deepEqual(newSeries({ name: 'S' }), seriesToV2({ name: 'S' }));
  assert.ok(!Object.values(volume).includes(undefined));
});
