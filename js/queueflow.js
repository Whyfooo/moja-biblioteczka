// Rules of the picture queue. No DOM, storage or network access, so Node can test it. Storage: js/imagequeue.js, sending: js/imagesender.js.
import { ownImageUrl } from './imageurl.js';

//
// An entry: { id, kind, volumeId, label, blob, ratio, previousUrl, state, addedAt, url, sentAt, currentUrl, rowId }.
// `ratio` is null when the photo measured nothing. `rowId` is the same for volumes cut from one photo of a row; they always go together.
// `id` belongs to one photo, so a newer photo of the same volume is never mistaken for the older one that is just being sent.
// `previousUrl` is the picture the owner saw as "było" ('' = none). States:
//   'queued'   only on this device
//   'sent'     committed and stored in the database, GitHub Pages is still publishing; `blob` is dropped
//   'conflict' the volume got another picture in the meantime (`currentUrl`), the owner decides
//   'rejected' the Worker will never accept this file; kept so that the owner learns about it and the rest can go
// A published entry is removed.

export const BATCH_FILES = 12;
/** The Worker accepts 2 MiB together with the multipart headers. */
export const BATCH_BYTES = 1_900_000;
export const IDLE_MS = 60_000;
export const LATE_MS = 15 * 60_000;

const sameImage = (a, b) => a.kind === b.kind && a.volumeId === b.volumeId;

/**
 * Adds a photo. An older one of the same volume that was not sent yet is replaced; it keeps what the owner saw as "było".
 * When the older one was sent while the new one was being prepared, the new one replaces it.
 */
export function addEntry(entries, entry) {
  const older = entries.find(e => sameImage(e, entry));
  const previousUrl = older?.state === 'queued' ? older.previousUrl
    : older?.state === 'sent' && entry.previousUrl === older.previousUrl ? older.url : entry.previousUrl;
  return [...entries.filter(e => e !== older), { ...entry, previousUrl, state: 'queued', url: null, sentAt: null, currentUrl: null }];
}

/** The oldest waiting photos that fit into one request. A row is never split: one that does not fit any more waits for the next request. */
export function nextBatch(entries) {
  const batch = [];
  let bytes = 0;
  const waiting = entries.filter(e => e.state === 'queued').sort((a, b) => a.addedAt - b.addedAt);
  for (const entry of waiting) {
    if (batch.includes(entry)) continue;
    const together = entry.rowId ? waiting.filter(e => e.rowId === entry.rowId) : [entry];
    const size = together.reduce((total, e) => total + e.blob.size, 0);
    if (batch.length && (batch.length + together.length > BATCH_FILES || bytes + size > BATCH_BYTES)) break;
    batch.push(...together);
    bytes += size;
  }
  return batch;
}

/** Milliseconds until the next batch should go: 0 = now, null = nothing waits. `notBefore`: GitHub asked to wait until then. */
export function timeToSend(entries, now, { notBefore = 0, forced = false } = {}) {
  const waiting = entries.filter(e => e.state === 'queued');
  if (!waiting.length) return null;
  const idle = forced || waiting.length >= BATCH_FILES ? 0 : Math.max(...waiting.map(e => e.addedAt)) + IDLE_MS - now;
  return Math.max(0, idle, notBefore - now);
}

/**
 * After a batch is stored. `results` is a Map: entry ID -> { url } or { conflict: the picture that is in the database now }, or { gone: true }
 * when the volume was deleted. A photo replaced while it was being sent is not in `entries` any more; the new one then expects `url`.
 */
export function applySent(entries, batch, results, now) {
  return entries.flatMap(entry => {
    const result = results.get(entry.id);
    if (result?.gone) return [];
    if (result?.url) return [{ ...entry, state: 'sent', url: result.url, sentAt: now, blob: null }];
    if (result) return [{ ...entry, state: 'conflict', currentUrl: result.conflict }];
    const older = batch.find(e => e.id !== entry.id && sameImage(e, entry));
    const stored = older && results.get(older.id)?.url;
    return [stored && entry.state === 'queued' ? { ...entry, previousUrl: stored } : entry];
  });
}

/** The owner's decision about a conflict: keep the new photo (it goes again, now over `currentUrl`) or drop it. */
export const resolveConflict = (entries, id, keep, now) => entries.flatMap(entry => {
  if (entry.id !== id || entry.state !== 'conflict') return [entry];
  return keep ? [{ ...entry, state: 'queued', previousUrl: entry.currentUrl, currentUrl: null, addedAt: now }] : [];
});

/** The Worker refused this one file, see the state 'rejected'. */
export const rejectEntry = (entries, id) => entries.map(e => (e.id === id ? { ...e, state: 'rejected' } : e));

/** Counts for the screen. `late`: Pages should have published it long ago. */
export function summary(entries, now) {
  const count = state => entries.filter(e => e.state === state).length;
  return {
    queued: count('queued'), sent: count('sent'), conflict: count('conflict'), rejected: count('rejected'),
    late: entries.some(e => e.state === 'sent' && now - e.sentAt > LATE_MS),
  };
}

// ---- ANSWER OF THE WORKER ----
/** Name of the file in the request and in the answer. */
export const fileName = ({ kind, volumeId }) => `${kind}.${volumeId}`;

/** Answer of POST /images -> Map: entry ID -> address. null when a photo of the batch has no proper address, then nothing is stored. */
export function readStored(raw, batch) {
  const files = Array.isArray(raw?.files) ? raw.files : [];
  const urls = new Map(batch.map(e => [e.id, ownImageUrl(files.find(f => f?.name === fileName(e))?.url, e.kind, e.volumeId)]));
  return [...urls.values()].includes(null) ? null : urls;
}

// ---- WHAT IS WRITTEN TO THE VOLUME ----
const FIELDS = { spine: { url: 'spineUrl', ratio: 'spineRatio', from: 'spineRatioFrom' }, cover: { url: 'coverUrl' } };

/** Address of the stored picture, '' = none. */
export const storedImage = (volume, kind) => (typeof volume[FIELDS[kind].url] === 'string' ? volume[FIELDS[kind].url] : '');

/**
 * Decides about one photo of a batch. `volume` is the fresh document, null = deleted. Returns { update, result }: `result` for applySent,
 * `update` only when something has to be written; null in it means that the field has to go, because the proportions belonged to the previous
 * picture. A picture other than the one the owner saw is never replaced.
 */
export function planImage(volume, entry, url) {
  if (!volume) return { update: null, result: { gone: true } };
  const current = storedImage(volume, entry.kind), fields = FIELDS[entry.kind];
  if (current === url) return { update: null, result: { url } }; // an earlier attempt got through without an answer
  if (current !== entry.previousUrl) return { update: null, result: { conflict: current } };
  const hasRatio = fields.ratio && (entry.ratio || fields.ratio in volume);
  const from = entry.ratio ? (entry.rowId ? 'row' : 'single') : null; // how it was measured: the two kinds of photos have different errors
  return { update: { [fields.url]: url, ...(hasRatio && { [fields.ratio]: entry.ratio || null, [fields.from]: from }) }, result: { url } };
}

/** Names of the fields to delete together with the picture. Throws the code 'changed' when it is not the one the owner saw. */
export function fieldsToRemove(volume, kind, shownUrl) {
  if (storedImage(volume, kind) !== shownUrl) throw Object.assign(new Error('another picture'), { code: 'changed' });
  return Object.values(FIELDS[kind]);
}

// ---- MESSAGES ----
const TOKEN_GUIDE = { href: 'https://github.com/Whyfooo/moja-biblioteczka/blob/main/HANDOFF.md#wymiana-tokena-githuba', text: 'Instrukcja: HANDOFF.md, „Wymiana tokena GitHuba”' };
const WAITING = 'Zdjęcia czekają w kolejce.';
const REFUSED_HERE = {
  401: 'Sesja wygasła. Zaloguj się ponownie.',
  403: 'To konto nie ma dostępu do wysyłania zdjęć.',
  404: 'Worker nie ma jeszcze zapisu obrazów. Potrzebny jest jego deploy.',
  'permission-denied': 'To konto nie może zapisywać w bazie.',
  unauthenticated: 'Sesja wygasła. Zaloguj się ponownie.',
  'old-format': 'Któryś z tych tomów jest w bazie w nieobsługiwanym formacie, więc niczego nie zapisuję. Ich listę pokazuje panel.',
};

/**
 * What to do after a batch has failed. `error`: ScanError of the Worker (`details` = its answer) or an error of Firestore.
 * Returns { status: { text, isError, link }, pause, notBefore }. `pause`: 'hard' = only the owner starts again, 'soft' = also a new photo or the
 * network coming back, null = it goes by itself at `notBefore`.
 */
export function sendFailure({ code, details }, now) {
  const failed = (text, pause, link) => ({ status: { text, isError: true, ...(link && { link }) }, pause, notBefore: 0 });
  if (code === 429) {
    const notBefore = now + 1000 * (details?.retryAfter > 0 ? Math.min(3600, details.retryAfter) : 60);
    const time = new Date(notBefore).toLocaleTimeString('pl', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return { status: { text: `GitHub prosi o przerwę. ${WAITING} Wyślę je po ${time}.`, isError: false }, pause: null, notBefore };
  }
  if (code === 502 && details?.error === 'storage refused') {
    return failed(`GitHub odrzucił token (wygasł albo nie ma praw). ${WAITING} „Ponów” zadziała dopiero po wymianie tokena.`, 'hard', TOKEN_GUIDE);
  }
  if (code === 500) return failed(`Worker nie ma tokena GitHuba. ${WAITING} „Ponów” zadziała dopiero po jego ustawieniu.`, 'hard', TOKEN_GUIDE);
  if (REFUSED_HERE[code]) return failed(`${REFUSED_HERE[code]} ${WAITING}`, 'hard');
  const reason = { offline: 'Brak połączenia.', unavailable: 'Brak połączenia z bazą.', timeout: 'Serwer nie odpowiedział na czas.', 502: 'GitHub chwilowo nie działa.' }[code];
  return failed(`${reason ?? `Nie udało się wysłać zdjęć (${code ?? 'nieznany błąd'}).`} ${WAITING}`, 'soft');
}

/** Message after removing a picture has failed. */
export const removeErrorMessage = code => ({
  changed: 'W międzyczasie zmieniło się zdjęcie w bazie, więc go nie usuwam. Wróć i otwórz tom jeszcze raz.',
  'volume-not-found': 'Tego tomu nie ma już w bazie.',
  'old-format': 'Ten tom jest w bazie w nieobsługiwanym formacie, więc niczego nie zmieniam.',
  'permission-denied': 'To konto nie może zapisywać. Zaloguj się na konto właściciela.',
}[code] ?? 'Nie udało się usunąć zdjęcia. Sprawdź internet i spróbuj ponownie.');
