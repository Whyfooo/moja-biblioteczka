// Firestore side of the scanner. Separate from serverdata.js, because a new export there could meet a cached old copy.
import {
  collection, doc, getDocFromServer, getDocsFromServer, runTransaction,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { db } from './firebase.js';
import { docsToArray } from './common.js';
import { planSave } from './scandoc.js';
import { ScanError } from './scanflow.js';
import { seriesToV2 } from './schema.js';

/** All series, sorted by name. Always from the server: without a network it fails instead of returning an empty list. */
export async function fetchSeries() {
  try {
    return docsToArray(await getDocsFromServer(collection(db, 'series'))).map(seriesToV2)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'pl'));
  } catch {
    throw new ScanError('offline');
  }
}

/** ID for a document that does not exist yet. Made before the first attempt, so repeating a save cannot add a second copy. */
export const newId = name => doc(collection(db, name)).id;

async function readPlan(request, read) {
  if (request.isNewSeries) return planSave(request, null);
  const snapshot = await read(doc(db, 'series', request.seriesId));
  if (!snapshot.exists()) throw Object.assign(new Error('series deleted'), { code: 'not-found' });
  return planSave(request, seriesToV2(snapshot.data()));
}

/**
 * Saves the volume together with its new series or the missing data of an existing one: everything or nothing.
 * The series is read inside, so a fresh measurement is never overwritten. Without a network it fails, nothing is queued.
 * `request` is described at planSave. Returns what was saved.
 */
export const saveScan = request => runTransaction(db, async transaction => {
  const plan = await readPlan(request, ref => transaction.get(ref));
  const seriesRef = doc(db, 'series', request.seriesId);
  if (plan.newSeries) transaction.set(seriesRef, plan.newSeries);
  if (plan.seriesUpdate) transaction.update(seriesRef, plan.seriesUpdate);
  transaction.set(doc(db, 'volumes', request.volumeId), plan.volume);
  return plan;
});

/** Trial mode: the same plan, only read. */
export const previewScan = request => readPlan(request, getDocFromServer);
