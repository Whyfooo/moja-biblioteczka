// Pure logic for scripts/cleanup-orphans.mjs. No Firestore access, so it can be tested.
// Documents have the shape used in backups: { id, data }.
import { isDeepStrictEqual } from 'node:util';

/**
 * Groups volumes whose seriesId points to a series that does not exist.
 * knownNames: Map(seriesId -> name) collected from backups. A group with a known name is a real series
 * that was deleted at some point, not test data.
 */
export function findOrphans(series, volumes, knownNames = new Map()) {
  const existing = new Set(series.map(s => s.id));
  const groups = new Map();
  for (const volume of volumes) {
    const { seriesId } = volume.data;
    if (existing.has(seriesId)) continue;
    if (!groups.has(seriesId)) {
      groups.set(seriesId, { seriesId, name: knownNames.get(seriesId) ?? null, volumes: [] });
    }
    groups.get(seriesId).volumes.push(volume);
  }
  for (const group of groups.values()) {
    group.volumes.sort((a, b) => a.data.volNumber - b.data.volNumber);
  }
  return [...groups.values()];
}

/** Volumes that --apply may delete. Groups of known series need an explicit opt-in. */
export function selectForDeletion(groups, { includeKnown = false } = {}) {
  return groups.filter(g => includeKnown || g.name === null).flatMap(g => g.volumes);
}

/** Returns the reasons not to delete. An empty array means it is safe to go on. */
export function deletionProblems({ series, toDelete, backup }) {
  const problems = [];
  if (series.length === 0) problems.push('Kolekcja series jest pusta, więc każdy tom wygląda na sierotę.');
  if (!backup) {
    problems.push('Brak dzisiejszej kopii. Uruchom najpierw: npm run backup');
    return problems;
  }
  const saved = new Map(backup.collections.volumes.map(v => [v.id, v.data]));
  const missing = toDelete.filter(v => !isDeepStrictEqual(saved.get(v.id), v.data));
  if (missing.length) {
    problems.push(`Dzisiejsza kopia nie zawiera ${missing.length} z ${toDelete.length} tomów do usunięcia `
      + '(albo mają w niej inne dane). Uruchom ponownie: npm run backup');
  }
  return problems;
}

/** [1,2,2,3] -> "1, 2 (×2), 3" */
export function formatNumbers(volumes) {
  const counts = new Map();
  for (const { data } of volumes) counts.set(data.volNumber, (counts.get(data.volNumber) ?? 0) + 1);
  return [...counts].map(([number, count]) => (count > 1 ? `${number} (×${count})` : `${number}`)).join(', ');
}
