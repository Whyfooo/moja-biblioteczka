// Sends the picture queue: when a batch goes, what happens after an error, when a picture is published. Network and storage are given from
// outside, so Node can test it. The rules themselves are in js/queueflow.js.
import { applySent, fileName, nextBatch, rejectEntry, resolveConflict, sendFailure, timeToSend, addEntry } from './queueflow.js';

const CHECK_MS = 20_000;

/**
 * `queue`: js/imagequeue.js. `upload(batch)` -> Map: entry ID -> address. `store(batch, urls)` -> { results, planned }, see js/imagesave.js.
 * `isPublished(url)` -> boolean. `lock(work)` keeps a second tab from sending at the same time.
 * `trial`: nothing was really stored, so accepted photos just leave the queue.
 * `onChange({ entries, status, planned, canSend })` after every change.
 */
export function createSender({
  queue, upload, store, isPublished, onChange, trial = false, lock = work => work(),
  now = Date.now, setTimer = (work, ms) => setTimeout(work, ms), clearTimer = id => clearTimeout(id),
}) {
  let entries = [], status = null, planned = null;
  let isOpen = false, isSending = false, isForced = false, pause = null, notBefore = 0;
  let sendTimer = null, checkTimer = null;

  /** Sending and removing from the queue go one after another, so a photo is never removed while it is on its way. */
  let tail = Promise.resolve();
  const inTurn = work => {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  };

  function changed() {
    onChange({ entries, status, planned, canSend: isOpen && !isSending && now() >= notBefore });
    clearTimer(sendTimer);
    const wait = isOpen && !isSending && !pause ? timeToSend(entries, now(), { notBefore, forced: isForced }) : null;
    if (wait !== null) sendTimer = setTimer(run, wait);
    if (isOpen && checkTimer === null && entries.some(e => e.state === 'sent')) checkTimer = setTimer(check, CHECK_MS);
  }

  function fail(error) {
    console.error(error);
    ({ status, pause, notBefore } = sendFailure(error, now()));
  }

  async function sendBatch(batch) {
    isSending = true;
    status = { text: 'Wysyłam…', isError: false };
    planned = null;
    changed();
    try {
      const urls = await upload(batch);
      const answer = await store(batch, urls);
      entries = await queue.update(all => applySent(all, batch, answer.results, now()).filter(e => !trial || e.state !== 'sent'));
      const gone = batch.filter(e => answer.results.get(e.id)?.gone).map(e => e.label);
      status = gone.length ? { text: `Nie ma już w bazie: ${gone.join(', ')}. Zdjęcie usunięte z kolejki.`, isError: false }
        : trial ? { text: `Tryb próbny: serwer sprawdził zdjęcia (${batch.length}), nic nie zapisano.`, isError: false } : null;
      planned = answer.planned ?? null;
      return true;
    } catch (error) {
      const refused = error.code === 400 && batch.find(e => fileName(e) === error.details?.file);
      if (refused) entries = await queue.update(all => rejectEntry(all, refused.id));
      else fail(error);
      return Boolean(refused);
    } finally {
      isSending = false;
    }
  }

  const run = () => inTurn(() => lock(async () => {
    try {
      for (let goesOn = true; goesOn && isOpen;) {
        entries = await queue.read();
        goesOn = timeToSend(entries, now(), { notBefore, forced: isForced }) === 0 && await sendBatch(nextBatch(entries));
      }
    } catch (error) {
      fail(error);
    }
    if (!entries.some(e => e.state === 'queued')) isForced = false;
    changed();
  }));

  /** Every publication holds all pictures, so when the oldest one is not there yet, neither are the others. */
  async function check() {
    try {
      for (const entry of entries.filter(e => e.state === 'sent').sort((a, b) => a.sentAt - b.sentAt)) {
        if (!isOpen || !await isPublished(entry.url)) break;
        entries = await queue.update(all => all.filter(e => e.id !== entry.id || e.state !== 'sent'));
      }
    } catch (error) {
      console.error(error); // asked again in a moment
    }
    checkTimer = null;
    changed();
  }

  async function refresh() {
    try { entries = await queue.read(); } catch (error) { fail(error); }
    changed();
  }

  return {
    /** The owner is signed in: photos left from the last time go at once. */
    async open() {
      isOpen = true;
      pause = null;
      status = null;
      try { entries = await queue.read(); } catch (error) { fail(error); }
      isForced = entries.some(e => e.state === 'queued');
      clearTimer(checkTimer);
      checkTimer = 0; // already running
      check();
    },
    close() {
      isOpen = false;
      clearTimer(sendTimer);
      clearTimer(checkTimer);
      checkTimer = null;
    },
    /** Reads the queue again: another tab may have changed it, and timers of a hidden page are late. */
    refresh,
    /** The network is back. */
    online() {
      if (pause !== 'soft') return;
      pause = null;
      status = null;
      changed();
    },
    /** One entry, or all spines of a row at once: everything or nothing. Throws when the browser cannot keep the photo. */
    async add(added) {
      entries = await queue.update(all => [added].flat().reduce((list, entry) => addEntry(list, entry), all));
      if (pause === 'soft') pause = null;
      changed();
    },
    /** The button "Wyślij" or "Ponów". */
    send() {
      isForced = true;
      pause = null;
      return run();
    },
    async decide(id, keep) {
      entries = await queue.update(all => resolveConflict(all, id, keep, now()));
      changed();
    },
    /** Takes a photo that was not sent out of the queue. false = too late, it has been sent in the meantime. */
    drop: id => inTurn(async () => {
      let isFound = false;
      entries = await queue.update(all => all.filter(e => {
        const isIt = e.id === id && (e.state === 'queued' || e.state === 'rejected');
        isFound ||= isIt;
        return !isIt;
      }));
      changed();
      return isFound;
    }),
    /** The picture was removed from the volume, so there is nothing to wait for. */
    async forget(volumeId, kind) {
      entries = await queue.update(all => all.filter(e => e.volumeId !== volumeId || e.kind !== kind || e.state !== 'sent'));
      changed();
    },
    /** Photo of this volume in the queue, if any. */
    find: (volumeId, kind) => entries.find(e => e.volumeId === volumeId && e.kind === kind),
  };
}
