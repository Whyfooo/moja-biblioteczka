// Firestore access and owner login shared by the maintenance scripts.
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  getFirestore, collection, deleteField, doc, getDocsFromServer, writeBatch,
} from 'firebase/firestore';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { firebaseConfig } from '../../js/config.js';
import { BATCH_SIZE, splitIntoBatches } from './diff.mjs';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

/** Reads a whole collection from the server as [{ id, data }], the shape used in backups. */
export async function readCollection(name) {
  const snapshot = await getDocsFromServer(collection(db, name));
  return snapshot.docs.map(d => ({ id: d.id, data: d.data() }));
}

/** Both collections, in the shape of `collections` in a backup. */
export async function readState() {
  return { series: await readCollection('series'), volumes: await readCollection('volumes') };
}

/**
 * Writes changes in the format of diffWithBackup. Each batch is atomic, the whole is not: after an error
 * the earlier batches stay saved, so callers must be able to continue from a partly changed database.
 */
export async function writeChanges(changes) {
  let saved = 0;
  for (const part of splitIntoBatches(changes, BATCH_SIZE)) {
    const batch = writeBatch(db);
    for (const { collection: name, id, action, data, fields } of part) {
      const ref = doc(db, name, id);
      if (action === 'create') batch.set(ref, data);
      else if (action === 'delete') batch.delete(ref);
      else {
        batch.update(ref, Object.fromEntries(Object.entries(fields)
          .map(([field, change]) => [field, 'to' in change ? change.to : deleteField()])));
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      throw new Error(`Zapisano ${saved} z ${changes.length} zmian, potem błąd: ${error.message}`);
    }
    saved += part.length;
    console.log(`Zapisano ${saved} z ${changes.length}.`);
  }
}

/** Asks in the terminal. With hidden: true the answer is not shown. */
export async function ask(question, { hidden = false } = {}) {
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
    return await answer;
  } finally {
    terminal.close();
    if (hidden) process.stdout.write('\n');
  }
}

/**
 * Runs an action signed in as the owner, because the rules allow only the owner to write.
 * E-mail and password are typed in the terminal: never read from arguments, never stored.
 */
export async function asOwner(action) {
  const auth = getAuth(app);
  const email = (await ask('E-mail: ')).trim();
  const password = await ask('Hasło (nie będzie widoczne): ', { hidden: true });
  await signInWithEmailAndPassword(auth, email, password);
  try {
    return await action();
  } finally {
    await signOut(auth);
  }
}
