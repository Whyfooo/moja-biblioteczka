import test from 'node:test';
import assert from 'node:assert/strict';
import { project, squareToQuad, unproject } from '../js/homography.js';
import {
  MAX_ROW, confirmLine, keepLines, lineEnds, measureRow, moveLine, nextLine, placeInRow, planRow, rowCandidates, rowNeighbours, rowReport, seriesToDo, startLines,
} from '../js/row.js';
import { BATCH_FILES } from '../js/queueflow.js';

const near = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} != ${expected}`);
const P = (x, y) => ({ x, y });
const states = lines => lines.map(l => l.state);
const at = lines => lines.map(l => Math.round(l.at * 1000) / 1000);

/** Photo of points of a flat table, the camera `far` mm above it and turned by the angles (degrees) around the x and y axis. */
function photograph(points, { x = 0, y = 0, far = 330, focal = 0.6, size = [3000, 4000] } = {}) {
  const f = focal * Math.hypot(...size), ax = x * Math.PI / 180, ay = y * Math.PI / 180;
  return points.map(([px, py]) => {
    const Y = py * Math.cos(ax), z = py * Math.sin(ax), X = px * Math.cos(ay) + z * Math.sin(ay), Z = -px * Math.sin(ay) + z * Math.cos(ay);
    return P(size[0] / 2 + f * X / (Z + far), size[1] / 2 + f * Y / (Z + far));
  });
}
/** Corners of a row `w` x `h` mm, misplaced outwards by `out` mm on the left and the right. */
const rowCorners = (w, h, options, out = 0) =>
  photograph([[-w / 2 - out, -h / 2], [w / 2 + out, -h / 2], [w / 2 + out, h / 2], [-w / 2 - out, h / 2]], options);
/** Lines placed by hand exactly between the volumes. */
function exactLines(widths, corners, options) {
  const total = widths.reduce((a, b) => a + b, 0);
  let x = -total / 2;
  return widths.slice(0, -1).map(width => { x += width; return { at: placeInRow(corners, photograph([[x, 0]], options)[0]), state: 'moved' }; });
}
const volume = (volNumber, values = {}) => ({ id: `v${volNumber}`, seriesId: 's', volNumber, spineMm: 11, sources: { spineMm: 'manual' }, ...values });
const ruler = heightMm => ({ heightMm, sources: { heightMm: 'manual' } });

test('unproject is the opposite of project', () => {
  const matrix = squareToQuad([P(100, 80), P(900, 120), P(860, 1500), P(140, 1400)]);
  for (const [u, v] of [[0, 0], [0.3, 0.8], [1, 0.5]]) {
    const back = unproject(matrix, project(matrix, u, v));
    near(back.u, u, 1e-9); near(back.v, v, 1e-9);
  }
});

test('a row always fits into one batch', () => assert.ok(MAX_ROW <= BATCH_FILES));

test('rowCandidates: no picture, not in the queue, sorted; unknown thickness and another height go alone', () => {
  const volumes = [volume(10), volume(2), volume(6.5), volume(1, { spineUrl: 'https://x' }), volume(3), volume(4, { spineMm: null }), volume(5, ruler(210)), volume(7, ruler(181))];
  const { ready, single } = rowCandidates({ id: 's', ...ruler(180) }, volumes, new Set(['v3']));
  assert.deepEqual(ready.map(v => v.volNumber), [2, 6.5, 7, 10]);
  assert.deepEqual(single.map(s => [s.volume.volNumber, s.reason]), [[4, 'spine'], [5, 'height']]);
  const rounded = { id: 's', heightMm: 190, sources: { heightMm: 'bn' } };
  assert.equal(rowCandidates(rounded, [volume(1, ruler(180)), volume(2)]).ready.length, 2, 'the height from BN is rounded, so it decides nothing');
  const alone = rowCandidates(rounded, [volume(1)]);
  assert.deepEqual([alone.ready.length, alone.single[0].reason], [0, 'alone']);
});

test('seriesToDo: only unfinished ones, in the order of the shelves', () => {
  const series = [{ id: 'new' }, { id: 'b', bookcase: 1, order: 0 }, { id: 'a2', bookcase: 0, order: 7 }, { id: 'done', bookcase: 0, order: 1 }, { id: 'a1', bookcase: 0, order: 2 }, { id: 'empty', bookcase: 0, order: 3 }];
  const volumes = ['new', 'b', 'a2', 'a1', 'done'].map((seriesId, i) => volume(i, { seriesId, ...(seriesId === 'done' && { spineUrl: 'u' }) }));
  volumes.push(volume(9, { seriesId: 'b', spineUrl: 'u' }), volume(8, { seriesId: 'b', spineMm: null }));
  assert.deepEqual(seriesToDo(series, volumes).map(s => [s.series.id, s.left, s.total]), [['a1', 1, 1], ['a2', 1, 1], ['b', 2, 3], ['new', 1, 1]]);
});

test('rowNeighbours: what stands beside and among the chosen volumes', () => {
  const all = [1, 2, 3, 4, 6.5, 8].map(n => volume(n)), pick = (...numbers) => all.filter(v => numbers.includes(v.volNumber));
  const { left, right, between } = rowNeighbours(pick(2, 4), all);
  assert.deepEqual([left.volNumber, right.volNumber, between.map(v => v.volNumber)], [1, 6.5, [3]]);
  assert.deepEqual(rowNeighbours(all, all), { left: null, right: null, between: [] });
});

test('lines start from the thickness', () => {
  assert.deepEqual(at(startLines([10, 20, 10])), [0.25, 0.75]);
  assert.deepEqual(startLines([10]), []);
});

test('moveLine: untouched lines follow the nearest set ones, set lines stay', () => {
  const widths = [10, 10, 10, 10, 10];
  let lines = moveLine(startLines(widths), widths, 0, 0.28);
  assert.deepEqual(at(lines), [0.28, 0.46, 0.64, 0.82]);
  assert.deepEqual(states(lines), ['moved', 'auto', 'auto', 'auto']);
  lines = moveLine(confirmLine(lines, 2), widths, 3, 0.9);
  assert.deepEqual(at(lines), [0.28, 0.46, 0.64, 0.9]);
  assert.deepEqual(states(lines), ['moved', 'auto', 'confirmed', 'moved']);
  lines = moveLine(lines, widths, 2, 0.7);
  assert.deepEqual([at(lines), lines[2].state], [[0.28, 0.49, 0.7, 0.9], 'moved'], 'a confirmed line can still be moved');
});

test('moveLine: lines never cross, however far the finger goes', () => {
  const widths = [3, 60, 8, 8, 40, 5];
  let lines = startLines(widths);
  for (const [index, place] of [[2, -5], [0, 9], [4, -1], [3, 0.1], [1, 7], [2, 2]]) {
    lines = moveLine(confirmLine(lines, (index + 1) % lines.length), widths, index, place);
    const places = [0, ...lines.map(l => l.at), 1];
    places.slice(1).forEach((p, i) => assert.ok(p - places[i] > 0, JSON.stringify(places)));
  }
});

test('confirmLine does not turn a measurement into a guess; nextLine finds what is left', () => {
  const widths = [10, 10, 10, 10];
  let lines = moveLine(startLines(widths), widths, 1, 0.5);
  assert.equal(nextLine(lines, 1), 2);
  lines = confirmLine(confirmLine(lines, 1), 2);
  assert.deepEqual(states(lines), ['auto', 'moved', 'confirmed']);
  assert.equal(nextLine(lines, 1), 0, 'goes round');
  assert.equal(nextLine(confirmLine(lines, 0), 0), null);
  assert.equal(nextLine([]), null);
});

test('keepLines: after correcting the corners the set lines stay on the same place of the photo', () => {
  const widths = [10, 10, 10, 10], before = rowCorners(40, 180), after = before.map((p, i) => (i === 0 || i === 3 ? P(p.x - 30, p.y) : p));
  const lines = moveLine(startLines(widths), widths, 1, 0.55), kept = keepLines(lines, widths, before, after);
  const middle = (corners, line) => { const [a, b] = lineEnds(corners, line.at); return (a.x + b.x) / 2; };
  near(middle(after, kept[1]), middle(before, lines[1]), 0.5);
  assert.deepEqual(states(kept), ['auto', 'moved', 'auto']);
  near(kept[0].at, kept[1].at / 2, 1e-9);
  const elsewhere = before.map(p => P(p.x + 2000, p.y));
  assert.deepEqual(keepLines(lines, widths, before, elsewhere), startLines(widths));
});

test('planRow: proportions of every volume, also in a tilted photo', () => {
  const widths = [9, 11, 12, 14, 10, 18, 11, 11], total = 96;
  for (const options of [{}, { x: 8 }, { x: -6, y: 6 }, { y: 10 }]) {
    const corners = rowCorners(total, 180, options), plan = planRow(corners, exactLines(widths, corners, options), 3000, 4000);
    near(plan.ratio, 180 / total, 0.01 * 180 / total);
    plan.spines.forEach((s, i) => {
      near(s.ratio, 180 / widths[i], 180 / widths[i] * 0.012, `${JSON.stringify(options)} volume ${i}`);
      assert.deepEqual([s.height, s.width, s.isMeasured], [800, Math.round(800 / s.ratio), true]);
    });
    plan.spines.slice(1).forEach((s, i) => assert.deepEqual([s.corners[0], s.corners[3]], [plan.spines[i].corners[1], plan.spines[i].corners[2]]));
  }
});

test('planRow: a row photographed with another lens needs its real focal length', () => {
  const widths = [30, 40, 30, 40], options = { x: 12, focal: 77 / 43.27, far: 900 }, corners = rowCorners(140, 180, options), lines = exactLines(widths, corners, options);
  const off = focal35 => Math.abs(planRow(corners, lines, 3000, 4000, focal35).ratio / (180 / 140) - 1);
  assert.ok(off(77) < 0.002, String(off(77)));
  assert.ok(off(null) > 0.01, String(off(null)));
  assert.equal(measureRow(corners, 3000, 4000, 77).ratio, planRow(corners, lines, 3000, 4000, 77).ratio);
});

test('planRow: proportions count only between lines placed by hand', () => {
  const widths = [10, 10, 10, 10, 10], corners = rowCorners(50, 180);
  let lines = moveLine(startLines(widths), widths, 0, 0.2);
  lines = confirmLine(moveLine(lines, widths, 1, 0.4), 2);
  assert.deepEqual(planRow(corners, lines, 3000, 4000).spines.map(s => s.isMeasured), [true, true, false, false, false]);
  lines = moveLine(lines, widths, 3, 0.8);
  assert.deepEqual(planRow(corners, lines, 3000, 4000).spines.map(s => s.isMeasured), [true, true, false, false, true]);
});

test('planRow: messages', () => {
  const corners = rowCorners(100, 180), lines = startLines([50, 50]);
  assert.match(planRow([corners[1], corners[0], corners[2], corners[3]], lines, 3000, 4000).error, /kolejności/);
  assert.match(measureRow(rowCorners(100, 180, { x: 20 }), 3000, 4000).error, /pod kątem/);
  assert.match(planRow(rowCorners(180, 60), lines, 3000, 4000).error, /na boku/);
  assert.match(planRow(rowCorners(20, 180), [{ at: 0.1, state: 'moved' }], 3000, 4000).error, /za wąski/);
  assert.ok(!planRow(rowCorners(240, 180, { size: [4000, 3000] }), startLines(Array(12).fill(20)), 4000, 3000).error, 'a row wider than high is fine');
});

test('rowReport: corners too far out spoil only the first and the last volume', () => {
  const widths = [11, 12, 11, 13, 11], options = { x: 4 }, corners = rowCorners(58, 180, options, 0.8);
  const volumes = widths.map((spineMm, i) => volume(i + 1, { spineMm })), series = { id: 's', ...ruler(180) };
  const report = rowReport({ series, volumes, ...planRow(corners, exactLines(widths, corners, options), 3000, 4000) });
  assert.deepEqual([report.inner.count, report.edge.count], [3, 2]);
  near(report.inner.diffMm, 0, 0.15);
  near(report.edge.diffMm, 0.8, 0.2);
  near(report.whole.diffMm, 1.6, 0.6);
  near(report.photoHeightMm, 180, 2);
  assert.deepEqual(report.rows.map(r => r.place), ['edge', 'inner', 'inner', 'inner', 'edge']);
  const shelf = rowReport({ series, volumes, setup: { variant: 'shelf', seamLeft: false, seamRight: true }, ...planRow(corners, exactLines(widths, corners, options), 3000, 4000) });
  assert.deepEqual([shelf.rows[4].place, shelf.edge.count, shelf.seam.count, shelf.setup.variant], ['seam', 1, 1, 'shelf']);
});

test('rowReport: confirmed lines are counted apart, and moving them later shows how wrong they were', () => {
  // The database says 10, 10, 10, 10, but the third volume is really 1 mm thicker.
  const real = [10, 10, 11, 10], stored = [10, 10, 10, 10], corners = rowCorners(41, 180), volumes = stored.map((spineMm, i) => volume(i + 1, { spineMm }));
  const report = lines => rowReport({ series: { id: 's', ...ruler(180) }, volumes, lines, ...planRow(corners, lines, 3000, 4000) });
  let lines = [0, 1, 2].reduce(confirmLine, startLines(stored));
  const first = report(lines);
  assert.deepEqual([first.confirmed.count, first.inner.count, first.edge.count, first.refined.count], [4, 0, 0, 0]);
  assert.ok(Math.abs(first.confirmed.diffMm) < 0.4, 'looks good although the lines are wrong');
  exactLines(real, corners).forEach((line, i) => { lines = moveLine(moveLine(lines, stored, i, line.at + 0.01), stored, i, line.at); });
  const second = report(lines);
  assert.deepEqual([second.confirmed.count, second.refined.count], [0, 3]);
  near(second.refined.maxMm, 0.5, 0.02);
  near(second.rows[2].diffMm, 1, 0.1);
  assert.ok(keepLines(lines, stored, corners, corners.map(p => P(p.x + 1, p.y))).every(l => !('fittedAt' in l)), 'other corners: the old place means nothing');
});

test('rowReport: what was not measured is not counted', () => {
  const widths = [10, 10, 10, 10], corners = rowCorners(40, 180);
  const volumes = widths.map((spineMm, i) => volume(i + 1, { spineMm: i === 2 ? null : spineMm }));
  const plan = planRow(corners, exactLines(widths, corners), 3000, 4000), rounded = { id: 's', heightMm: 190, sources: { heightMm: 'bn' } };
  const blind = rowReport({ series: rounded, volumes, ...plan });
  assert.deepEqual([blind.heightMm, blind.inner, blind.whole.photoMm, blind.rows[0].photoMm], [null, { count: 0, diffMm: null }, null, null]);
  assert.deepEqual(blind.refined, { count: 0, meanMm: null, maxMm: null });
  assert.ok(blind.rows[0].ratio > 17);
  const other = rowReport({ series: rounded, volumes, seriesVolumes: [...volumes, volume(9, ruler(180))], ...plan });
  assert.deepEqual([other.heightMm, other.inner.count, other.rows[2].diffMm, other.whole.storedMm], [180, 1, null, null]);
  const untouched = rowReport({ series: { id: 's', ...ruler(180) }, volumes, ...planRow(corners, startLines(widths), 3000, 4000) });
  assert.deepEqual([untouched.inner.count, untouched.edge.count, untouched.photoHeightMm], [0, 0, null]);
});

test('rowReport: a height typed into the report gives millimetres, but never replaces one from a ruler', () => {
  const corners = rowCorners(40, 200), widths = [15, 25], volumes = widths.map((spineMm, i) => volume(i + 1, { spineMm }));
  const lines = exactLines(widths, corners), plan = planRow(corners, lines, 3000, 4000), rounded = { id: 's', heightMm: 210, sources: { heightMm: 'bn' } };
  const empty = rowReport({ series: rounded, volumes, lines, ...plan });
  assert.deepEqual([empty.heightMm, empty.isTyped, empty.whole.photoMm], [null, false, null]);
  const typed = rowReport({ series: rounded, volumes, lines, ...plan, typedHeightMm: 200 });
  assert.deepEqual([typed.heightMm, typed.isTyped], [200, true]);
  near(typed.whole.photoMm, 40, 0.1); near(typed.rows[1].photoMm, 25, 0.1);
  const measured = rowReport({ series: { id: 's', ...ruler(190) }, volumes, lines, ...plan, typedHeightMm: 200 });
  assert.deepEqual([measured.heightMm, measured.isTyped], [190, false]);
});

test('rowReport: every thickness from the database is compared, with its meaning', () => {
  const widths = [10, 12, 11], corners = rowCorners(33, 180), sources = ['manual', 'estimate', 'photo'];
  const volumes = widths.map((spineMm, i) => volume(i + 1, { spineMm, sources: { spineMm: sources[i] }, ...(i === 2 && { spineMmBasis: 'shelf' }) }));
  const report = rowReport({ series: { id: 's', ...ruler(180) }, volumes, ...planRow(corners, exactLines(widths, corners), 3000, 4000) });
  assert.deepEqual(report.rows.map(r => [r.storedMm, r.basis]), [[10, 'spine'], [12, 'spine'], [11, 'shelf']]);
  assert.deepEqual([report.whole.storedMm, report.inner.count, report.edge.count], [33, 1, 2]);
});

test('rowReport: the width from a tape measure is only compared with the photo', () => {
  const widths = [20, 20], corners = rowCorners(40, 200), volumes = widths.map((spineMm, i) => volume(i + 1, { spineMm }));
  const report = values => rowReport({ series: { id: 's' }, volumes, ...planRow(corners, exactLines(widths, corners), 3000, 4000), ...values });
  assert.equal(report({ typedHeightMm: 200 }).tape, null);
  const { tape, whole, rows } = report({ typedHeightMm: 200, typedWidthMm: 38 });
  assert.equal(tape.mm, 38); near(tape.diffMm, 2, 0.1); near(tape.percent, 2 / 38 * 100, 0.3);
  assert.deepEqual([whole, rows], [report({ typedHeightMm: 200 }).whole, report({ typedHeightMm: 200 }).rows]);
  assert.deepEqual(report({ typedWidthMm: 38 }).tape, { mm: 38, diffMm: null, percent: null }, 'without the height there are no millimetres');
});
