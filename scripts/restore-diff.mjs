// Compares Firestore with a backup and, after the owner's approval, brings chosen documents back.
//
//   node scripts/restore-diff.mjs --backup <file>                      dry run (default): lists every difference
//   node scripts/restore-diff.mjs --backup <file> --save-plan <plan>   also writes a plan, nothing approved in it
//   node scripts/restore-diff.mjs --backup <file> --plan <plan>        dry run of the approved changes only
//   node scripts/restore-diff.mjs --backup <file> --plan <plan> --apply
//
// --apply changes only plan entries with "approved": true, in one atomic batch, and restores documents under
// their original IDs. It needs a backup of the current state made today, and asks for the owner's login.
import { deleteField, doc, terminate, writeBatch } from 'firebase/firestore';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { BACKUP_DIR, newestFromToday, readBackups } from './lib/backups.mjs';
import { approvedChanges, diffWithBackup, makePlan } from './lib/diff.mjs';
import { ask, asOwner, db, readCollection } from './lib/firestore.mjs';

const BATCH_LIMIT = 500;
const ACTION_NAMES = { create: 'PRZYWRÓCIĆ brakujący', delete: 'USUNĄĆ dodatkowy', update: 'COFNĄĆ zmianę pól' };

const { values: options } = parseArgs({
  options: {
    backup: { type: 'string' },
    plan: { type: 'string' },
    'save-plan': { type: 'string' },
    'dry-run': { type: 'boolean' },
    apply: { type: 'boolean' },
  },
});

const readState = async () => ({ series: await readCollection('series'), volumes: await readCollection('volumes') });
const show = side => (side === undefined ? '(brak)' : JSON.stringify(side));

function print(changes) {
  for (const action of Object.keys(ACTION_NAMES)) {
    const regular = changes.filter(c => c.action === action && !c.orphan);
    if (!regular.length) continue;
    console.log(`\n${ACTION_NAMES[action]} (${regular.length}):`);
    for (const change of regular) {
      const details = change.fields
        ? Object.entries(change.fields).map(([f, { from, to }]) => `${f}: ${show(from)} -> ${show(to)}`).join(', ')
        : JSON.stringify(change.data);
      console.log(`  ${change.collection}/${change.id}  ${change.label}\n      ${details}`);
    }
  }
  const orphans = changes.filter(c => c.orphan);
  if (orphans.length) console.log(`\nSIEROTY (${orphans.length}): nie ma ich w kopii ani ich serii. Usuwa je cleanup-orphans.mjs.`);
}

async function applyChanges(changes) {
  const batch = writeBatch(db);
  for (const { collection, id, action, data, fields } of changes) {
    const ref = doc(db, collection, id);
    if (action === 'create') batch.set(ref, data);
    else if (action === 'delete') batch.delete(ref);
    else {
      batch.update(ref, Object.fromEntries(Object.entries(fields)
        .map(([field, change]) => [field, 'to' in change ? change.to : deleteField()])));
    }
  }
  await batch.commit();
}

async function main() {
  if (!options.backup) throw new Error('Podaj kopię: --backup <nazwa pliku z backups/>');
  if (options.apply && options['dry-run']) throw new Error('Podaj --dry-run albo --apply, nie oba.');
  if (options.apply && !options.plan) throw new Error('--apply wymaga zatwierdzonego planu: --plan <plik>');

  const backupFile = basename(options.backup);
  const backup = JSON.parse(await readFile(join(BACKUP_DIR, backupFile), 'utf8')).collections;
  const state = await readState();
  const changes = diffWithBackup(state, backup);

  console.log(`Tryb: ${options.apply ? 'PRZYWRACANIE (--apply)' : 'dry-run, nic nie zostanie zmienione'}`);
  console.log(`Kopia ${backupFile}: ${backup.series.length} serii, ${backup.volumes.length} tomów.`);
  console.log(`Baza: ${state.series.length} serii, ${state.volumes.length} tomów. Różnic: ${changes.length}.`);

  if (!options.plan) {
    print(changes);
    if (options['save-plan']) {
      await writeFile(options['save-plan'], JSON.stringify(makePlan(backupFile, changes), null, 2) + '\n', { flag: 'wx' });
      console.log(`\nPlan zapisany (nic nie jest zatwierdzone): ${options['save-plan']}`);
    }
    return;
  }

  const plan = JSON.parse(await readFile(options.plan, 'utf8'));
  if (plan.backupFile !== backupFile) throw new Error(`Plan dotyczy innej kopii: ${plan.backupFile}.`);
  const approved = approvedChanges(plan, changes);
  console.log(`\nZatwierdzone w planie: ${approved.length}. Pozostałe różnice zostaną bez zmian.`);
  print(approved);
  if (!options.apply || approved.length === 0) return;

  if (approved.length > BATCH_LIMIT) throw new Error(`Za dużo zmian na jeden zapis (limit ${BATCH_LIMIT}).`);
  if (!process.stdin.isTTY) throw new Error('--apply działa tylko w interaktywnym terminalu.');
  const fresh = newestFromToday(await readBackups());
  if (!fresh || diffWithBackup(state, fresh.collections).length) {
    throw new Error('Brak dzisiejszej kopii obecnego stanu bazy. Uruchom najpierw: npm run backup');
  }

  const answer = await ask(`\nWpisz ${approved.length}, żeby potwierdzić zmiany: `);
  if (answer.trim() !== String(approved.length)) {
    console.log('Przerwano, nic nie zmieniono.');
    return;
  }
  await asOwner(() => applyChanges(approved));

  const after = await readState();
  const left = diffWithBackup(after, backup);
  const unfinished = approved.filter(a => left.some(l => l.collection === a.collection && l.id === a.id));
  if (unfinished.length) throw new Error(`Nie przywrócono ${unfinished.length} zmian: ${unfinished.map(c => c.label).join('; ')}`);
  console.log(`Zmieniono ${approved.length} dokumentów. Baza: ${after.series.length} serii, ${after.volumes.length} tomów.`);
  console.log(`Różnice, które zostały: ${left.length}, w tym sieroty: ${left.filter(c => c.orphan).length}.`);
}

try {
  await main();
} catch (error) {
  console.error(`BŁĄD: ${error.message}`);
  process.exitCode = 1;
} finally {
  await terminate(db);
}
