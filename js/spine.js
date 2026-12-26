// Photo of a spine: where the corners start, how big the straightened picture is, whether the photo is good enough.
// No DOM or network access, so Node can test it.
import { isValidQuad, measure } from './homography.js';

/** Height of a stored spine in pixels. Enough for a book drawn 190 px high on a screen with 3 pixels per point. */
export const SPINE_HEIGHT = 800;
/** Limit of the Worker. */
const MAX_WIDTH = 1000;
/** Only for the first position of the corners. */
const TYPICAL = { spineMm: 11, heightMm: 190 };
export const MAX_TILT = 15;

/** Corners of a straight upright frame in the middle of the photo, with the proportions of the volume. */
export function startCorners(photoWidth, photoHeight, { spineMm, heightMm } = {}) {
  const height = photoHeight * 0.7;
  const width = Math.min(photoWidth * 0.7, Math.max(photoWidth * 0.06, height * (spineMm || TYPICAL.spineMm) / (heightMm || TYPICAL.heightMm)));
  const left = (photoWidth - width) / 2, top = (photoHeight - height) / 2;
  return [{ x: left, y: top }, { x: left + width, y: top }, { x: left + width, y: top + height }, { x: left, y: top + height }];
}

/** The corner moved by the finger, kept inside the photo. Returns new corners. */
export const moveCorner = (corners, index, x, y, photoWidth, photoHeight) => corners.map((corner, i) => (i === index
  ? { x: Math.min(photoWidth, Math.max(0, x)), y: Math.min(photoHeight, Math.max(0, y)) } : corner));

/** Corners after the photo is turned clockwise. They keep their order on the screen: the top left one is still first. */
export function turnCorners([topLeft, topRight, bottomRight, bottomLeft], photoHeight) {
  const turn = ({ x, y }) => ({ x: photoHeight - y, y: x });
  return [turn(bottomLeft), turn(topLeft), turn(topRight), turn(bottomRight)];
}

/**
 * Checks the corners. Returns { error } with a message for the owner, or { ratio, width, height }: the measured proportions and the size
 * of the straightened picture. `focal35` see measure.
 */
export function planSpine(corners, photoWidth, photoHeight, focal35) {
  if (!isValidQuad(corners)) return { error: 'Rogi są w złej kolejności albo za blisko siebie. Ustaw je na rogach grzbietu.' };
  const { ratio, tilt } = measure(corners, photoWidth, photoHeight, focal35);
  if (tilt > MAX_TILT) return { error: `Zdjęcie jest zrobione pod kątem ok. ${Math.round(tilt)}°. Zrób nowe, prosto z góry.` };
  if (ratio < 1) return { error: 'Grzbiet leży na boku. Obróć zdjęcie, żeby góra tomu była na górze.' };
  if (ratio > 60) return { error: 'Zaznaczony kształt jest za wąski na grzbiet. Popraw rogi.' };
  return { ratio: Math.round(ratio * 1000) / 1000, width: Math.min(MAX_WIDTH, Math.max(8, Math.round(SPINE_HEIGHT / ratio))), height: SPINE_HEIGHT };
}
