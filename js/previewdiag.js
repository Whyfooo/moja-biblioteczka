// Diagnostics of reading barcodes from the live preview. Loaded only in the trial mode (scan.html?proba=1) and writes nothing.
// It answers one question: is the detector at fault, or the picture (size, focus, camera)?
import { cropArea, targetReader } from './codearea.js';
import { button, h } from './scanview.js';

/** The whole picture is read only for comparison, so rarely. */
const WHOLE_EVERY = 5;

export const errorText = error => [error?.name, error?.message].filter(Boolean).join(': ') || String(error);

/** Counts readings of one kind. `started` above `done` for long means that the detector does not answer at all. */
export function createCounter(now = () => performance.now()) {
  const counter = {
    started: 0, done: 0, found: 0, errors: 0, time: 0, code: null, error: null,
    /** Runs `detect()` and counts it. Returns its answer or throws its error. */
    async run(detect) {
      const start = now();
      counter.started++;
      try {
        const codes = await detect();
        if (codes.length) { counter.found++; counter.code = codes.map(code => code.rawValue).join(', '); }
        return codes;
      } catch (error) {
        counter.errors++;
        counter.error = errorText(error);
        throw error;
      } finally {
        counter.done++;
        counter.time += now() - start;
      }
    },
  };
  return counter;
}

export function counterText({ started, done, found, errors, time, code, error }) {
  if (!started) return 'jeszcze nie próbowano';
  return [
    `kod ${found} z ${done} prób`, `błędy: ${errors}`, done && `śr. ${Math.round(time / done)} ms`, started > done && 'próba w toku',
    code && `ostatni kod: ${code}`, error && `ostatni błąd: ${error}`,
  ].filter(Boolean).join(' · ');
}

/** What the browser says about the detector. */
export async function detectorText(Detector = globalThis.BarcodeDetector) {
  if (!Detector) return 'brak BarcodeDetector w tej przeglądarce';
  try {
    return `jest, formaty: ${(await Detector.getSupportedFormats()).join(', ') || 'żadne'}`;
  } catch (error) {
    return `jest, ale getSupportedFormats() zgłasza błąd: ${errorText(error)}`;
  }
}

const number = value => (typeof value === 'number' ? String(Math.round(value * 100) / 100) : 'nie podaje');
const range = limits => (limits?.max === undefined ? '' : ` (od ${number(limits.min)} do ${number(limits.max)})`);

/** Settings of the camera and what it can do, as rows [name, text]. Browsers leave out what they do not know. */
export function cameraRows({ width, height, label, settings = {}, capabilities = {}, cameras = [] }) {
  const modes = capabilities.focusMode ?? [];
  return [
    ['Obraz', width ? `${width} × ${height} px, ramka ${cropArea(width, height).target} px${capabilities.width ? `, kamera do ${capabilities.width.max} × ${capabilities.height?.max}` : ''}` : 'jeszcze nie ma obrazu'],
    ['Kamera', label || 'bez nazwy'],
    ['Wszystkie kamery', cameras.join('; ') || 'nie podano'],
    ['Ostrość', `${settings.focusMode ?? 'nie podaje'}, możliwe: ${modes.join(', ') || 'nie podaje'}, odległość: ${number(settings.focusDistance)}${range(capabilities.focusDistance)}`],
    ['Zoom', `${number(settings.zoom)}${range(capabilities.zoom)}`],
  ];
}

/** Result of readPhotoCode. */
export function photoText({ isbn, width, height, tries, time, error }) {
  return [
    width ? `${width} × ${height} px` : 'zdjęcie się nie otworzyło', isbn ? `kod: ${isbn}` : 'kodu nie znaleziono',
    `wycinki: ${tries}`, `${Math.round(time)} ms`, error && `ostatni błąd: ${errorText(error)}`,
  ].filter(Boolean).join(' · ');
}

/**
 * The panel. `element` goes on the screen. `watch(video, detector)` starts a new preview and returns a detector for watchBarcode: the same reading
 * of the area around the target as without the diagnostics, only counted. `showPhoto(report)` shows the answer of readPhotoCode.
 */
export function createDiagnostics() {
  const results = h('dl', { class: 'diag-rows' }), details = h('dl', { class: 'diag-rows' });
  const picture = h('canvas', { class: 'diag-picture', width: 0, height: 0 });
  let isPaused = false; // the owner stops the counting to scroll down and take a screenshot
  let video = null, reader = 'sprawdzam…', cameras = [], photo = 'zrób zdjęcie tyłu okładki', whole = createCounter(), area = createCounter();

  const fill = (list, rows) => list.replaceChildren(...rows.flatMap(([name, text]) => [h('dt', {}, name), h('dd', {}, text)]));
  function render() {
    const track = video?.srcObject?.getVideoTracks()[0];
    const { videoWidth: width, videoHeight: height } = video ?? {};
    fill(details, [
      ['Czytnik', reader],
      ...(track ? cameraRows({ width, height, label: track.label, settings: track.getSettings?.(), capabilities: track.getCapabilities?.(), cameras }) : []),
    ]);
    fill(results, [
      [`Wycinek${area.started && width ? ` ${picture.width} × ${picture.height} px` : ''}`, counterText(area)],
      ['Cała klatka (dla porównania)', counterText(whole)],
      ['Zdjęcie z aparatu', photo],
    ]);
  }
  const setPaused = value => { isPaused = value; pause.textContent = value ? 'Licz od nowa' : 'Zatrzymaj'; };
  const reset = () => { setPaused(false); whole = createCounter(); area = createCounter(); render(); };
  const pause = button('Zatrzymaj', () => { if (isPaused) reset(); else setPaused(true); }, 'btn-link');

  const element = h('section', { class: 'diag', 'aria-label': 'Diagnostyka podglądu' },
    h('div', { class: 'diag-head' }, h('strong', {}, 'Diagnostyka podglądu'), pause), results, picture, details);

  detectorText().then(text => { reader = text; render(); });
  return {
    element,
    watch(newVideo, detector) {
      video = newVideo;
      reset();
      navigator.mediaDevices.enumerateDevices?.().then(all => {
        cameras = all.filter(device => device.kind === 'videoinput').map(device => device.label || 'bez nazwy');
        render();
      }, () => {});
      if (!detector) return null;
      const target = targetReader(detector, picture);
      return {
        async detect(source) {
          if (isPaused) return [];
          // Not waited for and its errors are only shown: it must not change the reading.
          if (area.started % WHOLE_EVERY === 0 && whole.started === whole.done) whole.run(() => detector.detect(source)).catch(() => {});
          const answer = area.run(() => target.detect(source));
          render();
          try { return await answer; } finally { render(); }
        },
      };
    },
    showPhoto(report) { photo = photoText(report); render(); },
  };
}
