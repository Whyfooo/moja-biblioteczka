// Rules of the picture queue. No DOM, storage or network access, so Node can test it. Storage: js/imagequeue.js.
//
// An entry: { id, kind, volumeId, label, blob, ratio, previousUrl, state, addedAt, url, sentAt, currentUrl }.
// `id` belongs to one photo, so a newer photo of the same volume is never mistaken for the older one that is just being sent.
// `previousUrl` is the picture the owner saw as "było" ('' = none). States:
//   'queued'   only on this device
//   'sent'     committed and stored in the database, GitHub Pages is still publishing; `blob` is dropped
//   'conflict' the volume got another picture in the meantime (`currentUrl`), the owner decides
// A published entry is removed.

export const BATCH_FILES = 12;
/** The Worker accepts 2 MiB together with the multipart headers. */
export const BATCH_BYTES = 1_900_000;
export const IDLE_MS = 60_000;
export const LATE_MS = 15 * 60_000;

const sameImage = (a, b) => a.kind === b.kind && a.volumeId === b.volumeId;

/** Adds a photo. An older one of the same volume that was not sent yet is replaced; it keeps what the owner saw as "było". */
export function addEntry(entries, entry) {
  const older = entries.find(e => sameImage(e, entry));
  const previousUrl = older?.state === 'queued' ? older.previousUrl : entry.previousUrl;
  return [...entries.filter(e => e !== older), { ...entry, previousUrl, state: 'queued', url: null, sentAt: null, currentUrl: null }];
}

/** The oldest waiting photos that fit into one request. */
export function nextBatch(entries) {
  const batch = [];
  let bytes = 0;
  for (const entry of entries.filter(e => e.state === 'queued').sort((a, b) => a.addedAt - b.addedAt)) {
    if (batch.length === BATCH_FILES || (batch.length && bytes + entry.blob.size > BATCH_BYTES)) break;
    batch.push(entry);
    bytes += entry.blob.size;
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

/** Counts for the screen. `late`: Pages should have published it long ago. */
export function summary(entries, now) {
  const count = state => entries.filter(e => e.state === state).length;
  return {
    queued: count('queued'), sent: count('sent'), conflict: count('conflict'),
    late: entries.some(e => e.state === 'sent' && now - e.sentAt > LATE_MS),
  };
}
