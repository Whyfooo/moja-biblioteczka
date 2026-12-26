import test from 'node:test';
import assert from 'node:assert/strict';
import { factsOfFile, photoWarnings, readPhotoFacts } from '../js/exif.js';

/** Header of an invented JPEG. `main` and `exif` are [tag, type, value], `size` is [width, height] of the picture or null. */
function jpeg({ main = [], exif = [], size = [4000, 3000], little = true, before = [] } = {}) {
  const tiff = [], put = (at, bytes, value) => { for (let i = 0; i < bytes; i++) tiff[at + (little ? i : bytes - 1 - i)] = (value >>> (8 * i)) & 255; };
  let free = 0;
  const directory = (at, entries) => {
    put(at, 2, entries.length);
    entries.forEach(([tag, type, value], i) => {
      const entry = at + 2 + i * 12;
      put(entry, 2, tag); put(entry + 2, 2, type); put(entry + 4, 4, type === 2 ? value.length + 1 : 1); put(entry + 8, 4, 0);
      if (type === 3) put(entry + 8, 2, value);
      else if (type === 4) put(entry + 8, 4, value);
      else if (type === 5) { put(entry + 8, 4, free); put(free, 4, value[0]); put(free + 4, 4, value[1]); free += 8; }
      else { const at2 = value.length < 4 ? entry + 8 : free; if (at2 === free) { put(entry + 8, 4, free); free += value.length + 1; } [...value, '\0'].forEach((c, k) => { tiff[at2 + k] = c.charCodeAt(0); }); }
    });
  };
  const mainAt = 8, exifAt = mainAt + 6 + (main.length + 1) * 12;
  free = exifAt + 6 + exif.length * 12;
  const mark = little ? 0x49 : 0x4d; tiff[0] = tiff[1] = mark; put(2, 2, 42); put(4, 4, mainAt);
  directory(mainAt, [...main, [0x8769, 4, exifAt]]); directory(exifAt, exif);
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...Array.from(tiff, b => b ?? 0)], segment = (marker, body) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const frame = size ? segment(0xc0, [8, size[1] >> 8, size[1] & 255, size[0] >> 8, size[0] & 255, 3]) : [];
  return new Uint8Array([0xff, 0xd8, ...before.flatMap(([m, body]) => segment(m, body)), ...segment(0xe1, app1), ...frame, 0xff, 0xda]).buffer;
}
const CAMERA = [[0x920a, 5, [54, 10]], [0xa002, 4, 4000], [0xa003, 4, 3000], [0xa405, 3, 26]];
const codes = facts => photoWarnings(facts).map(w => w.code);
const facts = values => ({ width: 4000, height: 3000, savedWidth: 4000, savedHeight: 3000, focal: 5.4, focal35: 26, software: null, ...values });

test('readPhotoFacts: both byte orders, other segments before EXIF', () => {
  for (const little of [true, false]) {
    const read = readPhotoFacts(jpeg({ main: [[0x0131, 2, 'S918BXXU3BWK5']], exif: CAMERA, little, before: [[0xe0, [74, 70, 73, 70, 0]], [0xc4, [0, 0, 0]]] }));
    assert.deepEqual(read, { width: 4000, height: 3000, savedWidth: 4000, savedHeight: 3000, focal: 5.4, focal35: 26, software: 'S918BXXU3BWK5' });
  }
  assert.equal(readPhotoFacts(jpeg({ main: [[0x0131, 2, 'abc']] })).software, 'abc', 'a short text lies inside the entry');
});

test('readPhotoFacts: other formats, cut and damaged files give nulls, never an error', () => {
  const nothing = { width: null, height: null, savedWidth: null, savedHeight: null, focal: null, focal35: null, software: null };
  for (const bytes of [[], [0xff], [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], [0xff, 0xd8, 0xff]]) assert.deepEqual(readPhotoFacts(new Uint8Array(bytes).buffer), nothing);
  const whole = new Uint8Array(jpeg({ main: [[0x0131, 2, 'GIMP 2.10.36']], exif: CAMERA }));
  for (let length = 0; length < whole.length; length++) readPhotoFacts(whole.slice(0, length).buffer);
  for (let at = 2; at < whole.length; at++) { const broken = whole.slice(); broken[at] ^= 255; readPhotoFacts(broken.buffer); }
  const noExif = readPhotoFacts(new Uint8Array([0xff, 0xd8, 0xff, 0xc2, 0, 8, 8, 0x04, 0xb0, 0x06, 0x40, 3]).buffer);
  assert.deepEqual([noExif.width, noExif.height, noExif.focal], [1600, 1200, null], 'a progressive JPEG without EXIF');
  assert.equal(readPhotoFacts(jpeg({ exif: [[0xa405, 3, 0], [0x920a, 5, [0, 0]]] })).focal, null, '0 means unknown');
});

test('factsOfFile: reads only the beginning of a big file', async () => {
  const file = new Blob([jpeg({ exif: CAMERA }), new Uint8Array(3 * 1024 * 1024)]), sizes = [];
  const slice = file.slice.bind(file); file.slice = (from, to) => { sizes.push(to - from); return slice(from, to); };
  assert.equal((await factsOfFile(file)).focal35, 26);
  assert.deepEqual(sizes, [1024 * 1024]);
  assert.equal((await factsOfFile(new Blob([]))).focal35, null);
});

test('photoWarnings: originals pass, also turned ones and those with a size rounded by the maker', () => {
  for (const [width, height] of [[4000, 3000], [4080, 3072], [4640, 3472], [4032, 3024], [8160, 6120], [6000, 4000], [4000, 2252]]) {
    assert.deepEqual(codes(facts({ width, height, savedWidth: width, savedHeight: height })), [], `${width}x${height}`);
    assert.deepEqual(codes(facts({ width, height, savedWidth: height, savedHeight: width })), []);
  }
  assert.deepEqual(codes(facts({ savedWidth: null, savedHeight: null, focal35: null })), [], 'one of the focal lengths is enough');
  assert.deepEqual(codes(facts({ software: 'HDR+ 1.0.585804401zd' })), []);
});

test('photoWarnings: no focal length, cropped, shrunk, edited', () => {
  assert.deepEqual(codes(facts({ focal: null, focal35: null })), ['focal']);
  assert.deepEqual(codes(readPhotoFacts(new ArrayBuffer(0))), ['focal']);
  assert.deepEqual(codes(facts({ width: 3100, height: 2640 })), ['cropped']);
  assert.deepEqual(codes(facts({ width: 3100, height: 2640, savedWidth: 3100, savedHeight: 2640 })), ['cropped'], 'EXIF corrected by the program');
  assert.deepEqual(codes(facts({ width: 3000, height: 3000, savedWidth: null, savedHeight: null })), ['cropped']);
  assert.deepEqual(codes(facts({ width: 2000, height: 1500 })), ['shrunk']);
  assert.deepEqual(codes(facts({ width: 2000, height: 1500, focal: null, focal35: null, software: 'Adobe Photoshop 26.1' })), ['focal', 'shrunk', 'edited']);
  assert.match(photoWarnings(facts({ width: 2640, height: 3100 }))[0].text, /4000\u00a0×\u00a03000.*3100\u00a0×\u00a02640/);
});
