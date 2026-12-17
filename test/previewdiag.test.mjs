import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraRows, counterText, createCounter, detectorText, photoText } from '../js/previewdiag.js';

test('createCounter: codes, errors, time and an attempt without an answer', async () => {
  let time = 0;
  const counter = createCounter(() => time);
  assert.equal(counterText(counter), 'jeszcze nie próbowano');
  assert.deepEqual(await counter.run(async () => { time += 30; return []; }), []);
  await counter.run(async () => { time += 50; return [{ rawValue: '9788365229939' }]; });
  await assert.rejects(counter.run(async () => { time += 10; throw new TypeError('service'); }), /service/);
  assert.equal(counterText(counter), 'kod 1 z 3 prób · błędy: 1 · śr. 30 ms · ostatni kod: 9788365229939 · ostatni błąd: TypeError: service');
  counter.run(() => new Promise(() => {}));
  assert.match(counterText(counter), /próba w toku/);
});

test('detectorText: missing, empty, failing and working', async () => {
  const fake = getSupportedFormats => class { static getSupportedFormats = getSupportedFormats; };
  assert.match(await detectorText(undefined), /brak/);
  assert.match(await detectorText(fake(async () => [])), /formaty: żadne/);
  assert.match(await detectorText(fake(async () => { throw new Error('no service'); })), /błąd: Error: no service/);
  assert.match(await detectorText(fake(async () => ['ean_13', 'qr_code'])), /ean_13, qr_code/);
});

test('cameraRows: full answer and a browser that says nothing', () => {
  const rows = Object.fromEntries(cameraRows({
    width: 1440, height: 2560, label: 'camera2 0, facing back', cameras: ['a', 'b'],
    settings: { focusMode: 'manual', focusDistance: 0.123, zoom: 1 },
    capabilities: { focusMode: ['manual', 'continuous'], focusDistance: { min: 0.1, max: 5 }, zoom: { min: 1, max: 8 }, width: { max: 4000 }, height: { max: 3000 } },
  }));
  assert.equal(rows['Obraz'], '1440 × 2560 px, ramka 648 px, kamera do 4000 × 3000');
  assert.equal(rows['Ostrość'], 'manual, możliwe: manual, continuous, odległość: 0.12 (od 0.1 do 5)');
  assert.equal(rows['Zoom'], '1 (od 1 do 8)');
  const empty = Object.fromEntries(cameraRows({ width: 0, height: 0, label: '' }));
  assert.match(empty['Obraz'], /nie ma obrazu/);
  assert.match(empty['Ostrość'], /nie podaje/);
});

test('photoText', () => {
  assert.equal(photoText({ isbn: '9788380012080', width: 3000, height: 4000, tries: 3, time: 212.4, error: null }), '3000 × 4000 px · kod: 9788380012080 · wycinki: 3 · 212 ms');
  assert.match(photoText({ isbn: null, width: 0, height: 0, tries: 0, time: 5, error: new Error('x') }), /nie otworzyło · kodu nie znaleziono.*błąd: Error: x/);
});
