// Numbers and ISBNs of all stored volumes, read once per session. Only a hint for the order of the series list (js/seriesrank.js):
// nothing is decided or saved from it, and a failure leaves the list without it.
import { collection, getDocsFromServer } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { db } from './firebase.js';
import { docsToArray } from './common.js';
import { splitByVersion } from './docversion.js';

const MAX_WAIT_MS = 3000;
const brief = ({ seriesId, volNumber, isbn }) => ({ seriesId, volNumber, isbn });

let reading = null;        // the only read, a promise of true, or of false after an error
let stored = new Map();    // volume ID -> { seriesId, volNumber, isbn }
const saved = new Map();   // the same for what was saved in this session, possibly while the read was running

/** Starts the read in the background unless it has been started. After an error the next call tries again. Never rejects. */
export function loadVolumeIndex() {
  reading ??= getDocsFromServer(collection(db, 'volumes')).then(snapshot => {
    stored = new Map(splitByVersion(docsToArray(snapshot)).current.map(v => [v.id, brief(v)]));
    return true;
  }).catch(error => {
    console.error(error);
    reading = null;
    return false;
  });
  return reading;
}

/** All volumes as [{ seriesId, volNumber, isbn }], or [] when they are not read within 3 s. The read goes on for the next volume. */
export async function volumeIndex() {
  let timer;
  const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(false), MAX_WAIT_MS); });
  const isRead = await Promise.race([loadVolumeIndex(), timeout]);
  clearTimeout(timer);
  if (!isRead) return [];
  const all = new Map(stored);
  for (const [id, fields] of saved) all.set(id, { ...all.get(id), ...fields });
  return [...all.values()];
}

/** Keeps the index up to date after a save, without another read. `fields` are only the changed ones for a volume that was stored before. */
export function noteVolume(id, fields) {
  saved.set(id, { ...saved.get(id), ...fields });
}
