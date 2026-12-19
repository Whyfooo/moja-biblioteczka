import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrialQueue } from '../js/imagequeue.js';
import { createSender } from '../js/imagesender.js';
import { IDLE_MS } from '../js/queueflow.js';

const photo = (id, values = {}) => ({ id, kind: 'spine', volumeId: id, label: id, blob: { size: 10 }, ratio: 17, previousUrl: '', addedAt: 0, ...values });
const settle = async () => { for (let i = 0; i < 60; i++) await null; };

/** A sender with its own clock. `uploads`: functions of the batch, one per request, then every batch succeeds. */
function setup({ uploads = [], published = new Set(), trial = false, stored } = {}) {
  let clock = 0, timers = [], last = 0;
  const batches = [], views = [];
  const sender = createSender({
    queue: createTrialQueue(), trial, isPublished: async url => published.has(url), onChange: view => views.push(view),
    upload: async batch => { batches.push(batch.map(e => e.id)); await uploads.shift()?.(batch); return new Map(batch.map(e => [e.id, `u-${e.id}`])); },
    store: stored ?? (async (batch, urls) => ({ results: new Map(batch.map(e => [e.id, { url: urls.get(e.id) }])) })),
    now: () => clock, setTimer: (work, ms) => { timers.push({ id: ++last, work, at: clock + ms }); return last; },
    clearTimer: id => { timers = timers.filter(t => t.id !== id); },
  });
  return {
    sender, batches, published, timers: () => timers.length, view: () => views.at(-1), states: () => views.at(-1).entries.map(e => `${e.id}:${e.state}`),
    async wait(ms) {
      const end = clock + ms;
      for (;;) {
        const next = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        clock = next.at;
        timers = timers.filter(t => t !== next);
        next.work();
        await settle();
      }
      clock = end;
    },
  };
}
const refuse = (code, details) => () => { throw Object.assign(new Error('x'), { code, details }); };
test.before(() => { console.error = () => {}; });

test('a photo goes after a quiet minute and leaves the list when published', async () => {
  const t = setup();
  await t.sender.open();
  await t.sender.add(photo('a'));
  await t.wait(IDLE_MS - 1);
  assert.equal(t.batches.length, 0);
  await t.wait(1);
  assert.deepEqual([t.batches, t.states(), t.view().status], [[['a']], ['a:sent'], null]);
  await t.wait(60_000);
  assert.deepEqual(t.states(), ['a:sent']);
  t.published.add('u-a');
  await t.wait(20_000);
  assert.deepEqual([t.states(), t.timers()], [[], 0]);
});

test('nothing goes before signing in or after signing out; the next opening sends at once', async () => {
  const t = setup();
  await t.sender.add(photo('a'));
  await t.wait(IDLE_MS * 3);
  assert.equal(t.batches.length, 0);
  await t.sender.open();
  await settle();
  await t.wait(0);
  assert.deepEqual(t.batches, [['a']]);
  t.sender.close();
  await t.sender.add(photo('b'));
  await t.wait(IDLE_MS * 3);
  assert.equal(t.batches.length, 1);
});

test('refused token: no more attempts until the button, also after new photos', async () => {
  const t = setup({ uploads: [refuse(502, { error: 'storage refused' })] });
  await t.sender.open();
  await t.sender.add(photo('a'));
  await t.sender.send();
  assert.match(t.view().status.text, /token/);
  await t.sender.add(photo('b'));
  t.sender.online();
  await t.wait(IDLE_MS * 5);
  assert.equal(t.batches.length, 1);
  await t.sender.send();
  assert.deepEqual([t.batches.at(-1), t.view().status], [['a', 'b'], null]);
});

test('no network: goes again when it is back', async () => {
  const t = setup({ uploads: [refuse('offline')] });
  await t.sender.open();
  await t.sender.add(photo('a'));
  await t.sender.send();
  await t.wait(IDLE_MS * 5);
  assert.deepEqual([t.batches.length, t.states()], [1, ['a:queued']]);
  t.sender.online();
  await t.wait(0);
  assert.deepEqual(t.states(), ['a:sent']);
});

test('limit of GitHub: waits as long as asked, then goes by itself', async () => {
  const t = setup({ uploads: [refuse(429, { retryAfter: 300 })] });
  await t.sender.open();
  await t.sender.add(photo('a'));
  await t.sender.send();
  assert.equal(t.view().canSend, false);
  await t.sender.send();
  await t.wait(299_000);
  assert.equal(t.batches.length, 1);
  await t.wait(1000);
  assert.deepEqual(t.states(), ['a:sent']);
});

test('one bad file does not hold the rest', async () => {
  const t = setup({ uploads: [refuse(400, { error: 'not a plain WebP picture', file: 'spine.a' })] });
  await t.sender.open();
  await t.sender.add(photo('a'));
  await t.sender.add(photo('b'));
  await t.sender.send();
  assert.deepEqual([t.batches, t.states()], [[['a', 'b'], ['b']], ['a:rejected', 'b:sent']]);
  assert.equal(await t.sender.drop('a'), true);
});

test('the database fails after the commit: the whole batch is repeated', async () => {
  let fails = true;
  const t = setup({ stored: async (batch, urls) => { if (fails) { fails = false; refuse('unavailable')(); } return { results: new Map(batch.map(e => [e.id, { url: urls.get(e.id) }])) }; } });
  await t.sender.open();
  await t.sender.add(photo('a'));
  await t.sender.send();
  assert.deepEqual(t.states(), ['a:queued']);
  await t.sender.send();
  assert.deepEqual([t.batches.length, t.states()], [2, ['a:sent']]);
});

test('more than one batch, and a conflict that waits for the owner', async () => {
  const t = setup({ stored: async batch => ({ results: new Map(batch.map(e => [e.id, e.id === 'p3' && !e.previousUrl ? { conflict: 'other' } : { url: `u-${e.id}` }])) }) });
  await t.sender.open();
  for (let i = 0; i < 14; i++) await t.sender.add(photo(`p${i}`, { addedAt: i }));
  await t.sender.send();
  assert.deepEqual(t.batches.map(b => b.length), [12, 2]);
  assert.equal(t.states().filter(s => s.endsWith('conflict')).join(), 'p3:conflict');
  await t.sender.decide('p3', true);
  await t.wait(IDLE_MS);
  assert.deepEqual(t.batches.at(-1), ['p3']);
});

test('removing waits for the batch that is on its way', async () => {
  let release;
  const t = setup({ uploads: [() => new Promise(resolve => { release = resolve; })] });
  await t.sender.open();
  await t.sender.add(photo('a'));
  const sending = t.sender.send();
  await settle();
  const dropped = t.sender.drop('a');
  release();
  await sending;
  assert.equal(await dropped, false);
  assert.deepEqual(t.states(), ['a:sent']);
});

test('trial mode: accepted photos leave the queue, nothing waits for publication', async () => {
  const t = setup({ trial: true, stored: async batch => ({ results: new Map(batch.map(e => [e.id, { url: 'u' }])), planned: [{ id: 'a' }] }) });
  await t.sender.open();
  await t.sender.add(photo('a'));
  await t.sender.send();
  assert.deepEqual([t.states(), t.view().planned, t.timers()], [[], [{ id: 'a' }], 0]);
  assert.match(t.view().status.text, /próbny/);
});

test('a row is added at once and goes as one batch', async () => {
  const t = setup();
  await t.sender.open();
  await t.sender.add(photo('single'));
  await t.sender.add(['a', 'b', 'c'].map(id => photo(id, { rowId: 'r', addedAt: 1 })));
  await t.sender.send();
  assert.deepEqual(t.batches, [['single', 'a', 'b', 'c']]);
  await t.sender.add(Array.from({ length: 12 }, (_, i) => photo(`p${i}`, { rowId: 'q', addedAt: 2 })));
  await t.wait(0);
  assert.equal(t.batches[1].length, 12);
});
