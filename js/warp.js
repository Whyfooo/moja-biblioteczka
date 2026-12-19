// Pictures on a canvas: opening a photo in full size, turning it, cutting out a straightened rectangle, saving as WebP.
// Drawing on a canvas drops EXIF with the location, so none of it reaches the public repository.
import { project, squareToQuad } from './homography.js';
import { fitSize } from './photo.js';
import { ScanError } from './scanflow.js';

/** Bigger than for the model (js/photo.js): a spine is only a few percent of the width of the photo. */
const MAX_SIDE = 4096;
const MAX_SAMPLES = 5;

function newCanvas(width, height) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  return canvas;
}

/** Photo file -> canvas, with the EXIF rotation applied. */
export async function openPhoto(file) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode().catch(() => { throw new ScanError('photo'); });
    const { width, height } = fitSize(image.naturalWidth, image.naturalHeight, MAX_SIDE);
    const canvas = newCanvas(width, height);
    canvas.getContext('2d').drawImage(image, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The photo turned by 90 degrees clockwise. */
export function turnPhoto(photo) {
  const canvas = newCanvas(photo.height, photo.width);
  const context = canvas.getContext('2d');
  context.translate(photo.height, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(photo, 0, 0);
  return canvas;
}

/** The area between the corners (js/homography.js) as a straight picture of the given size. */
export function straighten(photo, corners, width, height) {
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  const left = Math.max(0, Math.floor(Math.min(...xs)) - 1), top = Math.max(0, Math.floor(Math.min(...ys)) - 1);
  const right = Math.min(photo.width, Math.ceil(Math.max(...xs)) + 2), bottom = Math.min(photo.height, Math.ceil(Math.max(...ys)) + 2);
  const source = photo.getContext('2d').getImageData(left, top, right - left, bottom - top);
  const matrix = squareToQuad(corners.map(p => ({ x: p.x - left, y: p.y - top })));

  // The photo has several pixels for one in the result. Their mean keeps small letters readable instead of jagged.
  const side = (a, b) => Math.hypot(corners[a].x - corners[b].x, corners[a].y - corners[b].y);
  const samples = length => Math.min(MAX_SAMPLES, Math.max(1, Math.round(length)));
  const nx = samples(Math.max(side(0, 1), side(3, 2)) / width), ny = samples(Math.max(side(0, 3), side(1, 2)) / height);

  const canvas = newCanvas(width, height);
  const context = canvas.getContext('2d');
  const result = context.createImageData(width, height);
  const { data, width: stride, height: rows } = source;
  for (let y = 0, out = 0; y < height; y++) {
    for (let x = 0; x < width; x++, out += 4) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const point = project(matrix, (x + (i + 0.5) / nx) / width, (y + (j + 0.5) / ny) / height);
        // Centres of pixels are at halves, so the bilinear mix is between the neighbours of (x - 0.5, y - 0.5).
        const px = Math.min(stride - 1, Math.max(0, point.x - 0.5)), py = Math.min(rows - 1, Math.max(0, point.y - 0.5));
        const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
        const stepX = x0 + 1 < stride ? 4 : 0, stepY = y0 + 1 < rows ? stride * 4 : 0;
        const at = (y0 * stride + x0) * 4;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        r += data[at] * w00 + data[at + stepX] * w10 + data[at + stepY] * w01 + data[at + stepX + stepY] * w11;
        g += data[at + 1] * w00 + data[at + stepX + 1] * w10 + data[at + stepY + 1] * w01 + data[at + stepX + stepY + 1] * w11;
        b += data[at + 2] * w00 + data[at + stepX + 2] * w10 + data[at + stepY + 2] * w01 + data[at + stepX + stepY + 2] * w11;
      }
      const count = nx * ny;
      result.data[out] = r / count;
      result.data[out + 1] = g / count;
      result.data[out + 2] = b / count;
      result.data[out + 3] = 255;
    }
  }
  context.putImageData(result, 0, 0);
  return canvas;
}

/** Canvas -> WebP blob not bigger than `maxBytes`. */
export async function toWebp(canvas, maxBytes) {
  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    const blob = await new Promise(resolve => { canvas.toBlob(resolve, 'image/webp', quality); });
    if (blob?.type !== 'image/webp') throw new ScanError('webp'); // the browser cannot write WebP and gives PNG instead
    if (blob.size <= maxBytes) return blob;
  }
  throw new ScanError(413);
}
