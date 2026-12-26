// Geometry of a flat rectangle photographed at an angle. No imports, DOM or network access, so Node can test it.
// Corners are always [top left, top right, bottom right, bottom left] as { x, y } in pixels of the photo.

const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Four corners in the right order, not crossed, not on one line, every side at least `minSide` long. */
export function isValidQuad(corners, minSide = 8) {
  return corners.length === 4 && corners.every((corner, i) => {
    const next = corners[(i + 1) % 4], after = corners[(i + 2) % 4];
    const side = distance(corner, next);
    // The height of the triangle, so almost straight corners are refused whatever the size of the photo.
    return side >= minSide && cross(corner, next, after) / side >= minSide / 2;
  });
}

/**
 * The transform from the unit square to the corners, as [a, b, c, d, e, f, g, h]:
 * x = (a*u + b*v + c) / (g*u + h*v + 1), y = (d*u + e*v + f) / (g*u + h*v + 1).
 */
export function squareToQuad([p0, p1, p2, p3]) {
  const sx = p0.x - p1.x + p2.x - p3.x, sy = p0.y - p1.y + p2.y - p3.y;
  const dx1 = p1.x - p2.x, dy1 = p1.y - p2.y, dx2 = p3.x - p2.x, dy2 = p3.y - p2.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x, p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y, g, h];
}

export function project([a, b, c, d, e, f, g, h], u, v) {
  const w = g * u + h * v + 1;
  return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w };
}

/** The opposite of `project`: where a point of the photo lies on the rectangle. */
export function unproject([a, b, c, d, e, f, g, h], { x, y }) {
  const m00 = a - x * g, m01 = b - x * h, m10 = d - y * g, m11 = e - y * h, det = m00 * m11 - m01 * m10;
  return { u: ((x - c) * m11 - m01 * (y - f)) / det, v: (m00 * (y - f) - (x - c) * m10) / det };
}

/** Focal length of a typical main camera of a phone (26 mm equivalent), in parts of the diagonal of the photo. Used when the photo does not say. */
const FOCAL = 0.6;
/** Diagonal of the 35 mm film in mm: an equivalent focal length is given for it. */
const FILM_DIAGONAL = 43.27;
/** The focal length from EXIF (js/exif.js) when it can be true, null otherwise. No lens for photos of books lies outside this range. */
export const usableFocal = focal35 => (focal35 >= 10 && focal35 <= 300 ? focal35 : null);
const focalPart = focal35 => (usableFocal(focal35) ? focal35 / FILM_DIAGONAL : FOCAL);
/** Above this ratio of the sides a turn around the long axis cannot be told from a slightly misplaced corner. */
const NARROW = 4;

const DEGREES = 180 / Math.PI;

/**
 * Real proportions of the rectangle: { ratio: height / width, tilt: degrees between the camera and a straight view }.
 * The photo must not be cropped, because the middle of the picture is taken as the axis of the camera. `focal35`: the focal length written in the
 * photo as the 35 mm equivalent, null = unknown. It matters only for a tilted photo.
 */
export function measure(corners, photoWidth, photoHeight, focal35 = null) {
  const focal = focalPart(focal35) * Math.hypot(photoWidth, photoHeight);
  const [p0, p1, p2, p3] = corners.map(({ x, y }) => ({ x: (x - photoWidth / 2) / focal, y: (y - photoHeight / 2) / focal }));
  const top = distance(p0, p1), bottom = distance(p3, p2), left = distance(p0, p3), right = distance(p1, p2);
  const rough = (left + right) / (top + bottom);

  if (rough > NARROW || rough < 1 / NARROW) {
    // Only the tilt along the long axis: the end that looks narrower is farther away.
    const upright = rough > 1;
    const [w1, w2] = upright ? [top, bottom] : [left, right];
    const [a, b] = upright ? [middle(p0, p1), middle(p3, p2)] : [middle(p0, p3), middle(p1, p2)];
    const za = Math.sqrt(w2 / w1), zb = 1 / za;
    const across = Math.hypot(b.x * zb - a.x * za, b.y * zb - a.y * za);
    const long = Math.hypot(across, zb - za) / Math.sqrt(w1 * w2);
    return { ratio: upright ? long : 1 / long, tilt: Math.atan(Math.abs(zb - za) / across) * DEGREES };
  }

  const [a, b, , d, e, , g, h] = squareToQuad([p0, p1, p2, p3]);
  const normal = [d * h - g * e, g * b - a * h, a * e - d * b]; // cross product of both sides in space
  return {
    ratio: Math.hypot(b, e, h) / Math.hypot(a, d, g),
    tilt: Math.acos(Math.min(1, Math.abs(normal[2]) / Math.hypot(...normal))) * DEGREES,
  };
}
