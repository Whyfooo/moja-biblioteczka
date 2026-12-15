// Lists volumes whose seriesId points to a series that no longer exists, and optionally deletes them.
//
//   node scripts/cleanup-orphans.mjs                          dry run (default), only reads
//   node scripts/cleanup-orphans.mjs --apply                  deletes, after today's `npm run backup`
//   node scripts/cleanup-orphans.mjs --apply --include-known  also deletes volumes of series known from backups
//
// --apply asks for the owner's e-mail and password in the terminal, because the rules allow only the owner
// to write. They are never read from arguments and never stored.
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, collection, getDocsFromServer, doc, writeBatch, terminate } from 'firebase/firestore';
import { readdir, readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { firebaseConfig } from '../js/config.js';
import { deletionProblems, findOrphans, formatNumbers, selectForDeletion } from './lib/orphans.mjs';

const BATCH_LIMIT = 500;
const backupDir = new URL('../backups/', import.meta.url);

const { values: options } = parseArgs({
  options: {
    'dry-run': { type: 'boolean' },
    apply: { type: 'boolean' },
    'include-known': { type: 'boolean' },
  },
});
if (options.apply && options['dry-run']) throw new Error('Podaj --dry-run albo --apply, nie oba.');

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function readCollection(name) {
  const snapshot = await getDocsFromServer(collection(db, name));
  return snapshot.docs.map(d => ({ id: d.id, data: d.data() }));
}

async function readBackups() {
  const files = (await readdir(backupDir).catch(() => [])).filter(f => /^backup-.*\.json$/.test(f)).sort();
  return Promise.all(files.map(async file => ({
    file, ...JSON.parse(await readFile(new URL(file, backupDir), 'utf8')),
  })));
}

async function ask(question, { hidden = false } = {}) {
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!muted) process.stdout.write(chunk, encoding);
      done();
    },
  });
  const terminal = createInterface({ input: process.stdin, output, terminal: true });
  const answer = terminal.question(question);
  muted = hidden;
  try {
    return (await answer).trim();
  } finally {
    terminal.close();
    if (hidden) process.stdout.write('\n');
  }
}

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

  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const problems = deletionProblems({ series, toDelete, backup: backups.find(b => b.file === `backup-${today}.json`) });
  if (!process.stdin.isTTY) problems.push('--apply działa tylko w interaktywnym terminalu.');
  if (problems.length) throw new Error(problems.join('\n'));

  if (await ask(`Wpisz ${toDelete.length}, żeby potwierdzić usunięcie: `) !== String(toDelete.length)) {
    console.log('Przerwano, nic nie usunięto.');
    return;
  }
  const auth = getAuth(app);
  await signInWithEmailAndPassword(auth, await ask('E-mail: '), await ask('Hasło (nie będzie widoczne): ', { hidden: true }));
  try {
    await deleteVolumes(toDelete);
  } finally {
    await signOut(auth);
  }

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
