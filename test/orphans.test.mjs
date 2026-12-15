import test from 'node:test';
import assert from 'node:assert/strict';
import { deletionProblems, findOrphans, formatNumbers, selectForDeletion } from '../scripts/lib/orphans.mjs';

const series = [{ id: 's1', data: { name: 'Existing' } }];
const vol = (id, seriesId, volNumber) => ({ id, data: { seriesId, volNumber, width: 9 } });
const volumes = [vol('a', 's1', 1), vol('b', 'gone', 2), vol('c', 'gone', 1), vol('d', 'gone', 2), vol('e', 'real', 1)];
const names = new Map([['real', 'Deleted real series'], ['s1', 'Existing']]);

test('findOrphans groups only volumes without a series and sorts them', () => {
  const groups = findOrphans(series, volumes, names);
  assert.deepEqual(groups.map(g => [g.seriesId, g.name, g.volumes.map(v => v.id)]),
    [['gone', null, ['c', 'b', 'd']], ['real', 'Deleted real series', ['e']]]);
  assert.deepEqual(findOrphans(series, [volumes[0]], names), []);
});

test('selectForDeletion skips series known from backups unless asked', () => {
  const groups = findOrphans(series, volumes, names);
  assert.deepEqual(selectForDeletion(groups).map(v => v.id), ['c', 'b', 'd']);
  assert.deepEqual(selectForDeletion(groups, { includeKnown: true }).map(v => v.id), ['c', 'b', 'd', 'e']);
});

test('deletionProblems requires a backup with identical copies and a non-empty series list', () => {
  const toDelete = [vol('b', 'gone', 2)];
  const backupOf = list => ({ collections: { volumes: list } });
  assert.deepEqual(deletionProblems({ series, toDelete, backup: backupOf([vol('b', 'gone', 2)]) }), []);
  assert.equal(deletionProblems({ series, toDelete, backup: undefined }).length, 1);
  assert.equal(deletionProblems({ series, toDelete, backup: backupOf([]) }).length, 1);
  assert.equal(deletionProblems({ series, toDelete, backup: backupOf([vol('b', 'gone', 3)]) }).length, 1);
  assert.equal(deletionProblems({ series: [], toDelete, backup: backupOf(toDelete) }).length, 1);
});

test('formatNumbers marks duplicates', () => {
  assert.equal(formatNumbers([vol('a', 'x', 1), vol('b', 'x', 2), vol('c', 'x', 2), vol('d', 'x', 6.5)]), '1, 2 (×2), 6.5');
});
