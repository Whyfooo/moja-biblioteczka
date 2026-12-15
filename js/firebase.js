// Firebase app and Firestore for the pages. The SDK version is pinned here and in auth.js: keep them equal.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { firebaseConfig } from './config.js';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

export {
  collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, orderBy, writeBatch,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
