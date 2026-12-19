import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BATCH_FILES, IDLE_MS, LATE_MS, addEntry, applySent, fieldsToRemove, nextBatch, planImage, readStored, rejectEntry, resolveConflict, sendFailure, summary, timeToSend,
} from '../js/queueflow.js';

const photo = (id, volumeId = id, values = {}) => ({ id, kind: 'spine', volumeId, label: id, blob: { size: 10_000 }, ratio: 17, previousUrl: '', addedAt: 0, ...values });
const queue = (...photos) => photos.reduce(addEntry, []);

test('addEntry: a newer photo of the same volume replaces the waiting one and keeps "było"', () => {
  const entries = queue(photo('a', 'v1', { previousUrl: 'old' }), photo('b', 'v2'), photo('c', 'v1', { previousUrl: 'blob' }));
  assert.deepEqual(entries.map(e => [e.id, e.state, e.previousUrl]), [['b', 'queued', ''], ['c', 'queued', 'old']]);
  assert.equal(queue(photo('a', 'v1'), photo('b', 'v1', { kind: 'cover' })).length, 2, 'a cover is another picture');
});

test('addEntry: over a sent photo the new one expects what the owner saw', () => {
  const sent = applySent(queue(photo('a', 'v1')), [], new Map([['a', { url: 'u1' }]]), 5);
  const entries = addEntry(sent, photo('b', 'v1', { previousUrl: 'u1' }));
  assert.deepEqual(entries.map(e => [e.id, e.state, e.previousUrl, e.url]), [['b', 'queued', 'u1', null]]);
});

test('nextBatch: oldest first, limits of count and size, only waiting photos', () => {
  const many = queue(...Array.from({ length: 15 }, (_, i) => photo(`p${i}`, undefined, { volumeId: `v${i}`, addedAt: 100 - i })));
  assert.equal(nextBatch(many).length, BATCH_FILES);
  assert.equal(nextBatch(many)[0].id, 'p14');
  const big = { blob: { size: 1_000_000 } };
  assert.deepEqual(nextBatch(queue(photo('a', 'a', big), photo('b', 'b', big))).map(e => e.id), ['a']);
  assert.deepEqual(nextBatch(queue(photo('a', 'a', { blob: { size: 9e9 } }))).map(e => e.id), ['a'], 'never stuck');
  assert.deepEqual(nextBatch([{ ...photo('a'), state: 'sent' }, { ...photo('b'), state: 'conflict' }]), []);
});

test('nextBatch: a row goes in one request, never split, also next to single photos', () => {
  const row = (rowId, count, addedAt) => Array.from({ length: count }, (_, i) => photo(`${rowId}${i}`, undefined, { volumeId: `${rowId}${i}`, rowId, addedAt }));
  const entries = queue(photo('x', 'x', { addedAt: 1 }), photo('y', 'y', { addedAt: 2 }), ...row('r', 12, 3), ...row('s', 5, 4), photo('z', 'z', { addedAt: 5 }));
  const first = nextBatch(entries), rest = entries.filter(e => !first.includes(e)), second = nextBatch(rest), third = nextBatch(rest.filter(e => !second.includes(e)));
  assert.deepEqual(first.map(e => e.id), ['x', 'y']);
  assert.ok(second.length === 12 && second.every(e => e.rowId === 'r'));
  assert.deepEqual(third.map(e => e.id), ['s0', 's1', 's2', 's3', 's4', 'z']);
});

test('planImage: a photo that measured nothing stores no proportions and removes the old ones', () => {
  assert.deepEqual(planImage({ spineMm: 11 }, photo('a', 'a', { ratio: null }), 'new').update, { spineUrl: 'new' });
  assert.deepEqual(planImage({ spineUrl: '', spineRatio: 16 }, photo('a', 'a', { ratio: null }), 'new').update, { spineUrl: 'new', spineRatio: null, spineRatioFrom: null });
});

test('planImage: the source of the proportions is stored with them', () => {
  const from = values => planImage({}, photo('a', 'a', values), 'new').update.spineRatioFrom;
  assert.equal(from({}), 'single', 'also photos that were in the queue before this field existed');
  assert.equal(from({ rowId: 'r' }), 'row');
});

test('timeToSend: a full batch, a quiet minute, the button, and a limit of GitHub', () => {
  assert.equal(timeToSend([], 0), null);
  const one = queue(photo('a', 'a', { addedAt: 1000 }));
  assert.equal(timeToSend(one, 1000), IDLE_MS);
  assert.equal(timeToSend(one, 1000 + IDLE_MS), 0);
  assert.equal(timeToSend(one, 1000, { forced: true }), 0);
  assert.equal(timeToSend(one, 1000, { forced: true, notBefore: 31_000 }), 30_000);
  const full = queue(...Array.from({ length: BATCH_FILES }, (_, i) => photo(`p${i}`, `v${i}`, { addedAt: 1000 })));
  assert.equal(timeToSend(full, 1000), 0);
});

test('applySent: stored, changed in the meantime, deleted, and others untouched', () => {
  const entries = queue(photo('a'), photo('b'), photo('c'), photo('d'));
  const after = applySent(entries, entries.slice(0, 3), new Map([['a', { url: 'ua' }], ['b', { conflict: 'other' }], ['c', { gone: true }]]), 50);
  assert.deepEqual(after.map(e => [e.id, e.state, e.url, e.sentAt, e.currentUrl, Boolean(e.blob)]), [
    ['a', 'sent', 'ua', 50, null, false], ['b', 'conflict', null, null, 'other', true], ['d', 'queued', null, null, null, true],
  ]);
});

test('applySent: a photo replaced while it was being sent does not cause a false conflict', () => {
  const before = queue(photo('a', 'v1')), batch = nextBatch(before);
  const after = applySent(addEntry(before, photo('b', 'v1')), batch, new Map([['a', { url: 'ua' }]]), 50);
  assert.deepEqual(after.map(e => [e.id, e.state, e.previousUrl]), [['b', 'queued', 'ua']]);
});

test('resolveConflict: send over the current picture, or drop', () => {
  const entries = [{ ...photo('a'), state: 'conflict', currentUrl: 'other' }, { ...photo('b'), state: 'queued' }];
  const [kept] = resolveConflict(entries, 'a', true, 70);
  assert.deepEqual([kept.state, kept.previousUrl, kept.currentUrl, kept.addedAt], ['queued', 'other', null, 70]);
  assert.deepEqual(resolveConflict(entries, 'a', false, 70).map(e => e.id), ['b']);
  assert.deepEqual(resolveConflict(entries, 'b', false, 70), entries, 'only conflicts');
});

test('summary: counts and a late publication', () => {
  const entries = [photo('a'), photo('b'), photo('c')].map((e, i) => ({ ...e, state: ['queued', 'sent', 'conflict'][i], sentAt: 0 }));
  assert.deepEqual(summary(entries, LATE_MS), { queued: 1, sent: 1, conflict: 1, rejected: 0, late: false });
  assert.equal(summary(entries, LATE_MS + 1).late, true);
});

test('addEntry: the older photo was sent while the new one was being prepared', () => {
  const sent = applySent(queue(photo('a', 'v1', { previousUrl: 'old' })), [], new Map([['a', { url: 'ua' }]]), 5);
  assert.equal(addEntry(sent, photo('b', 'v1', { previousUrl: 'old' }))[0].previousUrl, 'ua');
  assert.equal(addEntry(sent, photo('b', 'v1', { previousUrl: 'other' }))[0].previousUrl, 'other', 'somebody changed it: let the transaction see it');
});

test('rejectEntry: the bad photo no longer holds the others', () => {
  const entries = rejectEntry(queue(photo('a'), photo('b')), 'a');
  assert.deepEqual(nextBatch(entries).map(e => e.id), ['b']);
  assert.equal(summary(entries, 0).rejected, 1);
});

const ID = 'AbCdEfGhIj0123456789', PAGES = 'https://biblioteczka-obrazy.github.io/obrazy/';
test('readStored: every photo needs its own address', () => {
  const batch = [photo('a', ID), photo('b', ID, { kind: 'cover' })];
  const files = [{ name: `cover.${ID}`, url: `${PAGES}covers/${ID}-0123456789ab.webp` }, { name: `spine.${ID}`, url: `${PAGES}spines/${ID}-0123456789ab.webp` }];
  assert.deepEqual([...readStored({ files }, batch)], [['a', files[1].url], ['b', files[0].url]]);
  for (const bad of [null, {}, { files: [null] }, { files: [files[0]] }, { files: [files[0], { ...files[1], url: files[0].url }] }]) assert.equal(readStored(bad, batch), null);
});

test('planImage: only the picture the owner saw is replaced', () => {
  const entry = photo('a', ID, { previousUrl: 'old' });
  assert.deepEqual(planImage({ spineUrl: 'old' }, entry, 'new'), { update: { spineUrl: 'new', spineRatio: 17, spineRatioFrom: 'single' }, result: { url: 'new' } });
  assert.deepEqual(planImage({ spineUrl: 'new' }, entry, 'new'), { update: null, result: { url: 'new' } }, 'lost answer');
  assert.deepEqual(planImage({ spineUrl: 'other' }, entry, 'new'), { update: null, result: { conflict: 'other' } });
  assert.deepEqual(planImage({}, entry, 'new'), { update: null, result: { conflict: '' } }, 'removed in the meantime');
  assert.deepEqual(planImage(null, entry, 'new'), { update: null, result: { gone: true } });
  assert.deepEqual(planImage({ coverUrl: '' }, { ...entry, kind: 'cover', previousUrl: '' }, 'c').update, { coverUrl: 'c' }, 'a cover has no ratio');
});

test('fieldsToRemove: refuses when the picture is another one', () => {
  assert.deepEqual(fieldsToRemove({ spineUrl: 'a' }, 'spine', 'a'), ['spineUrl', 'spineRatio', 'spineRatioFrom']);
  assert.throws(() => fieldsToRemove({ spineUrl: 'b' }, 'spine', 'a'), { code: 'changed' });
});

test('sendFailure: token, limit, network', () => {
  const token = sendFailure({ code: 502, details: { error: 'storage refused' } }, 0);
  assert.match(token.status.text, /„Ponów” zadziała dopiero po wymianie tokena/);
  assert.match(token.status.link.href, /HANDOFF\.md#wymiana-tokena-githuba$/);
  assert.equal(token.pause, 'hard');
  const busy = sendFailure({ code: 429, details: { retryAfter: 90 } }, 1000);
  assert.deepEqual([busy.pause, busy.notBefore], [null, 91_000]);
  assert.equal(sendFailure({ code: 429, details: null }, 0).notBefore, 60_000);
  for (const code of ['offline', 'timeout', 'unavailable', 502, undefined]) assert.equal(sendFailure({ code }, 0).pause, 'soft', String(code));
  for (const code of [401, 403, 404, 500, 'old-format', 'permission-denied']) assert.equal(sendFailure({ code }, 0).pause, 'hard', String(code));
});
