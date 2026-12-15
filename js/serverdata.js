// Reads that decide about a write. They always go to the server: unlike getDocs, getDocsFromServer throws when offline
// instead of returning an empty result. Separate from firebase.js, because a new export there could meet a cached old copy.
import {
  collection, getDocsFromServer, query, where,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { db } from './firebase.js';
import { docsToArray } from './common.js';

/** Current volumes of one series. */
export async function fetchSeriesVolumes(seriesId) {
  return docsToArray(await getDocsFromServer(query(collection(db, 'volumes'), where('seriesId', '==', seriesId))));
}
