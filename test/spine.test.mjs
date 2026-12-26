import test from 'node:test';
import assert from 'node:assert/strict';
import { SPINE_HEIGHT, moveCorner, planSpine, startCorners, turnCorners } from '../js/spine.js';

test('startCorners: inside the photo, proportions of the volume, never too thin to grab', () => {
  const [a, b, c] = startCorners(3000, 4000, { spineMm: 20, heightMm: 190 });
  assert.ok(Math.abs((c.y - a.y) / (b.x - a.x) - 190 / 20) < 1e-9);
  const thin = startCorners(3000, 4000, { spineMm: 3 });
  assert.equal(Math.round(thin[1].x - thin[0].x), 180);
  for (const corners of [startCorners(3000, 4000), startCorners(4000, 1000, { spineMm: 99, heightMm: 100 })]) assert.ok(corners.every(p => p.x >= 0 && p.y >= 0));
});

test('moveCorner: only one corner, kept inside', () => {
  const start = startCorners(300, 400);
  const moved = moveCorner(start, 2, 999, -5, 300, 400);
  assert.deepEqual(moved[2], { x: 300, y: 0 });
  assert.equal(moved[0], start[0]);
});

test('turnCorners: four turns give the same corners, and the first one stays top left', () => {
  const start = startCorners(300, 400, { spineMm: 20 });
  const once = turnCorners(start, 400);
  assert.ok(once[0].x < once[1].x && once[0].y < once[3].y);
  const back = turnCorners(turnCorners(turnCorners(once, 300), 400), 300);
  back.forEach((p, i) => { assert.ok(Math.abs(p.x - start[i].x) < 1e-9 && Math.abs(p.y - start[i].y) < 1e-9); });
});

test('planSpine: size of the picture and messages', () => {
  const box = (w, h) => [{ x: 1000, y: 500 }, { x: 1000 + w, y: 500 }, { x: 1000 + w, y: 500 + h }, { x: 1000, y: 500 + h }];
  assert.deepEqual(planSpine(box(200, 3200), 3000, 4000), { ratio: 16, width: 50, height: SPINE_HEIGHT });
  assert.match(planSpine(box(3000, 200), 5000, 4000).error, /Obróć/);
  assert.match(planSpine(box(3, 3000), 3000, 4000).error, /kolejności/);
  assert.match(planSpine(box(30, 3000), 3000, 4000).error, /za wąski/);
  const tilted = box(400, 3000); tilted[0].x += 100; tilted[1].x -= 100;
  assert.match(planSpine(tilted, 3000, 4000).error, /pod kątem/);
  const slightly = box(400, 3000); slightly[0].x += 20; slightly[1].x -= 20;
  assert.notEqual(planSpine(slightly, 3000, 4000, 77).ratio, planSpine(slightly, 3000, 4000).ratio, 'the focal length is used');
});
