// Firestore side of pictures. The rules are in js/queueflow.js. Every write reads the volume inside its transaction; without a network it fails.
import { deleteField, doc, getDocFromServer, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { db } from './firebase.js';
import { requireCurrent } from './docversion.js';
import { fieldsToRemove, planImage } from './queueflow.js';

/** A document in the current format, or null when it does not exist. */
async function readCurrent(read, name, id) {
  const snapshot = await read(doc(db, name, id));
  return snapshot.exists() ? requireCurrent([{ id, ...snapshot.data() }])[0] : null;
}

const missing = () => Object.assign(new Error('volume deleted'), { code: 'volume-not-found' });

/** The volume with its series, always from the server. */
export async function fetchVolume(volumeId) {
  const volume = await readCurrent(getDocFromServer, 'volumes', volumeId);
  const series = volume && await readCurrent(getDocFromServer, 'series', volume.seriesId);
  if (!series) throw missing();
  return { volume, series };
}

const planBatch = (batch, urls, read) => Promise.all(batch.map(async entry =>
  ({ entry, ...planImage(await readCurrent(read, 'volumes', entry.volumeId), entry, urls.get(entry.id)) })));
const resultsOf = plans => new Map(plans.map(({ entry, result }) => [entry.id, result]));

/** A field with null is removed: "no proportions" is stored as no field. */
const toFirestore = update => Object.fromEntries(Object.entries(update).map(([name, value]) => [name, value ?? deleteField()]));

/** Writes the addresses of a stored batch in one transaction. `urls`: entry ID -> address. Returns { results } for applySent. */
export const storeImages = (batch, urls) => runTransaction(db, async transaction => {
  const plans = await planBatch(batch, urls, ref => transaction.get(ref));
  for (const { entry, update } of plans) if (update) transaction.update(doc(db, 'volumes', entry.volumeId), toFirestore(update));
  return { results: resultsOf(plans) };
});

/** Trial mode: the same decisions, only read. `planned` is what would have been written. */
export async function previewImages(batch, urls) {
  const plans = await planBatch(batch, urls, getDocFromServer);
  return { results: resultsOf(plans), planned: plans.filter(p => p.update).map(({ entry, update }) => ({ tom: entry.label, id: entry.volumeId, ...update })) };
}

async function planRemoval(volumeId, kind, shownUrl, read) {
  const volume = await readCurrent(read, 'volumes', volumeId);
  if (!volume) throw missing();
  return fieldsToRemove(volume, kind, shownUrl);
}

/** Deletes the picture from the volume; the file stays in the image repository. Returns the names of the deleted fields. */
export const removeImage = (volumeId, kind, shownUrl) => runTransaction(db, async transaction => {
  const fields = await planRemoval(volumeId, kind, shownUrl, ref => transaction.get(ref));
  transaction.update(doc(db, 'volumes', volumeId), Object.fromEntries(fields.map(name => [name, deleteField()])));
  return fields;
});

/** Trial mode: the same check, only read. */
export const previewRemoval = (volumeId, kind, shownUrl) => planRemoval(volumeId, kind, shownUrl, getDocFromServer);
