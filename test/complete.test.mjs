import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completionFields, completionPatch, describePatch, findExisting, mergeTexts, rowPatch, seriesCompletion, seriesIsbnToAsk, withListed, withNumber, withStoredNumber,
} from '../js/complete.js';
import { newDraft } from '../js/scanflow.js';

const A = '9788365229939', B = '9788380012080', SERIES = '9788365229878';
const vol = (values = {}) => ({
  id: 'v22', seriesId: 's', volNumber: 22, isbn: null, pages: null, spineMm: 11, heightMm: null, widthMm: null, read: true, coverUrl: 'c',
  sources: { spineMm: 'manual' }, schemaVersion: 2, ...values,
});
const series = (values = {}) => ({ id: 's', name: 'S', heightMm: null, widthMm: null, sources: {}, schemaVersion: 2, ...values });
const draft = values => newDraft({ isbn: A, volume: 22, volumeSource: 'bn', pages: 192, heightMm: 200, source: 'bn', seriesIsbns: [SERIES], ...values });
const listed = (volume, values = {}) => ({ volume, isbn: null, volumeTitle: null, pages: 192, otherPages: [], heightMm: 200, ...values });

test('findExisting: same series and number, with no ISBN, the same one or another', () => {
  const find = (volumes, d = draft(), byIsbn = []) => findExisting({ draft: d, volumes, byIsbn });
  assert.deepEqual(find([vol({ volNumber: 21 })]), { kind: 'none' });
  assert.deepEqual(find([vol()]), { kind: 'match', volume: vol(), otherIsbn: false });
  assert.equal(find([vol({ isbn: A })], draft(), [vol({ isbn: A })]).otherIsbn, false);
  assert.equal(find([vol({ isbn: B })]).otherIsbn, true);
  assert.equal(find([vol({ isbn: B })], draft({ isbn: null })).otherIsbn, false);
  assert.equal(find([vol()], draft({ volume: null })).kind, 'none');
});

test('findExisting: the ISBN decides in any series, unless a sure number says otherwise', () => {
  const stored = vol({ id: 'x', seriesId: 'other', volNumber: 7, isbn: A });
  const find = (d, volumes = [vol()]) => findExisting({ draft: d, volumes, byIsbn: [stored] });
  assert.deepEqual(find(draft()), { kind: 'conflict', volume: stored, other: vol() });
  assert.deepEqual(find(draft(), []), { kind: 'conflict', volume: stored, other: null });
  for (const d of [draft({ volume: null }), draft({ volumeSource: 'photo' }), draft({ volumeSource: 'openlibrary' })]) {
    assert.deepEqual(find(d), { kind: 'match', volume: stored, otherIsbn: false });
  }
});

test('findExisting: two volumes with one number, or one ISBN, are for the owner to pick', () => {
  const two = [vol(), vol({ id: 'b' })];
  assert.deepEqual(findExisting({ draft: draft(), volumes: two, byIsbn: [] }), { kind: 'several', volumes: two });
  assert.equal(findExisting({ draft: draft(), volumes: [], byIsbn: two }).kind, 'several');
  assert.equal(findExisting({ draft: draft(), volumes: two, byIsbn: [two[1]] }).volume.id, 'b');
});

test('withStoredNumber: a guessed or missing number gives way to the stored one', () => {
  const number = d => withStoredNumber(d, vol({ volNumber: 7 })).volume;
  assert.deepEqual([draft({ volume: null }), draft({ volumeSource: 'photo' }), draft(), draft({ volumeSource: 'manual' })].map(number), [7, 7, 22, 22]);
});

test('describePatch', () => {
  assert.equal(describePatch({ volumeUpdate: { isbn: A, pages: 1, sources: {} }, seriesUpdate: { seriesIsbns: [SERIES] } }), 'ISBN, strony, ISBN serii');
  assert.equal(describePatch({ volumeUpdate: null, seriesUpdate: null }), '');
});

test('seriesIsbnToAsk: only with a number and something missing, also with the ISBN stored in the series', () => {
  assert.equal(seriesIsbnToAsk(draft(), series()), null);
  assert.equal(seriesIsbnToAsk(draft({ isbn: null, pages: null }), series()), SERIES);
  assert.equal(seriesIsbnToAsk(draft({ pages: null, seriesIsbns: [] }), series({ seriesIsbns: [B] })), B);
  assert.equal(seriesIsbnToAsk(draft({ pages: null, volume: null }), series()), null);
  assert.equal(seriesIsbnToAsk(draft({ pages: null, seriesIsbns: [] }), null), null);
});

test('withListed: fills the volume from the series list, the ISBN from the photo stays', () => {
  const bare = newDraft({ volume: 22, volumeSource: 'photo', seriesIsbns: [SERIES] });
  const full = withListed(bare, [listed(21), listed(22, { isbn: A })]);
  assert.deepEqual([full.isbn, full.pages, full.heightMm, full.source], [A, 192, 200, 'bn']);
  assert.equal(withListed({ ...bare, isbn: B }, [listed(22, { isbn: A })]).isbn, B);
  assert.equal(withListed(bare, [listed(21)]), bare);
  const own = withListed(draft({ isbn: null, pages: 180, source: 'openlibrary' }), [listed(22)]);
  assert.deepEqual([own.pages, own.source], [180, 'openlibrary']);
});

test('withNumber: a corrected number takes back the data of the old volume', () => {
  const bare = newDraft({ volume: 22, volumeSource: 'photo', title: 'T', seriesIsbns: [SERIES] });
  const moved = withNumber(withListed(bare, [listed(22, { isbn: A, volumeTitle: 'X' })]), 23);
  assert.deepEqual(moved, { ...bare, volume: 23, volumeSource: 'manual' });
  // An ISBN from the owner's copy belongs to the book, not to the number.
  assert.equal(withNumber(withListed({ ...bare, isbn: B }, [listed(22, { isbn: A })]), 23).isbn, B);
  assert.equal(withNumber(draft(), 5).pages, 192);
});

test('mergeTexts: corrected texts stay, untouched proposals follow the new draft', () => {
  assert.deepEqual(mergeTexts({ isbn: A, pages: '180', spineMm: '12' }, { isbn: A, pages: '192', spineMm: '' }, { isbn: B, pages: '200', spineMm: '' }),
    { isbn: B, pages: '180', spineMm: '12' });
});

test('completionFields: empty fields get a proposal, stored ones only show the difference', () => {
  const view = completionFields({ volume: vol({ pages: 180 }), series: series({ heightMm: 200 }), draft: draft(), otherIsbn: false });
  assert.deepEqual(view.fields, [
    { name: 'isbn', current: null, proposed: A }, { name: 'pages', current: 180, proposed: 192 }, { name: 'heightMm', current: 200, proposed: null },
  ]);
  assert.deepEqual([view.seriesIsbns, view.isComplete], [[SERIES], false]);
});

test('completionFields: another ISBN, nothing to fill', () => {
  const other = completionFields({ volume: vol({ isbn: B }), series: series(), draft: draft(), otherIsbn: true });
  assert.deepEqual(other.fields.map(f => f.proposed), [A, null, null]);
  assert.deepEqual(other.seriesIsbns, []);
  const complete = (s, d = draft()) => completionFields({ volume: vol({ isbn: A, pages: 192 }), series: s, draft: d, otherIsbn: false }).isComplete;
  assert.equal(complete(series({ heightMm: 200, seriesIsbns: [SERIES] })), true);
  assert.equal(complete(series({ seriesIsbns: [SERIES] })), false); // the height can be filled
  assert.equal(complete(series({ seriesIsbns: [SERIES] }), draft({ heightMm: null })), true); // nobody knows it
});

test('completionPatch: sources, corrected and empty values', () => {
  const patch = (values, d = draft()) => completionPatch({ volume: vol(), series: series(), draft: d, values, seriesIsbns: [SERIES] });
  assert.deepEqual(patch({ isbn: A, pages: 192, heightMm: 200 }), {
    volumeUpdate: { isbn: A, pages: 192, sources: { spineMm: 'manual', pages: 'bn' } },
    seriesUpdate: { heightMm: 200, sources: { heightMm: 'bn' }, seriesIsbns: [SERIES] },
  });
  assert.equal(patch({ isbn: A, pages: 190, heightMm: null }).volumeUpdate.sources.pages, 'manual');
  assert.equal(patch({ isbn: null, pages: 190 }, newDraft()).volumeUpdate.sources.pages, 'manual');
  assert.equal(patch({ isbn: null, pages: null, heightMm: null }).volumeUpdate, null);
});

test('completionPatch: no stored value ever changes, whatever its source', () => {
  for (const source of ['manual', 'bn', 'openlibrary', 'estimate']) {
    const volume = vol({ isbn: B, pages: 180, sources: { pages: source, spineMm: 'manual' } });
    const stored = series({ heightMm: 190, sources: { heightMm: source }, seriesIsbns: [SERIES] });
    assert.deepEqual(completionPatch({ volume, series: stored, draft: draft(), values: { isbn: A, pages: 192, heightMm: 200 }, seriesIsbns: [SERIES] }),
      { volumeUpdate: null, seriesUpdate: null });
  }
  const half = completionPatch({ volume: vol({ pages: 180, sources: { pages: 'manual' } }), series: series({ heightMm: 190 }), draft: draft(), values: { isbn: A, pages: 192, heightMm: 200 }, seriesIsbns: [] });
  assert.deepEqual(half, { volumeUpdate: { isbn: A }, seriesUpdate: null });
});

test('completionPatch and rowPatch refuse documents in another format', () => {
  assert.throws(() => completionPatch({ volume: vol(), series: series({ schemaVersion: 1 }), draft: draft(), values: { pages: 1 }, seriesIsbns: [] }), { code: 'old-format' });
  assert.throws(() => rowPatch(vol({ schemaVersion: 3 }), { isbn: A, pages: 1 }), { code: 'old-format' });
  assert.throws(() => completionPatch({ volume: { volNumber: 22, width: 11 }, series: series(), draft: draft(), values: { pages: 1 }, seriesIsbns: [] }), { code: 'old-format' });
});

test('seriesCompletion: only stored volumes with empty fields', () => {
  const stored = [
    vol({ id: 'c', volNumber: 3 }), vol({ id: 'a', volNumber: 1 }), vol({ id: 'b', volNumber: 2, isbn: B, pages: 180 }),
    vol({ id: 'd', volNumber: 4, pages: 150 }), vol({ id: 'e', volNumber: 5, isbn: '9781975324193' }), vol({ id: 'f', volNumber: 6 }), vol({ id: 'g', volNumber: 6.5 }),
  ];
  const rows = seriesCompletion(stored, [
    listed(1, { isbn: A }), listed(2, { isbn: B }), listed(3, { otherPages: [200] }), listed(4), listed(5, { isbn: SERIES }), listed(6, { isbn: B }), listed(9),
  ]);
  assert.deepEqual(rows, [
    { id: 'a', volNumber: 1, isbn: A, pages: 192, otherPages: [], isbnUnclear: false },
    { id: 'c', volNumber: 3, isbn: null, pages: 192, otherPages: [200], isbnUnclear: true },
    { id: 'f', volNumber: 6, isbn: null, pages: 192, otherPages: [], isbnUnclear: true }, // its ISBN is already at volume 2
  ]);
});

test('rowPatch: fills what is still empty', () => {
  const row = { id: 'v22', volNumber: 22, isbn: A, pages: 192, otherPages: [] };
  assert.deepEqual(rowPatch(vol(), row), { isbn: A, pages: 192, sources: { spineMm: 'manual', pages: 'bn' } });
  assert.deepEqual(rowPatch(vol({ pages: 180, sources: { pages: 'manual' } }), row), { isbn: A });
  assert.equal(rowPatch(vol({ isbn: B, pages: 180 }), row), null);
});
