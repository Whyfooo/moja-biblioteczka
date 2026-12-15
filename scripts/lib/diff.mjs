// Pure logic for scripts/restore-diff.mjs and migrate-v2.mjs. Documents have the backup shape: { id, data }.
import { isDeepStrictEqual } from 'node:util';

const COLLECTIONS = ['series', 'volumes'];
const own = (object, key) => Object.hasOwn(object, key);

/** Below the Firestore limit of 500 operations in one batch. */
export const BATCH_SIZE = 400;

export function splitIntoBatches(changes, size) {
  const batches = [];
  for (let i = 0; i < changes.length; i += size) batches.push(changes.slice(i, i + size));
  return batches;
}

/** Changed fields as { field: { from?, to? } }. A missing key means the field is absent on that side. */
function fieldChanges(current, target) {
  const changes = {};
  for (const field of new Set([...Object.keys(target), ...Object.keys(current)])) {
    if (own(current, field) === own(target, field) && isDeepStrictEqual(current[field], target[field])) continue;
    changes[field] = {
      ...(own(current, field) && { from: current[field] }),
      ...(own(target, field) && { to: target[field] }),
    };
  }
  return changes;
}

/**
 * Compares the database with a backup. Both arguments: { series: [...], volumes: [...] }.
 * Every change says what would bring the document back to the backup:
 *   create (missing in the database), delete (not in the backup), update (different fields).
 * orphan: true marks extra volumes without a series. They belong to cleanup-orphans.mjs.
 */
export function diffWithBackup(current, backup) {
  const names = new Map([...current.series, ...backup.series].map(s => [s.id, s.data.name]));
  const seriesAfterRestore = new Set([...current.series, ...backup.series].map(s => s.id));
  const label = (collection, data) => (collection === 'series'
    ? data.name
    : `${names.get(data.seriesId) ?? `[seria ${data.seriesId}]`}, tom ${data.volNumber}`);

  return COLLECTIONS.flatMap(collection => {
    const currentById = new Map(current[collection].map(d => [d.id, d.data]));
    const backupById = new Map(backup[collection].map(d => [d.id, d.data]));
    const changes = [];
    for (const [id, data] of backupById) {
      if (!currentById.has(id)) {
        changes.push({ collection, id, action: 'create', label: label(collection, data), data });
        continue;
      }
      const fields = fieldChanges(currentById.get(id), data);
      if (Object.keys(fields).length) {
        changes.push({ collection, id, action: 'update', label: label(collection, data), fields });
      }
    }
    for (const [id, data] of currentById) {
      if (backupById.has(id)) continue;
      const orphan = collection === 'volumes' && !seriesAfterRestore.has(data.seriesId);
      changes.push({ collection, id, action: 'delete', label: label(collection, data), data, ...(orphan && { orphan }) });
    }
    return changes;
  });
}

/**
 * A plan lists all changes, none approved. The owner's decisions are recorded by setting approved: true.
 * approveUpdates approves all field changes at once (a rollback of a migration). Creating and deleting
 * documents always needs a separate decision.
 */
export function makePlan(backupFile, changes, { approveUpdates = false } = {}) {
  return {
    backupFile,
    changes: changes.map(change => ({ approved: approveUpdates && change.action === 'update', ...change })),
  };
}

/**
 * Approved changes that can be applied. Throws if the database no longer matches what was approved,
 * so an edit made after the approval is never overwritten.
 */
export function approvedChanges(plan, currentChanges) {
  const key = change => `${change.collection}/${change.id}`;
  const currentByKey = new Map(currentChanges.map(change => [key(change), change]));
  return plan.changes.filter(change => change.approved === true).map(({ approved, ...change }) => {
    if (!isDeepStrictEqual(currentByKey.get(key(change)), change)) {
      throw new Error(`Stan bazy zmienił się od zatwierdzenia planu: ${change.label} (${key(change)}).`);
    }
    if (change.orphan) throw new Error(`Sieroty usuwa cleanup-orphans.mjs: ${change.label}.`);
    if (JSON.stringify(change).includes('"__type"')) throw new Error(`Nieobsługiwany typ wartości: ${change.label}.`);
    return change;
  });
}
