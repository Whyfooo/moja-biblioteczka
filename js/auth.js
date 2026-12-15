// Firebase Auth, separate from firebase.js so that stats.html does not load it.
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { app } from './firebase.js';

export const auth = getAuth(app);

export {
  signInWithEmailAndPassword, signOut, onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
