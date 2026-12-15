import test from 'node:test';
import assert from 'node:assert/strict';
import { HALF_VOLUMES, newSeries, newVolume } from '../js/schema.js';
import { BATCH_SIZE, approvedChanges, diffWithBackup, makePlan, splitIntoBatches } from '../scripts/lib/diff.mjs';
import { planMigration, totals } from '../scripts/lib/migration.mjs';

const [half65, half75] = Object.keys(HALF_VOLUMES);
const series = (id, data) => ({ id, data: { name: `Series ${id}`, order: 0, bookcase: 0, ...data } });
const volume = (id, volNumber, data) => ({ id, data: { seriesId: 'a', volNumber, width: 10, read: false, coverUrl: '', ...data } });

// 103 series and 608 volumes, like the real database, but invented.
function bigState() {
  return {
    series: Array.from({ length: 103 }, (_, i) => series(`s${i}`)),
    volumes: [
      ...Array.from({ length: 606 }, (_, i) => volume(`v${i}`, i, { width: 9 + (i % 5), seriesId: `s${i % 103}` })),
      volume(half65, 65, { note: 'x' }), volume(half75, 75),
    ],
  };
}

// What writeChanges does in Firestore, on plain objects.
function apply(state, changes) {
  const result = structuredClone(state);
  for (const { collection, id, action, fields } of changes) {
    assert.equal(action, 'update');
    const { data } = result[collection].find(d => d.id === id);
    for (const [field, change] of Object.entries(fields)) {
      if ('to' in change) data[field] = change.to;
      else delete data[field];
    }
  }
  return result;
}

test('migrates every document; totals change only by the half volumes', () => {
  const state = bigState();
  const plan = planMigration(state);
  assert.equal(plan.changes.length, 711);
  assert.deepEqual([plan.skipped, plan.problems], [0, []]);
  const after = apply(state, plan.changes);
  assert.deepEqual(after, plan.target);
  assert.ok([...after.series, ...after.volumes].every(d => d.data.schemaVersion === 2 && !('width' in d.data)));
  const before = totals(state);
  assert.deepEqual(totals(after), { ...before, 'suma numerów': before['suma numerów'] - 58.5 - 67.5 });
});

test('resumes after an interruption and then has nothing left to do', () => {
  const state = bigState();
  const full = planMigration(state);
  const batches = splitIntoBatches(full.changes, BATCH_SIZE);
  assert.deepEqual(batches.map(b => b.length), [400, 311]);

  const interrupted = apply(state, batches[0]);
  const rest = planMigration(interrupted);
  assert.deepEqual([rest.changes.length, rest.skipped, rest.problems], [311, 400, []]);
  assert.deepEqual(totals(rest.target), totals(full.target));
  const finished = apply(interrupted, rest.changes);
  assert.deepEqual(finished, full.target);
  const again = planMigration(finished);
  assert.deepEqual([again.changes.length, again.skipped, again.problems], [0, 711, []]);
});

test('documents saved as v2 by the panel are skipped, also an edited half volume', () => {
  const state = {
    series: [{ id: 'a', data: newSeries({ name: 'A' }) }],
    volumes: [
      { id: 'new', data: newVolume({ seriesId: 'a', volNumber: 10.5 }) },
      { id: half65, data: newVolume({ seriesId: 'a', volNumber: 6.5, spineMm: 12.5 }) },
    ],
  };
  const { changes, skipped, problems } = planMigration(state);
  assert.deepEqual([changes, skipped, problems], [[], 3, []]);
});

test('reports documents that cannot be migrated safely', () => {
  const problem = (collection, document) => planMigration({ series: [], volumes: [], [collection]: [document] }).problems;
  for (const width of [undefined, null, 0, '10', { __type: 'number', value: 'NaN' }]) {
    assert.match(problem('volumes', volume('x', 1, { width }))[0], /^volumes\/x: zła grubość/);
  }
  for (const number of [NaN, null, '1', -1, 6.3]) assert.match(problem('volumes', volume('x', number))[0], /zły numer/);
  assert.match(problem('volumes', volume('x', 1, { schemaVersion: 3 }))[0], /nieznana wersja/);
  assert.match(problem('series', series('x', { schemaVersion: '2' }))[0], /nieznana wersja/);
  assert.match(problem('series', series('x', { schemaVersion: 2 }))[0], /bez pól/);
  assert.match(problem('volumes', volume('x', 1, { spineMm: 10 }))[0], /już pola v2/);
  assert.match(problem('volumes', volume(half65, 64))[0], /z listy połówek/);
  const stale = { id: 'x', data: { ...newVolume({ seriesId: 'a', volNumber: 6 }), width: 10 } };
  assert.match(problem('volumes', stale)[0], /stare pole width/);
});

test('rollback through a plan restores exactly the state from the backup', () => {
  const backup = bigState();
  const migrated = apply(backup, planMigration(backup).changes);
  const changes = diffWithBackup(migrated, backup);
  const plan = JSON.parse(JSON.stringify(makePlan('b.json', changes, { approveUpdates: true })));
  const approved = approvedChanges(plan, changes);
  assert.equal(approved.length, 711);
  assert.deepEqual(apply(migrated, approved), backup);

  // Interrupted rollback: a new plan holds only the remaining changes.
  const partial = apply(migrated, approved.slice(0, BATCH_SIZE));
  assert.deepEqual(apply(partial, diffWithBackup(partial, backup)), backup);
});
