import test from 'node:test';
import assert from 'node:assert/strict';
import { approvedChanges, diffWithBackup, makePlan } from '../scripts/lib/diff.mjs';

const series = (id, data) => ({ id, data: { name: `Series ${id}`, order: 0, ...data } });
const volume = (id, seriesId, volNumber, data) => ({ id, data: { seriesId, volNumber, ...data } });
const backup = {
  series: [series('a'), series('b')],
  volumes: [volume('v1', 'a', 1), volume('v2', 'a', 2, { note: 'x' }), volume('v3', 'b', 1)],
};
const current = {
  series: [series('a', { order: 5 })],
  volumes: [volume('v1', 'a', 1), volume('v2', 'a', 9, { read: true }), volume('v3', 'b', 1), volume('dup', 'a', 1), volume('o', 'gone', 1)],
};
const summary = changes => changes.map(c => [c.action, c.collection, c.id, c.orphan ?? false]);

test('identical states have no differences', () => {
  assert.deepEqual(diffWithBackup(structuredClone(backup), backup), []);
});

test('finds missing, changed and extra documents', () => {
  const changes = diffWithBackup(current, backup);
  assert.deepEqual(summary(changes), [
    ['update', 'series', 'a', false], ['create', 'series', 'b', false],
    ['update', 'volumes', 'v2', false], ['delete', 'volumes', 'dup', false], ['delete', 'volumes', 'o', true],
  ]);
  assert.deepEqual(changes[0].fields, { order: { from: 5, to: 0 } });
  assert.deepEqual(changes[1].data, backup.series[1].data);
  assert.deepEqual(changes[2].fields, { volNumber: { from: 9, to: 2 }, note: { to: 'x' }, read: { from: true } });
  assert.equal(changes[3].label, 'Series a, tom 1');
});

test('a plan approves nothing by default and survives JSON', () => {
  const changes = diffWithBackup(current, backup);
  const plan = JSON.parse(JSON.stringify(makePlan('b.json', changes)));
  assert.deepEqual(approvedChanges(plan, changes), []);
  for (const change of plan.changes) if (!change.orphan) change.approved = true;
  assert.deepEqual(approvedChanges(plan, changes), changes.filter(c => !c.orphan));
});

test('approveUpdates approves field changes only', () => {
  const plan = makePlan('b.json', diffWithBackup(current, backup), { approveUpdates: true });
  for (const { action, approved } of plan.changes) assert.equal(approved, action === 'update');
});

test('refuses changes that differ from the approved ones, and orphans', () => {
  const changes = diffWithBackup(current, backup);
  const approve = id => {
    const plan = makePlan('b.json', changes);
    plan.changes.find(c => c.id === id).approved = true;
    return plan;
  };
  const edited = structuredClone(current);
  edited.series[0].data.order = 7;
  assert.throws(() => approvedChanges(approve('a'), diffWithBackup(edited, backup)), /zmienił się/);
  assert.throws(() => approvedChanges(approve('b'), diffWithBackup(backup, backup)), /zmienił się/);
  assert.throws(() => approvedChanges(approve('o'), changes), /cleanup-orphans/);
});
