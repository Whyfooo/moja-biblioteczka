// Firestore side of the photo of a row: all volumes at once, to show which series still need photos. Nothing is written here.
import { collection, getDocsFromServer } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { db } from './firebase.js';
import { docsToArray } from './common.js';
import { splitByVersion } from './docversion.js';
import { ScanError } from './scanflow.js';

/** Volumes in the current format. Only for the list of series: before a photo the volumes of the chosen series are read again. */
export async function fetchAllVolumes() {
  try {
    return splitByVersion(docsToArray(await getDocsFromServer(collection(db, 'volumes')))).current;
  } catch {
    throw new ScanError('offline');
  }
}
