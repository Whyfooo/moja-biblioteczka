// Is a photo from the disk still what the camera saved? Reads the header of a JPEG. No imports, DOM or network access, so Node can test it.
// Only the fields below are read, never the location.

const TAGS = { 0x0131: 'software', 0x8769: 'exif', 0x920a: 'focal', 0xa002: 'width', 0xa003: 'height', 0xa405: 'focal35' };
const ASCII = 2, SHORT = 3, LONG = 4, RATIONAL = 5;

/** One directory of EXIF: { name: value } for the known tags. `at` is counted from the start of the TIFF block, like every offset in it. */
function readDirectory(view, tiff, at, little) {
  const found = {}, count = view.getUint16(tiff + at, little);
  for (let i = 0; i < count; i++) {
    const entry = tiff + at + 2 + i * 12, name = TAGS[view.getUint16(entry, little)];
    if (!name) continue;
    const type = view.getUint16(entry + 2, little), length = view.getUint32(entry + 4, little);
    if (type === SHORT) found[name] = view.getUint16(entry + 8, little);
    else if (type === LONG) found[name] = view.getUint32(entry + 8, little);
    else if (type === RATIONAL) {
      const place = tiff + view.getUint32(entry + 8, little);
      found[name] = view.getUint32(place, little) / view.getUint32(place + 4, little);
    } else if (type === ASCII) {
      const place = length > 4 ? tiff + view.getUint32(entry + 8, little) : entry + 8;
      found[name] = Array.from({ length: Math.min(length, 100) }, (_, k) => String.fromCharCode(view.getUint8(place + k))).join('').replace(/\0[^]*$/, '').trim();
    }
  }
  return found;
}

function readTiff(view, tiff) {
  const little = view.getUint16(tiff) === 0x4949;
  const main = readDirectory(view, tiff, view.getUint32(tiff + 4, little), little);
  return { software: main.software, ...(main.exif && readDirectory(view, tiff, main.exif, little)) };
}

const positive = value => (Number.isFinite(value) && value > 0 ? value : null);

/**
 * `buffer`: the file or its beginning (an ArrayBuffer). Returns { width, height, savedWidth, savedHeight, focal, focal35, software }, null for what
 * is not known. `width` and `height` are the real size of the picture, `saved*` the size that the camera wrote into EXIF. Both without the rotation.
 * A damaged file or another format gives only nulls.
 */
export function readPhotoFacts(buffer) {
  const view = new DataView(buffer), facts = { width: null, height: null, savedWidth: null, savedHeight: null, focal: null, focal35: null, software: null };
  try {
    if (view.getUint16(0) !== 0xffd8) return facts;
    for (let at = 2; view.getUint8(at) === 0xff;) {
      const marker = view.getUint8(at + 1);
      if (marker === 0xff) { at++; continue; } // padding
      const isSize = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSize) {
        Object.assign(facts, { height: positive(view.getUint16(at + 5)), width: positive(view.getUint16(at + 7)) });
        break;
      }
      if (marker === 0xda) break;
      if (marker === 0xe1 && view.getUint32(at + 4) === 0x45786966 && facts.savedWidth === null) { // "Exif"
        try {
          const { width, height, focal, focal35, software } = readTiff(view, at + 10);
          Object.assign(facts, { savedWidth: positive(width), savedHeight: positive(height), focal: positive(focal), focal35: positive(focal35), software: software || null });
        } catch { /* damaged EXIF: the size of the picture may still be fine */ }
      }
      at += 2 + view.getUint16(at + 2);
    }
  } catch { /* the file ends too early */ }
  return facts;
}

/** The header is at the beginning. 1 MiB is enough also for photos with several previews inside. */
const HEADER_BYTES = 1024 * 1024;
/** The same for a File or a Blob. */
export const factsOfFile = async file => readPhotoFacts(await file.slice(0, HEADER_BYTES).arrayBuffer());

/** Proportions that phones and cameras save. Square and very long pictures are cut by the camera app, so they count as cropped. */
const CAMERA_SHAPES = [4 / 3, 3 / 2, 16 / 9];
/** 4080 x 3072 and 4640 x 3472 are sold as 4:3. */
const SHAPE_TOLERANCE = 0.006;
/** Programs that change pictures. Phones write the version of their system in the same field, so an unknown text means nothing. */
const EDITORS = /photoshop|lightroom|gimp|snapseed|picasa|photo editor|photoscape|paint|acdsee|irfanview|xnview|polarr|pixlr|canva|affinity|capture one/i;

const shapeOf = (a, b) => Math.max(a, b) / Math.min(a, b);
const isNear = (a, b, tolerance) => Math.abs(a / b - 1) <= tolerance;
const size = (a, b) => `${Math.max(a, b)}\u00a0×\u00a0${Math.min(a, b)}`;

/**
 * Reasons why a photo from the disk may measure worse: [{ code, text }], empty for an original. Codes: 'focal', 'cropped', 'edited', 'shrunk'.
 * What it cannot notice: a crop that keeps the shape of the original, saved by a program that also corrects EXIF.
 */
export function photoWarnings({ width, height, savedWidth, savedHeight, focal, focal35, software }) {
  const warnings = [];
  if (!focal && !focal35) warnings.push({ code: 'focal', text: 'Brakuje danych o ogniskowej. Tak wygląda zdjęcie przesłane komunikatorem, zrzut ekranu albo kopia po edycji.' });
  if (width && height) {
    const shape = shapeOf(width, height);
    const isResized = savedWidth && savedHeight && Math.max(savedWidth, savedHeight) !== Math.max(width, height);
    if (savedWidth && savedHeight && !isNear(shapeOf(savedWidth, savedHeight), shape, SHAPE_TOLERANCE)) {
      warnings.push({ code: 'cropped', text: `Wygląda na przycięte: aparat zapisał ${size(savedWidth, savedHeight)}, a plik ma ${size(width, height)}.` });
    } else if (!CAMERA_SHAPES.some(camera => isNear(shape, camera, SHAPE_TOLERANCE))) {
      warnings.push({ code: 'cropped', text: `Wygląda na przycięte: ${size(width, height)} to nie są proporcje aparatu (4:3, 3:2 ani 16:9).` });
    } else if (isResized) {
      warnings.push({ code: 'shrunk', text: `Zmieniony rozmiar: aparat zapisał ${size(savedWidth, savedHeight)}, a plik ma ${size(width, height)}. Zmniejszone albo przycięte z zachowaniem proporcji.` });
    }
  }
  if (software && EDITORS.test(software)) warnings.push({ code: 'edited', text: `Zapisane programem do zdjęć: ${software}.` });
  return warnings;
}
