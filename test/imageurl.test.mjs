import test from 'node:test';
import assert from 'node:assert/strict';
import { SPARE_FOR_MS, ownImageUrl, safeSpineUrl, spareUrl } from '../js/imageurl.js';

const ID = 'AbCdEfGhIj0123456789', PAGES = 'https://biblioteczka-obrazy.github.io/obrazy/';
const spine = `${PAGES}spines/${ID}-0123456789ab.webp`, cover = `${PAGES}covers/${ID}-0123456789ab.webp`;

test('safeSpineUrl: only spines named by the Worker', () => {
  assert.equal(safeSpineUrl(spine), spine);
  for (const bad of [
    cover, '', null, undefined, 5, spine.replace('https', 'http'), spine.replace('biblioteczka-obrazy.', 'evil.'), spine.replace('github.io', 'github.io.evil.example'),
    spine.replace('biblioteczka-obrazy.github.io', 'whyfooo.github.io'), `${spine}?v=2`, `${spine}#x`, spine.replace('.webp', '.html'), spine.replace('spines/', 'spines/../spines/'),
    spine.replace('/obrazy/', '/inne/'), spine.replace(ID, 'krótkie'), `${spine}\n`, `javascript:${spine}`, spine.replace('https://', 'https://user@'),
  ]) assert.equal(safeSpineUrl(bad), null, String(bad));
});

test('ownImageUrl: the right kind and volume', () => {
  assert.equal(ownImageUrl(spine, 'spine', ID), spine);
  assert.equal(ownImageUrl(cover, 'cover', ID), cover);
  assert.equal(ownImageUrl(cover, 'spine', ID), null);
  assert.equal(ownImageUrl(spine, 'spine', 'x'.repeat(20)), null);
});

test('spareUrl: only after sending and only for a while', () => {
  const entry = { state: 'sent', url: spine, sentAt: 1000 };
  assert.equal(spareUrl(entry, 2000), `https://raw.githubusercontent.com/biblioteczka-obrazy/obrazy/main/spines/${ID}-0123456789ab.webp`);
  assert.equal(spareUrl(entry, 1000 + SPARE_FOR_MS), null);
  assert.equal(spareUrl({ ...entry, state: 'queued' }, 2000), null);
  assert.equal(spareUrl({ ...entry, url: 'https://evil.example/x.webp' }, 2000), null);
});
