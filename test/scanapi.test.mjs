import test from 'node:test';
import assert from 'node:assert/strict';
import { createScanApi } from '../js/scanapi.js';

const VOL = '9788365229939';
const never = new AbortController().signal;
const photo = new Blob(['x'], { type: 'image/jpeg' });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

/** `answers`: responses, errors to throw, or functions of the fetch options, one per request. */
function setup(answers, { getToken, timeouts } = {}) {
  const calls = [], refreshes = [];
  const api = createScanApi({
    getToken: getToken ?? (async force => { refreshes.push(force); return force ? 'fresh' : 'old'; }),
    ...(timeouts && { timeouts }),
    fetchImpl: async (url, options) => {
      calls.push({ url, ...options });
      const answer = answers.shift();
      if (answer instanceof Error) throw answer;
      return typeof answer === 'function' ? answer(options) : answer;
    },
  });
  return { api, calls, refreshes };
}
const fails = (promise, code) => assert.rejects(promise, error => { assert.equal(error.code, code); return true; });
const hang = ({ signal }) => new Promise((_, reject) => { signal.addEventListener('abort', () => reject(signal.reason)); });

test('scan sends the photo with the token and returns the checked answer', async () => {
  const { api, calls } = setup([json({ title: ' L ', isbns: [VOL, 'x'] })]);
  const answer = await api.scan(photo, never);
  assert.deepEqual([answer.title, answer.isbns], ['L', [VOL]]);
  assert.match(calls[0].url, /^https:\/\/[^/]+\.workers\.dev\/scan$/);
  assert.equal(calls[0].body, photo);
  assert.deepEqual(calls[0].headers, { Authorization: 'Bearer old', 'Content-Type': 'image/jpeg' });
});

test('lookup sends the numbers and the hint', async () => {
  const { api, calls } = setup([json({ chosen: null, results: [] })]);
  assert.deepEqual(await api.lookup([VOL], null, never), { chosen: null, results: [] });
  assert.deepEqual(JSON.parse(calls[0].body), { isbns: [VOL], barcodeIsbn: null });
});

test('401: one retry with a refreshed token, then an error', async () => {
  const ok = setup([json({}, 401), json({ isbns: [] })]);
  await ok.api.scan(photo, never);
  assert.deepEqual([ok.refreshes, ok.calls.map(c => c.headers.Authorization)], [[false, true], ['Bearer old', 'Bearer fresh']]);
  const bad = setup([json({}, 401), json({}, 401)]);
  await fails(bad.api.scan(photo, never), 401);
  assert.equal(bad.calls.length, 2);
});

test('other statuses fail at once', async () => {
  for (const status of [403, 413, 415, 500, 502]) {
    const { api, calls } = setup([json({}, status)]);
    await fails(api.scan(photo, never), status);
    assert.equal(calls.length, 1);
  }
});

test('token: no network and a lost session are different errors, and nothing is sent', async () => {
  for (const [error, code] of [[{ code: 'auth/network-request-failed' }, 'offline'], [new TypeError('null user'), 401]]) {
    const { api, calls } = setup([], { getToken: async () => { throw error; } });
    await fails(api.scan(photo, never), code);
    assert.equal(calls.length, 0);
  }
});

test('offline, not JSON, unknown shape', async () => {
  await fails(setup([new TypeError('Failed to fetch')]).api.scan(photo, never), 'offline');
  await fails(setup([new Response('<html>')]).api.scan(photo, never), 'answer');
  await fails(setup([json([])]).api.lookup([VOL], null, never), 'answer');
});

test('timeout is an error, cancelling is not a ScanError', async () => {
  // AbortSignal.timeout does not keep Node running by itself.
  const alive = setInterval(() => {}, 1000);
  try {
    await fails(setup([hang], { timeouts: { scan: 10 } }).api.scan(photo, never), 'timeout');
    const controller = new AbortController();
    const pending = setup([hang]).api.scan(photo, controller.signal);
    setTimeout(() => controller.abort(), 5);
    await assert.rejects(pending, { name: 'AbortError' });
  } finally { clearInterval(alive); }
});

test('images: a form with named files, the dry run, addresses of every photo', async () => {
  const ID = 'AbCdEfGhIj0123456789', entry = { id: 'e1', kind: 'spine', volumeId: ID, blob: new Blob(['x'], { type: 'image/webp' }) };
  const url = `https://biblioteczka-obrazy.github.io/obrazy/spines/${ID}-0123456789ab.webp`;
  const { api, calls } = setup([json({ files: [{ name: `spine.${ID}`, url }] }), json({ files: [] }), json({ error: 'storage busy', retryAfter: 30 }, 429)]);
  assert.deepEqual([...await api.images([entry], { dry: true }, never)], [['e1', url]]);
  assert.match(calls[0].url, /\/images\?dry=1$/);
  assert.deepEqual(calls[0].headers, { Authorization: 'Bearer old' }, 'the browser adds the type with the boundary');
  assert.deepEqual([...calls[0].body.keys()], [`spine.${ID}`]);
  await fails(api.images([entry], { dry: false }, never), 'answer');
  assert.match(calls[1].url, /\/images$/);
  await assert.rejects(api.images([entry], { dry: false }, never), { code: 429, details: { error: 'storage busy', retryAfter: 30 } });
});

test('Open Library: no token, every bad status is its failure, not a Worker message', async () => {
  const { api, calls } = setup([json({ [`ISBN:${VOL}`]: { details: { title: 'Lorem, Vol. 2' } } })]);
  const [book] = await api.openLibrary([VOL], never);
  assert.deepEqual([book.title, book.volume, calls[0].headers], ['Lorem', 2, undefined]);
  assert.match(calls[0].url, /^https:\/\/openlibrary\.org\//);
  await assert.rejects(setup([json({}, 500)]).api.openLibrary([VOL], never), { code: 502, message: /Open Library/ });
  await fails(setup([json([])]).api.openLibrary([VOL], never), 'answer');
});

test('series asks for portions until the last one and puts them together', async () => {
  const record = (volume, pages) => ({ volume, pages, year: 2020, isbns: [] });
  const { api, calls } = setup([json({ records: [record(2, 5)], next: '1000' }), json({ records: [record(1, 7), record(2, 6)], next: null }), json({ records: [], next: '5' }), json({}, 502)]);
  const answer = await api.series(VOL, never);
  assert.deepEqual([answer.truncated, answer.volumes.map(v => [v.volume, v.pages, v.otherPages])], [false, [[1, 7, []], [2, 5, [6]]]]);
  assert.match(calls[0].url, /\/series$/);
  assert.deepEqual(calls.map(c => JSON.parse(c.body)), [{ isbn: VOL }, { isbn: VOL, since: '1000' }]);
  await fails(api.series(VOL, never), 502); // a missing portion would hide that an ISBN is shared
});

test('series: an endless answer is cut', async () => {
  const { api, calls } = setup(Array.from({ length: 20 }, () => json({ records: [], next: '5' })));
  assert.deepEqual(await api.series(VOL, never), { volumes: [], truncated: true });
  assert.equal(calls.length, 10);
});
