// Migrates all documents to data model v2 (docs/ETAP-2.md).
//
//   node scripts/migrate-v2.mjs                        dry run (default): reads the database, writes nothing
//   node scripts/migrate-v2.mjs --from-backup <file>   trial on a local backup, without Firestore
//   node scripts/migrate-v2.mjs --apply
//
// --apply needs a backup of the current state made today, and asks for the number of changes and the owner's login.
// It writes in batches. Documents with schemaVersion 2 are skipped, so after an interruption just make
// a new backup and run it again. Rollback: restore-diff.mjs with the backup from before the migration.
import { terminate } from 'firebase/firestore';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { BACKUP_DIR, newestFromToday, readBackups } from './lib/backups.mjs';
import { diffWithBackup } from './lib/diff.mjs';
import { ask, asOwner, db, readState, writeChanges } from './lib/firestore.mjs';
import { planMigration, totals } from './lib/migration.mjs';

const EXAMPLES = 3;

const { values: options } = parseArgs({
  options: {
    'from-backup': { type: 'string' },
    'dry-run': { type: 'boolean' },
    apply: { type: 'boolean' },
  },
});

const show = side => (side === undefined ? '(brak)' : JSON.stringify(side));

function printChange({ collection, id, label, fields }) {
  const details = Object.entries(fields).map(([f, { from, to }]) => `${f}: ${show(from)} -> ${show(to)}`).join(', ');
  console.log(`  ${collection}/${id}  ${label}\n      ${details}`);
}

function printPlan(state, { target, changes, skipped, problems }) {
  const ofSeries = changes.filter(c => c.collection === 'series');
  const ofVolumes = changes.filter(c => c.collection === 'volumes');
  console.log(`Do zmiany: ${changes.length} (serie: ${ofSeries.length}, tomy: ${ofVolumes.length}). Pominięte, już v2: ${skipped}.`);

  for (const [name, list] of [['Serie', ofSeries], ['Tomy', ofVolumes]]) {
    if (!list.length) continue;
    console.log(`\n${name}, przykłady:`);
    list.slice(0, EXAMPLES).forEach(printChange);
  }

  const renumbered = ofVolumes.filter(c => c.fields.volNumber);
  console.log(`\nZmiany numeru tomu (wszystkie): ${renumbered.length}`);
  renumbered.forEach(printChange);

  const before = totals(state), after = totals(target);
  console.log('\nLiczniki przed -> po:');
  for (const name of Object.keys(before)) {
    console.log(`  ${name}: ${before[name]} -> ${after[name]}${before[name] === after[name] ? '' : '  (zmiana)'}`);
  }

  console.log(`\nProblemy: ${problems.length}`);
  problems.forEach(p => console.log(`  ${p}`));
}

async function main() {
  if (options.apply && (options['dry-run'] || options['from-backup'])) {
    throw new Error('--apply nie łączy się z --dry-run ani --from-backup.');
  }
  const file = options['from-backup'] && basename(options['from-backup']);
  const state = file ? JSON.parse(await readFile(join(BACKUP_DIR, file), 'utf8')).collections : await readState();
  const plan = planMigration(state);

  console.log(`Tryb: ${options.apply ? 'MIGRACJA (--apply)' : 'dry-run, nic nie zostanie zmienione'}`);
  console.log(`Źródło: ${file ? `kopia ${file}` : 'baza Firestore'}`);
  printPlan(state, plan);
  if (!options.apply) return;

  if (plan.problems.length) throw new Error('Najpierw trzeba usunąć problemy z listy. Nic nie zmieniono.');
  if (!plan.changes.length) return;
  if (!process.stdin.isTTY) throw new Error('--apply działa tylko w interaktywnym terminalu.');
  const backup = newestFromToday(await readBackups());
  if (!backup || diffWithBackup(state, backup.collections).length) {
    throw new Error('Brak dzisiejszej kopii obecnego stanu bazy. Uruchom najpierw: npm run backup');
  }
  console.log(`\nKopia obecnego stanu: ${backup.file}`);
  if (plan.skipped === 0) console.log('To kopia sprzed migracji. Zachowaj ją, bo jest potrzebna do wycofania.');

  const count = String(plan.changes.length);
  if ((await ask(`\nWpisz ${count}, żeby potwierdzić zmiany: `)).trim() !== count) {
    console.log('Przerwano, nic nie zmieniono.');
    return;
  }

  await asOwner(async () => {
    if (diffWithBackup(await readState(), state).length) {
      throw new Error('Baza zmieniła się od początku działania skryptu. Nic nie zmieniono.');
    }
    await writeChanges(plan.changes);
  });

  const after = await readState();
  const left = diffWithBackup(after, plan.target);
  if (left.length) throw new Error(`Baza różni się od oczekiwanego stanu w ${left.length} dokumentach: ${left.slice(0, 5).map(c => c.label).join('; ')}`);
  console.log(`Migracja zakończona i sprawdzona: ${after.series.length} serii, ${after.volumes.length} tomów, wszystko w v2.`);
  console.log('Zrób teraz nową kopię: npm run backup');
}

try {
  await main();
} catch (error) {
  console.error(`BŁĄD: ${error.message}`);
  process.exitCode = 1;
} finally {
  await terminate(db);
}
