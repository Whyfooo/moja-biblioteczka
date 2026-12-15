// Lists volumes whose seriesId points to a series that no longer exists, and optionally deletes them.
//
//   node scripts/cleanup-orphans.mjs                          dry run (default), only reads
//   node scripts/cleanup-orphans.mjs --apply                  deletes, after today's `npm run backup`
//   node scripts/cleanup-orphans.mjs --apply --include-known  also deletes volumes of series known from backups
// --apply asks for the owner's e-mail and password in the terminal.
import { doc, writeBatch, terminate } from 'firebase/firestore';
import { parseArgs } from 'node:util';
import { newestFromToday, readBackups } from './lib/backups.mjs';
import { ask, asOwner, db, readCollection } from './lib/firestore.mjs';
import { deletionProblems, findOrphans, formatNumbers, selectForDeletion } from './lib/orphans.mjs';

const BATCH_LIMIT = 500;

const { values: options } = parseArgs({
  options: {
    'dry-run': { type: 'boolean' },
    apply: { type: 'boolean' },
    'include-known': { type: 'boolean' },
  },
});
if (options.apply && options['dry-run']) throw new Error('Podaj --dry-run albo --apply, nie oba.');

async function deleteVolumes(volumes) {
  for (let i = 0; i < volumes.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const volume of volumes.slice(i, i + BATCH_LIMIT)) batch.delete(doc(db, 'volumes', volume.id));
    await batch.commit();
  }
}

async function main() {
  const [series, volumes, backups] = await Promise.all([
    readCollection('series'), readCollection('volumes'), readBackups(),
  ]);
  const knownNames = new Map(backups.flatMap(b => b.collections.series.map(s => [s.id, s.data.name])));
  const groups = findOrphans(series, volumes, knownNames);
  const total = groups.reduce((sum, g) => sum + g.volumes.length, 0);
  const toDelete = selectForDeletion(groups, { includeKnown: options['include-known'] });

  console.log(`Tryb: ${options.apply ? 'USUWANIE (--apply)' : 'dry-run, nic nie zostanie zmienione'}`);
  console.log(`W bazie: ${series.length} serii, ${volumes.length} tomów. Osierocone tomy: ${total}.`);
  for (const group of groups) {
    const known = group.name !== null;
    console.log(`\nSeria ${known ? `„${group.name}” (znana z kopii)` : 'bez nazwy (nie ma jej w żadnej kopii)'}, ID ${group.seriesId}`);
    console.log(`  tomów: ${group.volumes.length}, numery: ${formatNumbers(group.volumes)}`);
    if (known && !options['include-known']) console.log('  POMINIĘTA: prawdziwa seria. Usunie ją dopiero --include-known.');
  }
  console.log(`\nDo usunięcia: ${toDelete.length}.`);
  if (!options.apply || toDelete.length === 0) return;

  const problems = deletionProblems({ series, toDelete, backup: newestFromToday(backups) });
  if (!process.stdin.isTTY) problems.push('--apply działa tylko w interaktywnym terminalu.');
  if (problems.length) throw new Error(problems.join('\n'));

  const answer = await ask(`Wpisz ${toDelete.length}, żeby potwierdzić usunięcie: `);
  if (answer.trim() !== String(toDelete.length)) {
    console.log('Przerwano, nic nie usunięto.');
    return;
  }
  await asOwner(() => deleteVolumes(toDelete));

  const left = new Set((await readCollection('volumes')).map(v => v.id));
  const remaining = toDelete.filter(v => left.has(v.id)).length;
  if (remaining) throw new Error(`Po usunięciu w bazie nadal jest ${remaining} tomów z listy.`);
  console.log(`Usunięto ${toDelete.length} tomów. W bazie zostało ${left.size}.`);
}

try {
  await main();
} catch (error) {
  console.error(`BŁĄD: ${error.message}`);
  process.exitCode = 1;
} finally {
  await terminate(db);
}
