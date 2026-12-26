import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidQuad, measure, project, squareToQuad, usableFocal } from '../js/homography.js';

const near = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} != ${expected}`);
const P = (x, y) => ({ x, y });

/**
 * Photo of a rectangle `w` x `h` mm lying `far` mm from the camera, turned by the angles (degrees) around the x, y and z axis and moved.
 * `focal` is in parts of the diagonal, like in js/homography.js.
 */
function photograph({ w, h, far = 260, x = 0, y = 0, z = 0, dx = 0, dy = 0, focal = 0.6, size = [3000, 4000] }) {
  const f = focal * Math.hypot(...size), [ax, ay, az] = [x, y, z].map(d => d * Math.PI / 180);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([px, py]) => {
    let [X, Y, Z] = [px * Math.cos(az) - py * Math.sin(az), px * Math.sin(az) + py * Math.cos(az), 0];
    [Y, Z] = [Y * Math.cos(ax) - Z * Math.sin(ax), Y * Math.sin(ax) + Z * Math.cos(ax)];
    [X, Z] = [X * Math.cos(ay) + Z * Math.sin(ay), -X * Math.sin(ay) + Z * Math.cos(ay)];
    return P(size[0] / 2 + f * (X + dx) / (Z + far), size[1] / 2 + f * (Y + dy) / (Z + far));
  });
}

test('isValidQuad: order, crossing, lines, size', () => {
  const good = [P(0, 0), P(100, 0), P(100, 400), P(0, 400)];
  assert.ok(isValidQuad(good));
  assert.ok(!isValidQuad([good[1], good[0], good[2], good[3]]), 'crossed');
  assert.ok(!isValidQuad([...good].reverse()), 'mirrored');
  assert.ok(!isValidQuad([P(0, 0), P(100, 0), P(200, 0), P(0, 400)]), 'three on one line');
  assert.ok(!isValidQuad([P(0, 0), P(100, 0), P(20, 100), P(0, 400)]), 'not convex');
  assert.ok(!isValidQuad([P(0, 0), P(4, 0), P(4, 400), P(0, 400)]), 'too narrow');
  assert.ok(!isValidQuad(good.map(() => P(5, 5))), 'one point');
});

test('squareToQuad: corners, a plain rectangle, and a point inside under perspective', () => {
  const quad = photograph({ w: 130, h: 190, x: 14, y: -9, z: 5, dx: 20 });
  const matrix = squareToQuad(quad);
  for (const [i, [u, v]] of [[0, 0], [1, 0], [1, 1], [0, 1]].entries()) {
    const point = project(matrix, u, v);
    near(point.x, quad[i].x, 1e-6); near(point.y, quad[i].y, 1e-6);
  }
  const flat = project(squareToQuad([P(10, 20), P(110, 20), P(110, 420), P(10, 420)]), 0.25, 0.5);
  assert.deepEqual([flat.x, flat.y], [35, 220]);
  // The middle of the real rectangle is where the diagonals cross, not the mean of the corners.
  const [a, b, c, d] = quad, centre = project(matrix, 0.5, 0.5);
  const off = (p, q) => Math.abs((q.x - p.x) * (centre.y - p.y) - (q.y - p.y) * (centre.x - p.x)) / Math.hypot(q.x - p.x, q.y - p.y);
  near(off(a, c), 0, 1e-6); near(off(b, d), 0, 1e-6);
});

test('measure: a spine tilted along its length, turned in the photo and off the centre', () => {
  for (const x of [0, 5, 10, 15, 20]) {
    const { ratio, tilt } = measure(photograph({ w: 11, h: 190, x, z: 8, dx: 15, dy: -10 }), 3000, 4000);
    near(ratio, 190 / 11, 190 / 11 * 0.012, `${x} degrees:`);
    near(tilt, x, 2, 'tilt');
  }
  near(measure(photograph({ w: 11, h: 190, x: 15, focal: 0.75 }), 3000, 4000).ratio, 190 / 11, 190 / 11 * 0.02, 'another lens');
});

test('measure: thick and wide shapes use the whole perspective', () => {
  for (const [w, h] of [[50, 190], [130, 190], [190, 130]]) for (const angles of [{ x: 12 }, { y: 12 }, { x: 9, y: -9 }]) {
    near(measure(photograph({ w, h, far: 320, ...angles }), 3000, 4000).ratio, h / w, h / w * 0.01, JSON.stringify(angles));
  }
});

test('measure: the real focal length of the photo corrects a tilted one, a missing or impossible one means 26 mm', () => {
  const ratio = 190 / 130, off = (corners, focal35) => Math.abs(measure(corners, 3000, 4000, focal35).ratio / ratio - 1);
  for (const focal35 of [13, 23, 52, 77]) {
    const corners = photograph({ w: 130, h: 190, far: 320, x: 12, focal: focal35 / 43.27 });
    assert.ok(off(corners, focal35) < 0.002, `${focal35} mm: ${off(corners, focal35)}`);
    assert.ok(off(corners, focal35) < off(corners), `${focal35} mm is better than the assumed one`);
  }
  const corners = photograph({ w: 130, h: 190, far: 320, x: 12 }), assumed = measure(corners, 3000, 4000).ratio;
  for (const focal35 of [null, undefined, 0, 5, 1200, NaN]) assert.equal(measure(corners, 3000, 4000, focal35).ratio, assumed, String(focal35));
  assert.deepEqual([usableFocal(23), usableFocal(null), usableFocal(1200)], [23, null, null]);
});

test('measure: a corner misplaced by 3 pixels changes a thin spine by no more than its share of the width', () => {
  const straight = photograph({ w: 11, h: 190 }), width = straight[1].x - straight[0].x;
  for (let i = 0; i < 4; i++) for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3]]) {
    const moved = straight.map((p, k) => (k === i ? P(p.x + dx, p.y + dy) : p));
    const { ratio, tilt } = measure(moved, 3000, 4000);
    near(ratio / (190 / 11), 1, 1.7 / width * 1.2, `corner ${i}`);
    assert.ok(tilt < 2, `false tilt ${tilt}`);
  }
});
