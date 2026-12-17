// Reads barcodes from the live preview with the BarcodeDetector built into Chrome on Android. Where it does not exist, the owner takes a photo.
import { parseIsbn } from './inputs.js';

/** So many empty pictures in a row mean that the book is gone (about 1.5 s). */
const EMPTY_LIMIT = 10;
const PAUSE_MS = 120;

/**
 * Decides when a code is certain. `ignored` is a Set of ISBNs of the previous volume, which usually still lies in front of the camera:
 * they are skipped until it disappears. Returns a function: codes from one picture -> { isbn } (read twice the same), { isSame: true } or {}.
 */
export function createCodeFilter(ignored = new Set()) {
  let last = null, empty = 0;
  return codes => {
    const isbns = [...new Set(codes.filter(code => /^97[89]\d{10}$/.test(code)).map(parseIsbn).filter(Boolean))];
    if (!isbns.length) {
      if (++empty >= EMPTY_LIMIT) ignored.clear();
      return {};
    }
    empty = 0;
    if (isbns.length > 1) { last = null; return {}; } // two books in the picture
    const [isbn] = isbns;
    if (ignored.has(isbn)) return { isSame: true };
    if (isbn === last) return { isbn };
    last = isbn;
    return {};
  };
}

/** A detector of EAN-13 codes, or null when the browser has none. */
export async function createDetector(Detector = globalThis.BarcodeDetector) {
  try {
    return (await Detector.getSupportedFormats()).includes('ean_13') ? new Detector({ formats: ['ean_13'] }) : null;
  } catch {
    return null;
  }
}

/** Looks at `video` until a code is certain or `signal` is aborted. Returns the ISBN, or null. `onSame` tells that the previous book is still there. */
export async function watchBarcode({ detector, video, ignored, signal, onSame, pause = PAUSE_MS }) {
  const read = createCodeFilter(ignored);
  let failures = 0;
  while (!signal.aborted && failures < 5) {
    try {
      const codes = await detector.detect(video);
      failures = 0;
      if (signal.aborted) return null;
      const { isbn, isSame = false } = read(codes.map(code => code.rawValue));
      if (isbn) return isbn;
      onSame(isSame);
    } catch (error) {
      failures++; // the video may not be ready yet
      if (failures === 5) console.error(error);
    }
    await new Promise(resolve => { setTimeout(resolve, pause); });
  }
  return null;
}
