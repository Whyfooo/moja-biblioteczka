// Firestore access and owner login shared by the maintenance scripts.
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, collection, getDocsFromServer } from 'firebase/firestore';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { firebaseConfig } from '../../js/config.js';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

/** Reads a whole collection from the server as [{ id, data }], the shape used in backups. */
export async function readCollection(name) {
  const snapshot = await getDocsFromServer(collection(db, name));
  return snapshot.docs.map(d => ({ id: d.id, data: d.data() }));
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
