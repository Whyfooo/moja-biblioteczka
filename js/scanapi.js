// Requests of the scanner: the Worker (/scan, /lookup, /series, /images) and Open Library. No DOM or Firebase imports, so Node can test it.
// Every failure is a ScanError with a message for the owner, except a cancelled request: that one throws the abort reason.
import { WORKER_URL } from './config.js';
import { openLibraryUrl, parseOpenLibrary } from './openlibrary.js';
import { fileName, readStored } from './queueflow.js';
import { ScanError, readLookup, readPortion, readScan } from './scanflow.js';
import { listVolumes } from './serieslist.js';

// Longer than the limits in the Worker (30 s for Mistral, 10 s for the library), plus the upload on a slow network.
// A batch of pictures is a chain of requests to GitHub.
const TIMEOUT_MS = { scan: 60_000, images: 120_000, lookup: 20_000, series: 20_000, openlibrary: 15_000 };
/** 400 records. Longer than any real series, so it only stops an endless loop. */
const MAX_PORTIONS = 10;

/** `getToken(forceRefresh)` returns the Firebase ID token of the signed-in owner. */
export function createScanApi({ getToken, fetchImpl = (...args) => fetch(...args), timeouts = TIMEOUT_MS }) {
  /** Sends one request and passes the response to `read`. The time limit covers reading the body too. */
  async function send(service, url, options, signal, read) {
    const timeout = AbortSignal.timeout(timeouts[service]);
    try {
      return await read(await fetchImpl(url, { ...options, signal: AbortSignal.any([signal, timeout]) }));
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof ScanError) throw error;
      if (timeout.aborted) throw new ScanError('timeout', service);
      throw new ScanError(error instanceof SyntaxError ? 'answer' : 'offline', service);
    }
  }

  async function token(forceRefresh, service) {
    try {
      return await getToken(forceRefresh);
    } catch (error) {
      throw new ScanError(error?.code === 'auth/network-request-failed' ? 'offline' : 401, service);
    }
  }

  /** `type` is null for a form: the browser adds it with the boundary. */
  async function askWorker(service, type, body, parse, signal, search = '') {
    for (const isRetry of [false, true]) {
      const authorization = `Bearer ${await token(isRetry, service)}`;
      signal.throwIfAborted();
      const options = { method: 'POST', headers: { Authorization: authorization, ...(type && { 'Content-Type': type }) }, body };
      const answer = await send(service, `${WORKER_URL}/${service}${search}`, options, signal, async response => {
        if (response.status === 401 && !isRetry) return undefined; // once more with a fresh token
        if (!response.ok) throw Object.assign(new ScanError(response.status, service), { details: await response.json().catch(() => null) });
        const value = parse(await response.json());
        if (value === null) throw new ScanError('answer', service);
        return value;
      });
      if (answer !== undefined) return answer;
    }
  }

  return {
    /** Photo (JPEG blob) -> the checked answer, see readScan. */
    scan: (photo, signal) => askWorker('scan', photo.type, photo, readScan, signal),

    /** 1-5 valid ISBNs -> the checked answer, see readLookup. */
    lookup: (isbns, barcodeIsbn, signal) =>
      askWorker('lookup', 'application/json', JSON.stringify({ isbns, barcodeIsbn }), readLookup, signal),

    /** ISBN of a whole series -> { volumes, truncated }, see listVolumes. Asked in portions, see worker/README.md. */
    async series(isbn, signal) {
      const records = [];
      let since;
      for (let i = 0; i < MAX_PORTIONS; i++) {
        const portion = await askWorker('series', 'application/json', JSON.stringify({ isbn, since }), readPortion, signal);
        records.push(...portion.records);
        if (!portion.next) return { volumes: listVolumes(isbn, records), truncated: false };
        since = portion.next;
      }
      return { volumes: listVolumes(isbn, records), truncated: true };
    },

    /** Photos from the queue (js/queueflow.js) -> Map: entry ID -> address in the image repository. `dry`: checked, but not stored. */
    images(batch, { dry }, signal) {
      const form = new FormData();
      for (const entry of batch) form.append(fileName(entry), entry.blob, 'obraz.webp');
      return askWorker('images', null, form, raw => readStored(raw, batch), signal, dry ? '?dry=1' : '');
    },

    /** Books that Open Library knows, possibly none. The token is never sent there. */
    openLibrary: (isbns, signal) => send('openlibrary', openLibraryUrl(isbns), {}, signal, async response => {
      if (!response.ok) throw new ScanError(502, 'openlibrary');
      const raw = await response.json();
      try { return parseOpenLibrary(raw, isbns); } catch { throw new ScanError('answer', 'openlibrary'); }
    }),
  };
}
