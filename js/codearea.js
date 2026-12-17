// Where to look for a barcode. Chrome on Android finds nothing in a whole large picture (0 of 416 attempts on the owner's phone, 17.12.2026),
// but almost always in a part where the code takes up a third of the width or more. So the preview and the photo are read in parts.
import { parseIsbn } from './inputs.js';
import { fitSize } from './photo.js';

/** The part of the shorter side taken by the target on the screen, see liveScreen. */
const TARGET_SHARE = 0.45;
/** The area is wider than the target, because a code is rarely held exactly in it. */
const MARGIN = 1.6;

/** The area around the target, in pixels of the picture: { x, y, width, height, target }. `target` is the width of the target itself. */
export function cropArea(videoWidth, videoHeight) {
  const target = TARGET_SHARE * Math.min(videoWidth, videoHeight);
  const width = Math.min(videoWidth, Math.round(target * MARGIN));
  const height = Math.min(videoHeight, Math.round(target * MARGIN * 26 / 37));
  return { x: Math.round((videoWidth - width) / 2), y: Math.round((videoHeight - height) / 2), width, height, target: Math.round(target) };
}

/** A detector for watchBarcode that sees only the area around the target. The area is drawn on `canvas`. */
export function targetReader(detector, canvas = document.createElement('canvas')) {
  return {
    async detect(video) {
      if (!video.videoWidth) return []; // the camera has not started yet
      const { x, y, width, height } = cropArea(video.videoWidth, video.videoHeight);
      Object.assign(canvas, { width, height });
      canvas.getContext('2d').drawImage(video, x, y, width, height, 0, 0, width, height);
      return detector.detect(canvas);
    },
  };
}

// ---- PHOTO ----
/**
 * Square parts of a photo: the side as a share of the shorter side of the photo, and the step between parts as a share of the part.
 * They overlap, so a code cut by one part is whole in another. The largest are for codes that fill most of the photo.
 */
const PART_KINDS = [{ share: 1, step: 0.25 }, { share: 0.6, step: 0.5 }, { share: 0.36, step: 0.5 }];
/** Parts are shrunk to this side: enough for a code, and quick. */
const PART_SIDE = 1000;
const PHOTO_SIDE = 4096;
/** Then the photo goes to Mistral, as it would without the detector. */
const TIME_LIMIT_MS = 3000;
const ERROR_LIMIT = 3;

function starts(length, size, step) {
  const steps = Math.ceil((length - size) / (size * step));
  return steps > 0 ? Array.from({ length: steps + 1 }, (_, i) => Math.round(i * (length - size) / steps)) : [0];
}

/** Square parts { x, y, size } of a photo: the largest first, and from the middle outwards. */
export function photoParts(width, height) {
  return PART_KINDS.flatMap(({ share, step }) => {
    const size = Math.round(share * Math.min(width, height));
    const distance = part => Math.hypot(part.x + size / 2 - width / 2, part.y + size / 2 - height / 2);
    return starts(height, size, step).flatMap(y => starts(width, size, step).map(x => ({ x, y, size }))).sort((a, b) => distance(a) - distance(b));
  });
}

/** A closer part around a code that was found at `box` inside `part`, for the second reading. */
export function closerPart(box, part, scale, width, height) {
  const size = Math.round(Math.min(width, height, 1.7 * Math.max(box.width, box.height) / scale));
  const place = (start, length, offset, limit) => Math.round(Math.min(limit - size, Math.max(0, offset + (start + length / 2) / scale - size / 2)));
  return { x: place(box.x, box.width, part.x, width), y: place(box.y, box.height, part.y, height), size };
}

/**
 * Looks for a book barcode in a picture. `read(part, scale)` returns the codes [{ rawValue, boundingBox }] of one part, shrunk `scale` times.
 * An ISBN counts after two equal readings, as in the preview. Returns { isbn (or null), tries, error }.
 */
export async function searchParts({ width, height, read, signal, timeLimit = TIME_LIMIT_MS }) {
  const parts = photoParts(width, height);
  const counts = new Map();
  let tries = 0, failures = 0, error = null, timer;
  const timeout = new Promise(resolve => { timer = setTimeout(resolve, timeLimit, null); }); // the detector may also never answer
  try {
    while (parts.length && failures < ERROR_LIMIT) {
      const part = parts.shift();
      const scale = Math.min(1, PART_SIDE / part.size);
      let codes;
      tries++;
      try {
        codes = await Promise.race([read(part, scale), timeout]);
        failures = 0;
      } catch (cause) {
        error = cause;
        failures++;
        continue;
      }
      signal?.throwIfAborted();
      if (!codes) break; // out of time
      const books = codes.map(code => ({ box: code.boundingBox, isbn: /^97[89]\d{10}$/.test(code.rawValue) ? parseIsbn(code.rawValue) : null })).filter(b => b.isbn);
      if (new Set(books.map(b => b.isbn)).size > 1) break; // two books, only the owner knows which one
      if (!books.length) continue;
      const [{ isbn, box }] = books;
      counts.set(isbn, (counts.get(isbn) ?? 0) + 1);
      if (counts.get(isbn) === 2) return { isbn, tries, error };
      if (box) parts.unshift(closerPart(box, part, scale, width, height));
    }
    return { isbn: null, tries, error };
  } finally {
    clearTimeout(timer);
  }
}

/** Barcode in a photo file: { isbn (or null), tries, error, width, height, time }. Throws only when `signal` is aborted. */
export async function readPhotoCode(file, detector, signal) {
  const start = performance.now();
  const image = new Image();
  const url = URL.createObjectURL(file);
  const report = { isbn: null, tries: 0, error: null, width: 0, height: 0 };
  try {
    image.src = url;
    await image.decode();
    Object.assign(report, { width: image.naturalWidth, height: image.naturalHeight });
    // Drawn once, so the file is not decoded again for every part.
    const photo = Object.assign(document.createElement('canvas'), fitSize(report.width, report.height, PHOTO_SIDE));
    photo.getContext('2d').drawImage(image, 0, 0, photo.width, photo.height);
    const canvas = document.createElement('canvas');
    const read = (part, scale) => {
      const side = Math.round(part.size * scale);
      Object.assign(canvas, { width: side, height: side });
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(photo, part.x, part.y, part.size, part.size, 0, 0, side, side);
      return detector.detect(canvas);
    };
    Object.assign(report, await searchParts({ width: photo.width, height: photo.height, read, signal }));
  } catch (error) {
    signal?.throwIfAborted();
    report.error = error; // a photo that cannot be opened is reported by the next step
  } finally {
    URL.revokeObjectURL(url);
  }
  return { ...report, time: performance.now() - start };
}

/**
 * The catalogues did not recognise a volume by its barcode: a series ISBN under the code, or a new book. Then the numbers printed next to it
 * may help, so the photo still has to be read. Not when the volume ISBN and the series are both known and only the number is missing.
 */
export const needsPrintedNumbers = ({ step, draft }) => step === 'front' && !(draft.isbn && draft.seriesIsbns.length);

/** Adds the code to what the model read. The code is more certain, so it goes first. */
export const withCode = (scan, code) => (code
  ? { ...scan, isbns: [...new Set([code, ...scan.isbns])].slice(0, 5), barcodeIsbn: code }
  : scan);
