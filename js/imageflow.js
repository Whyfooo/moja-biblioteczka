// Pictures in scan.html: from a photo of a spine to the queue, and the panel of the queue. Screens: js/imageview.js, sending: js/imagesender.js.
import { askToPersist, createQueue, createTrialQueue, isPersistent } from './imagequeue.js';
import { previewImages, previewRemoval, fetchVolume, removeImage, storeImages } from './imagesave.js';
import { createSender } from './imagesender.js';
import { ACTIONS_URL, safeSpineUrl, spareUrl } from './imageurl.js';
import {
  compareScreen, conflictsScreen, cornersScreen, failScreen, queuePanel, queuedScreen, spinePhotoScreen, waitScreen,
} from './imageview.js';
import { removeErrorMessage, storedImage, summary } from './queueflow.js';
import { ScanError } from './scanflow.js';
import { h } from './scanview.js';
import { planSpine, startCorners, turnCorners } from './spine.js';
import { openPhoto, straighten, toWebp, turnPhoto } from './warp.js';

const KIND = 'spine';
/** Limit of the Worker. */
const MAX_BYTES = 150 * 1024;
/** The Worker accepts only IDs made by Firestore, and this one may come from the address of the page. */
const VOLUME_ID = /^[A-Za-z0-9]{20}$/;
const CHECK_TIMEOUT_MS = 10_000;

const isPublished = url => fetch(url, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) }).then(r => r.ok, () => false);

/**
 * `show(element)` shows a screen and returns its signal. `withTimeout(promise)` limits a save. `counter` is the short text in the header, for
 * screens without the panel.
 */
export function createImageFlow({ api, show, withTimeout, isTrial, counter }) {
  let view = { entries: [], status: null, planned: null, canSend: false };
  let persistent = null;
  let host = null, reopen = null; // the place of the panel on the current screen, and how to come back to that screen
  let list = null;                // the open list of conflicts

  const never = new AbortController().signal;
  const sender = createSender({
    queue: isTrial ? createTrialQueue() : createQueue(), trial: isTrial,
    upload: batch => api.images(batch, { dry: isTrial }, never),
    store: (batch, urls) => withTimeout((isTrial ? previewImages : storeImages)(batch, urls)),
    isPublished,
    // Two open tabs: the second one waits and then finds the queue already sent.
    lock: work => (navigator.locks && !isTrial ? navigator.locks.request('biblioteczka-obrazy', work) : work()),
    onChange: next => { view = next; render(); },
  });

  // ---- PICTURES ----
  const blobUrls = new Map(); // entry ID -> address of a photo that is only on this device. A few KB each, so kept until the page closes.
  function blobUrl(entry) {
    if (!blobUrls.has(entry.id)) blobUrls.set(entry.id, URL.createObjectURL(entry.blob));
    return blobUrls.get(entry.id);
  }

  /** What this device can show for an address from the database: right after sending GitHub Pages does not have the file yet. */
  function shownUrl(url) {
    const sent = view.entries.find(e => e.state === 'sent' && e.url === url);
    return (sent && spareUrl(sent, Date.now())) ?? safeSpineUrl(url);
  }

  // ---- QUEUE ----
  const decide = (id, keep) => sender.decide(id, keep).catch(storageFailed);
  const drop = id => (view.entries.find(e => e.id === id)?.state === 'conflict' ? decide(id, false) : sender.drop(id).catch(storageFailed));
  const storageFailed = error => { console.error(error); sender.refresh(); };
  const conflicts = () => view.entries.filter(e => e.state === 'conflict')
    .map(e => ({ id: e.id, label: e.label, before: shownUrl(e.currentUrl), after: blobUrl(e) }));

  function render() {
    const counts = summary(view.entries, Date.now());
    if (list?.element.isConnected) drawList();
    if (host) {
      const panel = queuePanel({
        counts, persistent, status: view.status, planned: view.planned, conflicts: conflicts(), actionsUrl: ACTIONS_URL,
        rejected: view.entries.filter(e => e.state === 'rejected').map(({ id, label }) => ({ id, label })),
        onSend: view.canSend ? () => sender.send() : undefined, onKeep: id => decide(id, true), onDrop: drop, onConflicts: openList,
      });
      host.replaceChildren(...(panel ? [panel] : []));
      host.hidden = !panel;
    }
    const waiting = counts.queued + counts.conflict + counts.rejected;
    counter.textContent = `Zdjęcia: ${waiting}`;
    counter.hidden = !waiting || Boolean(host?.isConnected);
    counter.classList.toggle('needs-owner', Boolean(view.status?.isError || counts.conflict || counts.rejected));
  }

  function openList() {
    const back = reopen;
    list = { element: h('div'), back };
    show(list.element); // drawn by screenChanged
  }
  function drawList() {
    const all = conflicts();
    if (!all.length) { const { back } = list; list = null; back(); return; }
    const top = window.scrollY;
    list.element.replaceChildren(conflictsScreen({ conflicts: all, onKeep: id => decide(id, true), onDrop: drop, onBack: list.back }));
    window.scrollTo(0, top);
  }

  /** One entry or all spines of a row, see js/queueflow.js. Throws when the browser cannot keep them. */
  async function enqueue(entries) {
    await sender.add(entries);
    if (!isTrial && !persistent) askToPersist().then(isAgreed => { persistent = isAgreed; render(); }); // the browser may ask, so do not wait
  }

  // ---- SPINE ----
  /**
   * Photo of the spine of a stored volume. `onBack()`: the owner changed their mind, `onQueued(label)`: the photo is in the queue.
   */
  async function takeSpine(request, note = null) {
    const { volumeId, onBack, onQueued } = request;
    if (!VOLUME_ID.test(volumeId)) { show(failScreen({ message: removeErrorMessage('volume-not-found'), onBack })); return; }
    const signal = show(waitScreen({ text: 'Sprawdzam, jakie zdjęcie ma tom…', onBack }));
    let stored;
    try {
      [stored] = await Promise.all([withTimeout(fetchVolume(volumeId)), sender.refresh()]);
    } catch (error) {
      if (signal.aborted) return;
      const known = ['volume-not-found', 'old-format'].includes(error.code);
      if (!known) console.error(error);
      show(failScreen({
        message: known ? removeErrorMessage(error.code) : new ScanError('offline').message, onBack, onRetry: known ? undefined : () => takeSpine(request),
      }));
      return;
    }
    if (signal.aborted) return;
    const { volume, series } = stored;
    const inDatabase = storedImage(volume, KIND), label = `${series.name} ${volume.volNumber}`;
    const waiting = sender.find(volumeId, KIND);
    const isQueued = waiting?.state === 'queued';
    const current = isQueued ? blobUrl(waiting) : shownUrl(inDatabase);

    const photoScreen = (why = note) => {
      const screen = spinePhotoScreen({
        series, volume, current, onFile: open, onBack,
        note: why ?? (isQueued ? { text: 'To zdjęcie czeka w kolejce na wysłanie.' } : null),
        removeText: isQueued ? `Usunąć z kolejki niewysłane zdjęcie? ${inDatabase ? 'Wróci poprzednie, które jest w bazie.' : 'Tom zostanie bez zdjęcia.'}`
          : 'Usunąć zdjęcie tego tomu? Zostanie kolorowy grzbiet.',
        onRemove: isQueued || inDatabase ? () => remove(screen) : undefined,
      });
      show(screen.element);
    };

    async function remove(screen) {
      screen.setBusy(true);
      screen.setMessage('Usuwam…');
      try {
        if (isQueued) {
          const isDropped = await sender.drop(waiting.id);
          takeSpine(request, { text: isDropped ? 'Zdjęcie usunięte z kolejki.' : 'To zdjęcie zostało właśnie wysłane, więc jest już w bazie.', isError: !isDropped });
          return;
        }
        const fields = await withTimeout((isTrial ? previewRemoval : removeImage)(volumeId, KIND, inDatabase));
        if (!isTrial) await sender.forget(volumeId, KIND).catch(console.error); // only the counter of photos being published
        takeSpine(request, { text: isTrial ? `Tryb próbny: z tomu zniknęłyby pola ${fields.join(', ')}. Nic nie zmieniono.` : 'Zdjęcie usunięte.' });
      } catch (error) {
        console.error(error);
        screen.setBusy(false);
        screen.setMessage(removeErrorMessage(error.code), true);
      }
    }

    async function open(file) {
      const opening = show(waitScreen({ text: 'Otwieram zdjęcie…', onBack: photoScreen }));
      try {
        const photo = await openPhoto(file);
        if (!opening.aborted) placeCorners(photo, startCorners(photo.width, photo.height, { spineMm: volume.spineMm, heightMm: volume.heightMm ?? series.heightMm }));
      } catch (error) {
        if (!opening.aborted) photoScreen({ text: error instanceof ScanError ? error.message : new ScanError('photo').message, isError: true });
      }
    }

    function placeCorners(photo, corners) {
      const screen = cornersScreen({
        series, volume, photo, corners, onBack: () => photoScreen(null),
        check: placed => planSpine(placed, photo.width, photo.height).error ?? null,
        onTurn: placed => placeCorners(turnPhoto(photo), turnCorners(placed, photo.height)),
        onNext: async placed => {
          const plan = planSpine(placed, photo.width, photo.height);
          if (plan.error) return;
          try {
            const blob = await toWebp(straighten(photo, placed, plan.width, plan.height), MAX_BYTES);
            if (!shown.aborted) compare(blob, plan, () => placeCorners(photo, placed));
          } catch (error) {
            console.error(error);
            if (!shown.aborted) screen.setMessage(error instanceof ScanError ? error.message : 'Nie udało się wyciąć grzbietu. Zrób nowe zdjęcie.');
          }
        },
      });
      const shown = show(screen.element);
    }

    function compare(blob, plan, onFix) {
      const after = URL.createObjectURL(blob);
      const screen = compareScreen({
        series, volume, before: current, after, ratio: plan.ratio, bytes: blob.size, onFix, onQueue: queueIt,
        planned: isTrial ? { tom: label, id: volumeId, spineUrl: '(nada serwer)', spineRatio: plan.ratio, spineRatioFrom: 'single', obraz: `${plan.width} × ${plan.height} px` } : null,
      });
      const shown = show(screen.element);
      shown.addEventListener('abort', () => URL.revokeObjectURL(after), { once: true });

      async function queueIt() {
        screen.setBusy(true);
        try {
          await enqueue({ id: crypto.randomUUID(), kind: KIND, volumeId, label, blob, ratio: plan.ratio, previousUrl: inDatabase, addedAt: Date.now() });
        } catch (error) {
          console.error(error);
          screen.setBusy(false);
          screen.setMessage('Nie udało się zapisać zdjęcia w pamięci przeglądarki. Zwolnij miejsce i spróbuj ponownie.', true);
          return;
        }
        if (!shown.aborted) onQueued({ series, volume, label });
      }
    }

    photoScreen();
  }

  /** Place for the panel on a screen. `back()` shows that screen again after the list of conflicts. */
  function panel(back) {
    host = h('div', { class: 'queue-host' });
    reopen = back;
    render();
    return host;
  }

  return {
    takeSpine,
    panel,
    enqueue,
    /** IDs of volumes whose photo is on this device, but not in the database yet. */
    async waitingVolumes() {
      await sender.refresh();
      return new Set(view.entries.filter(e => e.kind === KIND && (e.state === 'queued' || e.state === 'conflict')).map(e => e.volumeId));
    },
    /** The last screen when the owner came from another page. `back`: { href, text }. */
    showQueued({ series, volume }, back) {
      const again = () => show(queuedScreen({ series, volume, back, queue: panel(again) }));
      again();
    },
    /** Called after every change of the screen: the counter hides where the panel is. */
    screenChanged: render,
    async open() {
      if (!isTrial) isPersistent().then(is => { persistent = is; render(); });
      await sender.open();
    },
    close: () => sender.close(),
    refresh: () => sender.refresh(),
    online: () => sender.online(),
  };
}
