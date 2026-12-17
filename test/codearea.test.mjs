import test from 'node:test';
import assert from 'node:assert/strict';
import { closerPart, cropArea, needsPrintedNumbers, photoParts, searchParts, targetReader, withCode } from '../js/codearea.js';
import { afterLookup, newDraft } from '../js/scanflow.js';

const A = '9788365229939', B = '9788380012080';

test('cropArea: in the middle, around the target, inside the picture', () => {
  assert.deepEqual(cropArea(1440, 2560), { x: 202, y: 916, width: 1037, height: 729, target: 648 });
  assert.deepEqual(cropArea(2560, 1440), { x: 762, y: 356, width: 1037, height: 729, target: 648 });
  assert.equal(cropArea(480, 640).target, 216);
});

test('targetReader: only the area reaches the detector', async () => {
  const drawn = [], canvas = { getContext: () => ({ drawImage: (...args) => drawn.push(args.slice(1)) }) };
  const seen = [], reader = targetReader({ detect: async source => { seen.push(source); return ['x']; } }, canvas);
  assert.deepEqual(await reader.detect({ videoWidth: 0 }), []);
  assert.deepEqual(await reader.detect({ videoWidth: 1440, videoHeight: 2560 }), ['x']);
  assert.deepEqual([seen, drawn], [[canvas], [[202, 916, 1037, 729, 0, 0, 1037, 729]]]);
  assert.deepEqual([canvas.width, canvas.height], [1037, 729]);
});

test('photoParts: a code of any size and place is whole in a part where it is big enough', () => {
  for (const [width, height] of [[3000, 4000], [4000, 3000], [1500, 1500], [1080, 2400]]) {
    const parts = photoParts(width, height), short = Math.min(width, height);
    assert.ok(parts.every(p => p.x >= 0 && p.y >= 0 && p.x + p.size <= width && p.y + p.size <= height));
    for (let share = 0.11; share < 0.75; share += 0.05) {
      const w = share * short, h = w * 0.7;
      for (const [cw, ch] of [[w, h], [h, w]]) for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
        const x = (width - cw) * i / 12, y = (height - ch) * j / 12;
        assert.ok(parts.some(p => w / p.size > 0.29 && p.x <= x + 1 && p.y <= y + 1 && p.x + p.size >= x + cw - 1 && p.y + p.size >= y + ch - 1), `${share} ${x} ${y}`);
      }
    }
  }
});

/** A photo with codes [{ isbn, x, y, w }]: a part shows a code that is whole and at least 29% of its width. */
const photo = (...codes) => async ({ x, y, size }, scale) => codes
  .filter(c => c.w / size > 0.29 && c.x >= x && c.y >= y && c.x + c.w <= x + size && c.y + c.w * 0.7 <= y + size)
  .map(c => ({ rawValue: c.isbn, boundingBox: { x: (c.x - x) * scale, y: (c.y - y) * scale, width: c.w * scale, height: c.w * 0.7 * scale } }));
const search = (read, options) => searchParts({ width: 3000, height: 4000, read, ...options });

test('searchParts: a small code is found and read twice', async () => {
  const { isbn, tries } = await search(photo({ isbn: A, x: 2300, y: 3400, w: 500 }));
  assert.equal(isbn, A);
  assert.ok(tries > 2 && tries < 55, String(tries));
  assert.equal((await search(photo({ isbn: A, x: 1000, y: 1700, w: 1000 }))).tries, 2); // the usual photo
});

test('searchParts: one reading, other codes and two books are not enough', async () => {
  let once = true;
  assert.equal((await search(async () => { const r = once ? [{ rawValue: A }] : []; once = false; return r; })).isbn, null);
  assert.equal((await search(async () => [{ rawValue: '5901234123457' }, { rawValue: '9788365229933' }])).isbn, null);
  assert.equal((await search(photo({ isbn: A, x: 100, y: 1500, w: 1000 }, { isbn: B, x: 1800, y: 1500, w: 1000 }))).isbn, null);
});

test('searchParts: errors, a silent detector and leaving the screen', async () => {
  const broken = await search(async () => { throw new Error('service'); });
  assert.deepEqual([broken.isbn, broken.tries, broken.error.message], [null, 3, 'service']);
  assert.equal((await search(() => new Promise(() => {}), { timeLimit: 20 })).isbn, null);
  await assert.rejects(search(async () => [], { signal: AbortSignal.abort() }), { name: 'AbortError' });
});

test('closerPart: around the code, never outside the photo', () => {
  const part = { x: 1000, y: 2000, size: 2000 };
  assert.deepEqual(closerPart({ x: 400, y: 400, width: 200, height: 140 }, part, 0.5, 3000, 4000), { x: 1660, y: 2600, size: 680 });
  assert.deepEqual(closerPart({ x: 800, y: 860, width: 200, height: 140 }, part, 0.5, 3000, 4000), { x: 2320, y: 3320, size: 680 });
});

test('the photo is read by the model only when the code did not lead to the volume', () => {
  const after = (kind, related = []) => needsPrintedNumbers(afterLookup({ chosen: kind === 'volume' ? A : null, results: [{ isbn: A, kind, series: 'X', volume: 1, related }] }, A));
  assert.equal(after('volume'), false);
  assert.equal(after('series'), true);
  assert.equal(after('shared', [{ isbn: B, series: true }]), false); // only the number is missing, the photo of the back does not have it
  assert.equal(after('none'), false); // Open Library first
  assert.equal(needsPrintedNumbers({ step: 'front', draft: newDraft({ isbn: A }) }), true);
});

test('withCode', () => {
  const scan = { title: 't', isbns: [B, A], barcodeIsbn: null };
  assert.deepEqual(withCode(scan, A), { title: 't', isbns: [A, B], barcodeIsbn: A });
  assert.equal(withCode(scan, undefined), scan);
});
