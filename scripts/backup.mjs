// Kopia zapasowa kolekcji Firestore `series` i `volumes` do backups/backup-RRRR-MM-DD.json.
//
// Używa web SDK Firebase i publicznego odczytu z reguł, więc nie potrzebuje kluczy serwisowych.
// Uruchomienie: npm install, a potem npm run backup (albo node scripts/backup.mjs).
//
// Zapytania nie mają orderBy, więc trafiają do kopii także dokumenty bez pól `order` / `seriesId`
// (strona ich nie pokazuje, ale w bazie są). Po zapisie skrypt porównuje liczbę dokumentów
// w pliku z liczbą zwróconą przez zapytanie agregujące count() po stronie serwera.
//
// Wartości, których JSON nie przechowuje wprost, są zapisywane jako obiekty z polem `__type`:
// NaN / Infinity, Timestamp, GeoPoint, DocumentReference, Bytes.

import { initializeApp } from 'firebase/app';
import {
  getFirestore, collection, getDocs, getCountFromServer, terminate,
  Timestamp, GeoPoint, DocumentReference, Bytes,
} from 'firebase/firestore';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Ta sama jawna konfiguracja webowa co w index.html / admin.html / stats.html.
const firebaseConfig = {
  apiKey: 'AIzaSyAae6a_mICUHIFBPecohVCVXWOm0xhZ9H0',
  authDomain: 'moja-biblioteczka-baa77.firebaseapp.com',
  projectId: 'moja-biblioteczka-baa77',
  storageBucket: 'moja-biblioteczka-baa77.firebasestorage.app',
  messagingSenderId: '666967917363',
  appId: '1:666967917363:web:4ff51bf718fa2820b83446',
};

const COLLECTIONS = ['series', 'volumes'];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const backupDir = join(root, 'backups');

function encode(value) {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return { __type: 'number', value: String(value) };
  }
  if (value instanceof Timestamp) {
    return { __type: 'timestamp', seconds: value.seconds, nanoseconds: value.nanoseconds, iso: value.toDate().toISOString() };
  }
  if (value instanceof GeoPoint) {
    return { __type: 'geopoint', latitude: value.latitude, longitude: value.longitude };
  }
  if (value instanceof DocumentReference) {
    return { __type: 'reference', path: value.path };
  }
  if (value instanceof Bytes) {
    return { __type: 'bytes', base64: value.toBase64() };
  }
  if (Array.isArray(value)) return value.map(encode);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]));
  }
  return value;
}

function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function main() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  const backup = {
    projectId: firebaseConfig.projectId,
    createdAt: new Date().toISOString(),
    counts: {},
    collections: {},
  };
  const serverCounts = {};

  try {
    for (const name of COLLECTIONS) {
      const ref = collection(db, name);
      const snap = await getDocs(ref);
      backup.collections[name] = snap.docs.map((d) => ({ id: d.id, data: encode(d.data()) }));
      backup.counts[name] = snap.size;
      serverCounts[name] = (await getCountFromServer(ref)).data().count;
    }
  } finally {
    await terminate(db);
  }

  await mkdir(backupDir, { recursive: true });
  const file = join(backupDir, `backup-${localDate()}.json`);
  await writeFile(file, JSON.stringify(backup, null, 2) + '\n', 'utf8');

  // Weryfikacja: czytamy plik z dysku i porównujemy z licznikiem z serwera.
  const saved = JSON.parse(await readFile(file, 'utf8'));
  let ok = true;
  for (const name of COLLECTIONS) {
    const inFile = saved.collections[name].length;
    const ids = new Set(saved.collections[name].map((d) => d.id));
    const match = inFile === serverCounts[name] && ids.size === inFile;
    if (!match) ok = false;
    console.log(`${name}: w pliku ${inFile}, w bazie (count) ${serverCounts[name]} ${match ? 'OK' : 'NIEZGODNE'}`);
  }
  console.log(`Zapisano: ${file}`);

  if (!ok) {
    console.error('Liczba dokumentów w kopii nie zgadza się z bazą.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Błąd kopii zapasowej:', err);
  process.exit(1);
});
