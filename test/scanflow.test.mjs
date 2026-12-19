import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ScanError, afterFront, afterLookup, afterOpenLibrary, afterScan, errorMessage, frontNote, keepKnown, newDraft, readLookup, readPortion, readScan, saveErrorMessage, withCheckedIsbns, withPhoto,
} from '../js/scanflow.js';

const SERIES = '9788365229878', VOL = '9788365229939', OTHER = '9788380012080', EN = '9781975324193';
const volume = (isbn, record = {}) => ({
  isbn, kind: 'volume', record: { series: 'Lorem', volume: 6, volumeTitle: null, publisher: 'Pub', year: 2016, pages: 162, heightMm: 200, heightSource: 'bn', ...record },
});
const series = isbn => ({ isbn, kind: 'series', record: { series: 'Lorem', publisher: 'Pub' } });
const none = isbn => ({ isbn, kind: 'none', record: null });
const next = (chosen, results, barcode) => afterLookup(readLookup({ chosen, results }), barcode);

test('readScan: bad values dropped, wrong shape is null', () => {
  assert.deepEqual(readScan({ title: ' L ', volume: '3', publisher: 5, isbns: [VOL, VOL, 'x', 7], isbnsRead: 4, barcodeIsbn: '123' }), {
    title: 'L', volume: null, publisher: null, isbns: [VOL], isbnsRead: 4, barcodeIsbn: null,
  });
  assert.equal(readScan({}).isbnsRead, 0);
  for (const raw of [null, [], 'x']) assert.equal(readScan(raw), null);
});

test('after a photo: lookup with any valid ISBN, otherwise the front, with the count of misread numbers', () => {
  assert.deepEqual(afterScan(readScan({ isbns: [SERIES, VOL], barcodeIsbn: VOL })), { step: 'lookup', isbns: [SERIES, VOL], barcodeIsbn: VOL });
  assert.deepEqual(afterScan(readScan({ isbns: [], isbnsRead: 2 })), { step: 'front', draft: newDraft(), badIsbns: 2 });
});

test('chosen: form with the library data and the series ISBN', () => {
  const { step, draft } = next(VOL, [series(SERIES), volume(VOL, { relatedIsbns: [{ isbn: SERIES, series: true }] })]);
  assert.equal(step, 'form');
  assert.deepEqual(draft, newDraft({
    isbn: VOL, source: 'bn', title: 'Lorem', titleSource: 'bn', volume: 6, volumeSource: 'bn', publishers: ['Pub'], pages: 162, heightMm: 200, seriesIsbns: [SERIES],
  }));
});

test('series ISBN: printed only (old Worker), unclear, unclear but printed as a series', () => {
  const ids = (...results) => { const { draft } = next(VOL, results); return [draft.seriesIsbns, draft.unclearIsbns]; };
  const related = isSeries => volume(VOL, { relatedIsbns: [{ isbn: SERIES, series: isSeries }] });
  assert.deepEqual(ids(series(SERIES), volume(VOL)), [[SERIES], []]);
  assert.deepEqual(ids(related(false)), [[], [SERIES]]);
  assert.deepEqual(ids(series(SERIES), related(false)), [[SERIES], []]);
  assert.deepEqual(ids(volume(VOL)), [[], []]);
});

test('withCheckedIsbns keeps only numbers confirmed as a series', () => {
  const draft = newDraft({ isbn: VOL, unclearIsbns: [SERIES, OTHER] });
  const checked = withCheckedIsbns(draft, readLookup({ chosen: OTHER, results: [series(SERIES), volume(OTHER)] }));
  assert.deepEqual([checked.seriesIsbns, checked.unclearIsbns], [[SERIES], []]);
});

test('nothing chosen among several books: pick, numbered ones only if there are any', () => {
  const r = next(null, [volume(VOL), volume(OTHER, { volume: 2 }), { isbn: EN, kind: 'unnumbered', record: { series: 'X' } }]);
  assert.equal(r.step, 'pick');
  assert.deepEqual(r.drafts.map(d => [d.isbn, d.volume]), [[VOL, 6], [OTHER, 2]]);
});

test('unnumbered record: form without a number', () => {
  const { step, draft } = next(VOL, [{ isbn: VOL, kind: 'unnumbered', record: { series: 'Lorem', volume: null } }]);
  assert.deepEqual([step, draft.volume, draft.volumeSource], ['form', null, null]);
});

test('series only: front; one unknown number is the new volume, of several only the barcode one', () => {
  const draft = (barcode, ...results) => { const r = next(null, results, barcode); assert.equal(r.step, 'front'); return r.draft; };
  assert.deepEqual(draft(null, series(SERIES)), newDraft({ title: 'Lorem', titleSource: 'bn', publishers: ['Pub'], seriesIsbns: [SERIES] }));
  assert.equal(draft(null, series(SERIES), none(VOL)).isbn, VOL);
  assert.equal(draft(null, series(SERIES), none(VOL), none(OTHER)).isbn, null);
  assert.equal(draft(OTHER, series(SERIES), none(VOL), none(OTHER)).isbn, OTHER);
});

test('unknown to the library: Open Library with every number', () => {
  assert.deepEqual(next(null, [none(EN), none(OTHER)]), { step: 'openlibrary', isbns: [EN, OTHER] });
});

test('Open Library: one book, several, none', () => {
  const book = isbn => ({ isbn, title: 'Lorem', volume: 2, publishers: ['X'], pages: 278 });
  assert.deepEqual(afterOpenLibrary([EN], [book(EN)]), {
    step: 'form',
    draft: newDraft({ isbn: EN, source: 'openlibrary', title: 'Lorem', titleSource: 'openlibrary', volume: 2, volumeSource: 'openlibrary', publishers: ['X'], pages: 278 }),
  });
  assert.equal(afterOpenLibrary([EN, OTHER], [book(EN), book(OTHER)]).step, 'pick');
  assert.deepEqual(afterOpenLibrary([EN], []), { step: 'front', draft: newDraft({ isbn: EN }) });
  assert.equal(afterOpenLibrary([EN, OTHER], []).draft.isbn, null);
  assert.equal(afterOpenLibrary([EN, OTHER], [], OTHER).draft.isbn, OTHER);
});

test('withPhoto fills only what is missing', () => {
  const scan = readScan({ title: 'Photo', volume: 7, publisher: 'PhotoPub' });
  assert.deepEqual(withPhoto(newDraft({ isbn: VOL }), scan), newDraft({ isbn: VOL, title: 'Photo', titleSource: 'photo', volume: 7, volumeSource: 'photo', publishers: ['PhotoPub'] }));
  const known = newDraft({ title: 'Lorem', volume: 0, volumeSource: 'bn', publishers: ['Pub'] });
  assert.deepEqual(withPhoto(known, scan), known);
  assert.equal(withPhoto(known, null), known);
});

test('front cover: fills the form, an ISBN found there goes to the library unless one is known', () => {
  const scan = readScan({ title: 'Photo', volume: 7, isbns: [VOL] });
  assert.equal(afterFront(newDraft(), scan).step, 'lookup');
  const known = afterFront(newDraft({ isbn: EN }), scan);
  assert.deepEqual([known.step, known.draft.isbn, known.draft.title, known.draft.volume], ['form', EN, 'Photo', 7]);
});

test('readLookup: malformed answers', () => {
  for (const raw of [null, [], {}, { results: 'x' }]) assert.equal(readLookup(raw), null);
  assert.deepEqual(readLookup({ chosen: 'x', results: [null, { isbn: 'x' }, { isbn: VOL, kind: 'evil', record: 5 }] }), {
    chosen: null,
    results: [{ isbn: VOL, kind: 'none', series: null, volume: null, volumeTitle: null, publisher: null, pages: null, heightMm: null, related: [] }],
  });
  assert.equal(next(OTHER, []).step, 'front');
});

test('errors: own message for each expected code', () => {
  const codes = [400, 401, 403, 413, 415, 500, 502, 'offline', 'timeout', 'answer', 'photo', 'webp', 'camera', 'camera-denied'];
  assert.equal(new Set(codes.map(c => errorMessage(c, 'scan'))).size, codes.length);
  assert.match(new ScanError(502, 'lookup').message, /Biblioteki Narodowej/);
  assert.match(new ScanError(503, 'scan').message, /503/);
});

test('keepKnown: earlier series and ISBN stay, newer data wins', () => {
  const known = newDraft({ isbn: EN, title: 'Lorem', publishers: ['Pub'], seriesIsbns: [SERIES] });
  const empty = keepKnown(known, newDraft());
  assert.deepEqual([empty.isbn, empty.title, empty.publishers, empty.seriesIsbns], [EN, 'Lorem', ['Pub'], [SERIES]]);
  const found = keepKnown(known, newDraft({ isbn: VOL, title: 'Ipsum', publishers: ['X'], seriesIsbns: [SERIES], unclearIsbns: [SERIES, OTHER] }));
  assert.deepEqual([found.isbn, found.title, found.publishers, found.seriesIsbns, found.unclearIsbns], [VOL, 'Ipsum', ['X'], [SERIES], [OTHER]]);
  assert.deepEqual(keepKnown(known, newDraft({ isbn: SERIES })).seriesIsbns, []);
});

test('frontNote: says what is known', () => {
  assert.equal(frontNote(newDraft(), 0), 'Nie znalazłam ISBN-u, zeskanuj przód.');
  assert.match(frontNote(newDraft(), 1), /Odczytano 1 numer, poprawne 0/);
  assert.match(frontNote(newDraft(), 2), /Odczytano 2 numery,/);
  assert.match(frontNote(newDraft(), 5), /Odczytano 5 numerów,/);
  assert.match(frontNote(newDraft({ title: 'Lorem', seriesIsbns: [SERIES], isbn: VOL })), /„Lorem”/);
  assert.match(frontNote(newDraft({ isbn: VOL })), new RegExp(`${VOL}.*Wpisz numer tomu`));
  assert.doesNotMatch(frontNote(newDraft({ isbn: VOL, volume: 3 })), /Wpisz/);
  assert.match(frontNote(newDraft()), /Nie wiem/);
});

test('save errors: own messages, anything unknown may be repeated', () => {
  assert.match(saveErrorMessage('permission-denied'), /nie może zapisywać/);
  assert.match(saveErrorMessage('timeout'), /nie wiem, czy/);
  for (const code of ['unavailable', undefined]) assert.match(saveErrorMessage(code), /nie zapisze się dwa razy/);
});

test('a shared number stays the ISBN of the volume and never becomes a series ISBN', () => {
  const VOL = '9788380969254', SER = '9788380969223';
  const answer = extra => readLookup({ chosen: null, results: [
    { isbn: VOL, kind: 'shared', record: { series: 'Lorem', publisher: 'P', relatedIsbns: [{ isbn: SER, series: true }, { isbn: '9788380969261', series: false }] } }, ...extra,
  ] });
  for (const extra of [[], [{ isbn: SER, kind: 'series', record: { series: 'Lorem', publisher: 'P' } }]]) {
    const { step, draft } = afterLookup(answer(extra));
    assert.deepEqual([step, draft.isbn, draft.title, draft.seriesIsbns], ['front', VOL, 'Lorem', [SER]]);
  }
  assert.deepEqual(withCheckedIsbns(newDraft({ unclearIsbns: [VOL] }), answer([])).seriesIsbns, []);
});

test('afterFront: without a number, a known series still needs it', () => {
  const known = newDraft({ seriesIsbns: ['9788380969223'] });
  const scan = values => readScan({ title: 'Lorem', ...values });
  assert.equal(afterFront(known, scan({})).step, 'front');
  assert.equal(afterFront(known, scan({ volume: 22 })).step, 'form');
  assert.equal(afterFront(newDraft(), scan({})).step, 'form');
});

test('readPortion: checked values only', () => {
  assert.equal(readPortion(null), null);
  assert.equal(readPortion({}), null);
  assert.deepEqual(readPortion({ next: '12&x', records: [null, { volume: 22, isbns: [{ isbn: '9788383894959', series: 1 }, { isbn: 'x' }, 5], pages: '5', year: 2026, heightMm: 0, volumeTitle: ' ' }] }), {
    next: null, records: [{ volume: 22, volumeTitle: null, year: 2026, pages: null, heightMm: null, isbns: [{ isbn: '9788383894959', series: false }] }],
  });
  assert.equal(readPortion({ records: [], next: '1000' }).next, '1000');
});

test('titleSource follows the title', () => {
  const known = newDraft({ title: 'Lorem', titleSource: 'bn' });
  assert.equal(keepKnown(known, newDraft()).titleSource, 'bn');
  assert.equal(keepKnown(known, newDraft({ title: 'X', titleSource: 'photo' })).titleSource, 'photo');
  assert.equal(withPhoto(known, readScan({ title: 'Photo' })).titleSource, 'bn');
  assert.equal(withPhoto(newDraft(), readScan({ volume: 2 })).titleSource, null);
});
