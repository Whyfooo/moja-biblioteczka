// Firestore side of the scanner. Separate from serverdata.js, because a new export there could meet a cached old copy.
import {
  collection, getDocsFromServer,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { db } from './firebase.js';
import { docsToArray } from './common.js';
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
