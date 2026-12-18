// Firestore side of completing stored volumes. Everything is read again inside the transaction and only fields that are still empty are
// written (js/complete.js). Without a network it fails, nothing is queued.
import {
  collection, doc, getDocFromServer, getDocsFromServer, query, runTransaction, where,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { db } from './firebase.js';
import { docsToArray } from './common.js';
import { completionPatch, rowPatch } from './complete.js';
import { ScanError } from './scanflow.js';
import { isCurrent } from './docversion.js';
import { fetchSeriesVolumes } from './serverdata.js';

/** A volume in another format stops the scan: skipped, it could be added for the second time. */
const fresh = async read => {
  let volumes;
  try { volumes = await read(); } catch { throw new ScanError('offline'); }
  if (!volumes.every(isCurrent)) throw new ScanError('old-format');
  return volumes;
};

/** Volumes with this ISBN in any series. */
export const fetchVolumesByIsbn = isbn =>
  fresh(async () => docsToArray(await getDocsFromServer(query(collection(db, 'volumes'), where('isbn', '==', isbn)))));

/** Volumes of one series. */
export const fetchStoredVolumes = seriesId => fresh(() => fetchSeriesVolumes(seriesId));

async function readExisting(read, name, id) {
  const snapshot = await read(doc(db, name, id));
  if (!snapshot.exists()) throw Object.assign(new Error(`${name} deleted`), { code: name === 'series' ? 'not-found' : 'volume-not-found' });
  return snapshot.data();
}

async function planCompletion({ volumeId, seriesId, ...request }, read) {
  const volume = await readExisting(read, 'volumes', volumeId);
  const series = await readExisting(read, 'series', seriesId);
  return completionPatch({ ...request, volume, series });
}

/** `request`: { volumeId, seriesId, draft, values, seriesIsbns }, see completionPatch. Returns what was written. */
export const saveCompletion = request => runTransaction(db, async transaction => {
  const plan = await planCompletion(request, ref => transaction.get(ref));
  if (plan.volumeUpdate) transaction.update(doc(db, 'volumes', request.volumeId), plan.volumeUpdate);
  if (plan.seriesUpdate) transaction.update(doc(db, 'series', request.seriesId), plan.seriesUpdate);
  return plan;
});

/** Trial mode: the same plan, only read. */
export const previewCompletion = request => planCompletion(request, getDocFromServer);

async function planRows(rows, read) {
  const plans = await Promise.all(rows.map(async row => ({ id: row.id, volNumber: row.volNumber, update: rowPatch(await readExisting(read, 'volumes', row.id), row) })));
  return plans.filter(plan => plan.update);
}

/** Completes many volumes at once (`rows` from seriesCompletion): everything or nothing. Returns [{ id, volNumber, update }] of what was written. */
export const saveRows = rows => runTransaction(db, async transaction => {
  const plans = await planRows(rows, ref => transaction.get(ref));
  for (const { id, update } of plans) transaction.update(doc(db, 'volumes', id), update);
  return plans;
});

/** Trial mode: the same plan, only read. */
export const previewRows = rows => planRows(rows, getDocFromServer);
