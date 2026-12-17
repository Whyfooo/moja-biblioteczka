// Diagnostics of reading barcodes from the live preview. Loaded only in the trial mode (scan.html?proba=1) and writes nothing.
// It answers one question: is the detector at fault, or the picture (size, focus, camera)?
import { button, h } from './scanview.js';

/** The part of the shorter side taken by the target on the screen, see liveScreen. */
const TARGET_SHARE = 0.45;
/** The checked area is wider than the target, because a code is rarely held exactly in it. */
const MARGIN = 1.6;

/** The area around the target, in pixels of the picture: { x, y, width, height, target }. `target` is the width of the target itself. */
export function cropArea(videoWidth, videoHeight) {
  const target = TARGET_SHARE * Math.min(videoWidth, videoHeight);
  const width = Math.min(videoWidth, Math.round(target * MARGIN));
  const height = Math.min(videoHeight, Math.round(target * MARGIN * 26 / 37));
  return { x: Math.round((videoWidth - width) / 2), y: Math.round((videoHeight - height) / 2), width, height, target: Math.round(target) };
}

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

/**
 * The panel. `element` goes on the screen. `watch(video, detector)` starts a new preview and returns a detector for watchBarcode that works like
 * the given one (only the whole picture counts, as without the diagnostics) and also checks the area around the target.
 * `checkPhoto(file)` runs the same detector on a photo from the camera app.
 */
export function createDiagnostics() {
  const results = h('dl', { class: 'diag-rows' }), details = h('dl', { class: 'diag-rows' });
  const picture = h('canvas', { class: 'diag-picture' });
  let isPaused = false; // the owner stops the counting to scroll down and take a screenshot
  let video = null, reader = 'sprawdzam…', cameras = [], photo = 'zrób zdjęcie tego samego kodu', whole = createCounter(), area = createCounter();

  const fill = (list, rows) => list.replaceChildren(...rows.flatMap(([name, text]) => [h('dt', {}, name), h('dd', {}, text)]));
  function render() {
    const track = video?.srcObject?.getVideoTracks()[0];
    const { videoWidth: width, videoHeight: height } = video ?? {};
    fill(details, [
      ['Czytnik', reader],
      ...(track ? cameraRows({ width, height, label: track.label, settings: track.getSettings?.(), capabilities: track.getCapabilities?.(), cameras }) : []),
    ]);
    fill(results, [
      ['Cała klatka', counterText(whole)],
      [`Wycinek${picture.dataset.size ? ` ${picture.dataset.size}` : ''}`, counterText(area)],
      ['Zdjęcie z aparatu', photo],
    ]);
  }
  const setPaused = value => { isPaused = value; pause.textContent = value ? 'Licz od nowa' : 'Zatrzymaj'; };
  const reset = () => { setPaused(false); whole = createCounter(); area = createCounter(); render(); };
  const pause = button('Zatrzymaj', () => { if (isPaused) reset(); else setPaused(true); }, 'btn-link');

  const element = h('section', { class: 'diag', 'aria-label': 'Diagnostyka podglądu' },
    h('div', { class: 'diag-head' }, h('strong', {}, 'Diagnostyka podglądu'), pause), results, picture, details);

  function drawArea() {
    const { x, y, width, height } = cropArea(video.videoWidth, video.videoHeight);
    Object.assign(picture, { width, height });
    picture.dataset.size = `${width} × ${height} px`;
    picture.getContext('2d').drawImage(video, x, y, width, height, 0, 0, width, height);
    return picture;
  }

  return {
    element,
    watch(newVideo, detector) {
      video = newVideo;
      reset();
      detectorText().then(text => { reader = text; render(); });
      navigator.mediaDevices.enumerateDevices?.().then(all => {
        cameras = all.filter(device => device.kind === 'videoinput').map(device => device.label || 'bez nazwy');
        render();
      }, () => {});
      return detector && {
        async detect(source) {
          if (isPaused) return [];
          const answers = [whole.run(() => detector.detect(source))];
          if (video.videoWidth) answers.push(area.run(async () => detector.detect(drawArea())));
          render();
          const [answer] = await Promise.allSettled(answers);
          render();
          if (answer.status === 'rejected') throw answer.reason;
          return answer.value;
        },
      };
    },
    async checkPhoto(file, detector) {
      const image = new Image();
      const url = URL.createObjectURL(file);
      photo = 'sprawdzam…';
      render();
      try {
        if (!detector) throw new Error('brak czytnika');
        image.src = url;
        await image.decode();
        const codes = await detector.detect(image);
        photo = `${image.naturalWidth} × ${image.naturalHeight} px · ${codes.length ? `kod: ${codes.map(code => code.rawValue).join(', ')}` : 'kodu nie znaleziono'}`;
      } catch (error) {
        photo = `${image.naturalWidth ? `${image.naturalWidth} × ${image.naturalHeight} px · ` : ''}błąd: ${errorText(error)}`;
      } finally {
        URL.revokeObjectURL(url);
        render();
      }
    },
  };
}
