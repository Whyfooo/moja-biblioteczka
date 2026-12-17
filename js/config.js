// Public Firebase web config. Single source for the pages and scripts/backup.mjs.
// Keep this file free of imports, so both browsers and Node can load it.
export const firebaseConfig = {
  apiKey: 'AIzaSyAae6a_mICUHIFBPecohVCVXWOm0xhZ9H0',
  authDomain: 'moja-biblioteczka-baa77.firebaseapp.com',
  projectId: 'moja-biblioteczka-baa77',
  storageBucket: 'moja-biblioteczka-baa77.firebasestorage.app',
  messagingSenderId: '666967917363',
  appId: '1:666967917363:web:4ff51bf718fa2820b83446',
};

// Cloudflare Worker: reads covers and asks the National Library (worker/README.md). Only the owner's token is accepted.
export const WORKER_URL = 'https://moja-biblioteczka-scan.biblioteczka-worker.workers.dev';
