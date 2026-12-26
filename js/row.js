// Photo of a row of volumes: which volumes to take, the dividing lines, cutting into spines, how good the measurement is.
// No DOM or network access, so Node can test it. Screens: js/rowview.js.
import { isValidQuad, measure, project, squareToQuad, unproject } from './homography.js';
import { MAX_TILT, SPINE_HEIGHT } from './spine.js';

/** Also the size of one batch (js/queueflow.js), so a row is always one commit. */
export const MAX_ROW = 12;
/** Limit of the Worker. */
const MAX_WIDTH = 1000;
/** A spine cannot get narrower than this part of the width expected from its thickness. Keeps the lines in order and apart. */
const NARROWEST = 0.3;
/** Two heights measured with a ruler that differ more than this do not fit into one row. */
const SAME_HEIGHT_MM = 2;

const sum = numbers => numbers.reduce((a, b) => a + b, 0);
const mean = numbers => (numbers.length ? sum(numbers) / numbers.length : null);

// ---- WHICH VOLUMES ----
const rulerHeight = document => (document?.sources?.heightMm === 'manual' && document.heightMm > 0 ? document.heightMm : null);

/**
 * Volumes of one series without a picture, in the order of the shelf: { ready, single: [{ volume, reason }] }. `ready` can go into a row,
 * `single` need a photo of their own. `waiting`: IDs of volumes whose photo is already in the queue.
 */
export function rowCandidates(series, volumes, waiting = new Set()) {
  const ready = [], single = [];
  for (const volume of volumes.filter(v => !v.spineUrl && !waiting.has(v.id)).sort((a, b) => a.volNumber - b.volNumber)) {
    const own = rulerHeight(volume), common = rulerHeight(series);
    if (!(volume.spineMm > 0)) single.push({ volume, reason: 'spine' });
    else if (own && common && Math.abs(own - common) > SAME_HEIGHT_MM) single.push({ volume, reason: 'height' });
    else ready.push(volume);
  }
  if (ready.length === 1) single.push({ volume: ready.pop(), reason: 'alone' });
  return { ready, single };
}

/** Series that still have volumes without a picture: [{ series, left, total }], in the order in which they stand on the shelves. */
export function seriesToDo(allSeries, volumes, waiting = new Set()) {
  const place = s => [s.bookcase ?? Infinity, s.order ?? Infinity];
  return allSeries.map(series => {
    const own = volumes.filter(v => v.seriesId === series.id), { ready, single } = rowCandidates(series, own, waiting);
    return { series, left: ready.length + single.length, total: own.length };
  }).filter(s => s.left).sort((a, b) => {
    const [caseA, orderA] = place(a.series), [caseB, orderB] = place(b.series);
    return (caseA === caseB ? 0 : caseA - caseB) || (orderA === orderB ? 0 : orderA - orderB);
  });
}

/**
 * What stands next to the chosen volumes on the shelf: { left, right, between }. `left` and `right` are the neighbours from the same series or null,
 * `between` are volumes of the series that were not chosen, but stand among the chosen ones.
 */
export function rowNeighbours(chosen, seriesVolumes) {
  const numbers = chosen.map(v => v.volNumber), first = Math.min(...numbers), last = Math.max(...numbers);
  const others = seriesVolumes.filter(v => !chosen.some(c => c.id === v.id)).sort((a, b) => a.volNumber - b.volNumber);
  return {
    left: others.findLast(v => v.volNumber < first) ?? null, right: others.find(v => v.volNumber > last) ?? null,
    between: others.filter(v => v.volNumber > first && v.volNumber < last),
  };
}

// ---- DIVIDING LINES ----
//
// A line is { at, state }. `at` is its place along the real row: 0 = left edge, 1 = right edge. States:
//   'auto'      nobody touched it, its place comes from the stored thickness and follows the nearest set lines
//   'confirmed' the owner said that it fits. Its place still comes from the thickness, so it measures nothing
//   'moved'     placed by hand. `fittedAt` is where it stood when the owner had said before that it fits, see rowReport
// `widths` are the stored thicknesses of all volumes in the row.

/** Puts the untouched lines between the nearest set ones, in proportion to the thickness. */
function spread(lines, widths) {
  const result = [];
  let from = 0, start = 0; // the last set line (or the edge of the row) and the index of the first volume after it
  for (let i = 0; i <= lines.length; i++) {
    if (i < lines.length && lines[i].state === 'auto') continue;
    const to = i < lines.length ? lines[i].at : 1, share = (to - from) / sum(widths.slice(start, i + 1));
    for (let k = start; k < i; k++) result.push({ at: from + share * sum(widths.slice(start, k + 1)), state: 'auto' });
    if (i < lines.length) result.push(lines[i]);
    from = to;
    start = i + 1;
  }
  return result;
}

export const startLines = widths => spread(widths.slice(1).map(() => ({ at: 0, state: 'auto' })), widths);

/** The line moved by hand. It stops before the nearest set lines; the untouched ones are spread again. */
export function moveLine(lines, widths, index, at) {
  let before = index - 1, after = index + 1;
  while (before >= 0 && lines[before].state === 'auto') before--;
  while (after < lines.length && lines[after].state === 'auto') after++;
  const room = (from, to) => NARROWEST * sum(widths.slice(from, to)) / sum(widths);
  const min = (lines[before]?.at ?? 0) + room(before + 1, index + 1), max = (lines[after]?.at ?? 1) - room(index + 1, after + 1);
  return spread(lines.map((line, i) => (i === index ? {
    at: Math.min(max, Math.max(min, at)), state: 'moved', ...(line.state === 'confirmed' ? { fittedAt: line.at } : 'fittedAt' in line && { fittedAt: line.fittedAt }),
  } : line)), widths);
}

/** "It fits": the line stays where it is. One placed by hand is still a measurement. */
export const confirmLine = (lines, index) => lines.map((line, i) => (i === index && line.state === 'auto' ? { ...line, state: 'confirmed' } : line));

/** The next untouched line after `index`, then from the beginning. null = all are set. */
export function nextLine(lines, index = -1) {
  const order = [...lines.keys()].map(i => (index + 1 + i) % lines.length);
  return order.find(i => lines[i].state === 'auto') ?? null;
}

/** Both ends of a line on the photo. */
export function lineEnds(corners, at) {
  const matrix = squareToQuad(corners);
  return [project(matrix, at, 0), project(matrix, at, 1)];
}

/** Place along the row of a point on the photo. */
export const placeInRow = (corners, point) => unproject(squareToQuad(corners), point).u;

/** After the corners were corrected: the set lines stay where they are on the photo. When they do not fit any more, all start again. */
export function keepLines(lines, widths, before, after) {
  const matrix = squareToQuad(before);
  const moved = spread(lines.map(line => ({ state: line.state, at: placeInRow(after, project(matrix, line.at, 0.5)) })), widths);
  const places = [0, ...moved.map(l => l.at), 1], total = sum(widths);
  const fits = widths.every((width, i) => places[i + 1] - places[i] >= NARROWEST * width / total - 1e-9);
  return fits ? moved : startLines(widths);
}

// ---- CUTTING ----
const round3 = value => Math.round(value * 1000) / 1000;

/** Checks the four corners of the whole row. Returns { error } with a message for the owner, or { ratio }: height / width of the row. `focal35` see measure. */
export function measureRow(corners, photoWidth, photoHeight, focal35) {
  if (!isValidQuad(corners)) return { error: 'Rogi są w złej kolejności albo za blisko siebie. Ustaw je na rogach całego rzędu.' };
  const { ratio, tilt } = measure(corners, photoWidth, photoHeight, focal35);
  if (tilt > MAX_TILT) return { error: `Zdjęcie jest zrobione pod kątem ok. ${Math.round(tilt)}°. Zrób nowe, z telefonem równolegle do grzbietów.` };
  return { ratio };
}

/**
 * Cuts the row into spines: { error }, or { ratio, spines: [{ corners, ratio, isMeasured, width, height }] }. `width` and `height` are the size of
 * the picture. `isMeasured`: both sides of the spine were placed by hand (the edge of the row counts). Only then may `ratio` be stored:
 * otherwise it repeats the thickness from the database, and checking the thickness with it would prove nothing.
 */
export function planRow(corners, lines, photoWidth, photoHeight, focal35) {
  const row = measureRow(corners, photoWidth, photoHeight, focal35);
  if (row.error) return row;
  const edges = [{ at: 0, state: 'moved' }, ...lines, { at: 1, state: 'moved' }];
  const spines = edges.slice(1).map((right, i) => {
    const left = edges[i], ratio = row.ratio / (right.at - left.at);
    const [topLeft, bottomLeft] = lineEnds(corners, left.at), [topRight, bottomRight] = lineEnds(corners, right.at);
    return {
      corners: [topLeft, topRight, bottomRight, bottomLeft], ratio: round3(ratio), isMeasured: left.state === 'moved' && right.state === 'moved',
      width: Math.min(MAX_WIDTH, Math.max(8, Math.round(SPINE_HEIGHT / ratio))), height: SPINE_HEIGHT,
    };
  });
  if (spines.some(s => s.ratio < 1)) return { error: 'Rząd leży na boku. Wróć do rogów i obróć zdjęcie, żeby góra tomów była na górze.' };
  if (spines.some(s => s.ratio > 60)) return { error: 'Jeden z grzbietów jest za wąski. Popraw linie.' };
  return { ratio: row.ratio, spines };
}

// ---- HOW GOOD THE MEASUREMENT IS (trial mode, question for the gate of stage 5d) ----
/** How the row was photographed: lying on a table, or standing on the shelf. A side may then be a seam with the next volume, not an edge. */
export const FLAT = { variant: 'flat', seamLeft: false, seamRight: false };

/** What the thickness in the database means: the place on the shelf, or the flat part of the spine measured with a ruler, or a guess (no field). */
const basisOf = volume => (volume.spineMmBasis === 'shelf' ? 'shelf' : 'spine');

/**
 * Compares the photo with the database. Nothing of it is stored. `volumes` and `spines` (planRow) go in the same order, `seriesVolumes` are all
 * volumes of the series: one of them measured with a ruler is enough to know the height. `typedHeightMm` is a height typed into the report, used only
 * when the database has none from a ruler. `typedWidthMm` is the width of the pressed row from a tape measure, only to compare. `setup`: see FLAT.
 * Returns { setup, heightMm, isTyped (the height is the typed one), rows: [{ volNumber, ratio, place, isMeasured, photoMm, storedMm, basis, diffMm }],
 * inner, seam, edge, confirmed, refined, whole, tape, photoHeightMm }. What cannot be counted is null.
 * `storedMm` is the thickness from the database, `basis` says what it measures: 'shelf' or 'spine', see basisOf.
 * `place`: 'inner' = between two lines, 'edge' = at the outer edge of the row, 'seam' = at a side of the row that is a seam with the next volume.
 * `inner`, `seam`, `edge`: { count, diffMm }, the mean difference of volumes with both lines placed by hand. `confirmed`: the same for the others,
 * with a line that the owner only confirmed. Such a line stands where the thickness from the database put it, so this difference is small even
 * when the line is wrong. `refined` is the honest test of confirming: { count, meanMm, maxMm }, how far lines were moved after "it fits".
 * `whole`: { photoMm, storedMm, diffMm } of the row, which needs no lines. `tape`: { mm, diffMm, percent }, the photo compared with the tape measure,
 * null when nothing was typed. `photoHeightMm`: the height that the inner volumes would have with the thickness from the database.
 */
export function rowReport({ series, volumes, seriesVolumes = volumes, ratio, spines, lines = [], setup = FLAT, typedHeightMm = null, typedWidthMm = null }) {
  const measuredMm = rulerHeight(series) ?? seriesVolumes.map(rulerHeight).find(Boolean) ?? null, heightMm = measuredMm ?? typedHeightMm;
  const placeOf = i => {
    const sides = [...(i === 0 ? [setup.seamLeft] : []), ...(i === volumes.length - 1 ? [setup.seamRight] : [])];
    return !sides.length ? 'inner' : sides.every(Boolean) ? 'seam' : 'edge';
  };
  const rows = volumes.map((volume, i) => {
    const spine = spines[i], storedMm = volume.spineMm ?? null, photoMm = heightMm && heightMm / spine.ratio;
    return {
      volNumber: volume.volNumber, ratio: spine.ratio, place: placeOf(i), isMeasured: spine.isMeasured,
      photoMm, storedMm, basis: basisOf(volume), diffMm: photoMm !== null && storedMm !== null ? photoMm - storedMm : null,
    };
  });
  const group = belongs => {
    const differences = rows.filter(r => belongs(r) && r.diffMm !== null).map(r => r.diffMm);
    return { count: differences.length, diffMm: mean(differences) };
  };
  const at = place => group(r => r.isMeasured && r.place === place);
  const usable = rows.filter(r => r.place === 'inner' && r.isMeasured && r.storedMm !== null);
  const storedMm = rows.every(r => r.storedMm !== null) ? sum(rows.map(r => r.storedMm)) : null, photoMm = heightMm && heightMm / ratio;
  const shifts = photoMm === null ? [] : lines.filter(l => 'fittedAt' in l).map(l => Math.abs(l.at - l.fittedAt) * photoMm);
  return {
    setup, heightMm, isTyped: measuredMm === null && heightMm !== null, rows, inner: at('inner'), seam: at('seam'), edge: at('edge'), confirmed: group(r => !r.isMeasured),
    refined: { count: shifts.length, meanMm: mean(shifts), maxMm: shifts.length ? Math.max(...shifts) : null },
    whole: { photoMm, storedMm, diffMm: photoMm !== null && storedMm !== null ? photoMm - storedMm : null },
    tape: typedWidthMm === null ? null : { mm: typedWidthMm, diffMm: photoMm && photoMm - typedWidthMm, percent: photoMm && (photoMm / typedWidthMm - 1) * 100 },
    photoHeightMm: usable.length ? sum(usable.map(r => r.storedMm)) / sum(usable.map(r => 1 / r.ratio)) : null,
  };
}
