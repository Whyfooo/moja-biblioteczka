import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeSkipped, requireCurrent, skippedText, splitByVersion } from '../js/docversion.js';
import { newSeries, newVolume } from '../js/schema.js';

const good = { id: 'good', ...newVolume({ seriesId: 's', volNumber: 1 }) };
const old = { id: 'old', seriesId: 's', volNumber: 65, width: 12 };

test('splitByVersion: only schemaVersion 2 is current', () => {
  const others = [old, ...[1, 3, '2', null, NaN].map(schemaVersion => ({ ...good, schemaVersion }))];
  assert.deepEqual(splitByVersion([good, ...others]), { current: [good], skipped: others });
  assert.deepEqual(splitByVersion([]), { current: [], skipped: [] });
  assert.equal(splitByVersion([newSeries({ name: 'S' })]).current.length, 1);
});

test('requireCurrent: one document in another format blocks a write', () => {
  assert.deepEqual(requireCurrent([good]), [good]);
  assert.deepEqual(requireCurrent([]), []);
  assert.throws(() => requireCurrent([good, old]), { code: 'old-format', message: /formacie \(1\)/ });
});

test('skippedText: Polish plural, empty when there is nothing to say', () => {
  assert.equal(skippedText(0), '');
  for (const [count, word] of [[1, 'dokument'], [2, 'dokumenty'], [5, 'dokumentów'], [12, 'dokumentów'], [22, 'dokumenty'], [711, 'dokumentów']]) {
    assert.equal(skippedText(count), `Pominięto ${count} ${word} w nieobsługiwanym formacie.`);
  }
});

test('describeSkipped: names a document as well as it can', () => {
  const rows = describeSkipped({ series: [{ id: 'a', name: 'Alfa' }, { id: 'b', schemaVersion: 3 }], volumes: [old, { id: 'x', seriesId: 'gone', volNumber: 1, schemaVersion: '2' }] }, new Map([['s', 'Seria']]));
  assert.deepEqual(rows.map(r => Object.values(r).join('|')), [
    'series|a|Alfa|brak', 'series|b|bez nazwy|3', 'volumes|old|Seria, tom 65|brak', 'volumes|x|gone, tom 1|"2"',
  ]);
});

test('every page skips documents in another format', () => {
  for (const page of ['index.html', 'admin.html', 'stats.html', 'scan.html']) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');
    assert.match(html, /splitByVersion\(/, page);
    assert.match(html, /skippedText\(/, page);
  }
});
