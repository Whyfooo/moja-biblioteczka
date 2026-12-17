import test from 'node:test';
import assert from 'node:assert/strict';
import { newDraft } from '../js/scanflow.js';
import { checkNewSeries, findDuplicates, formTexts, readFields, seriesDocument, seriesPatch, volumeDocument } from '../js/scandoc.js';

const VOL = '9788365229939', SERIES = '9788365229878', OTHER = '9788374711678';
const draft = newDraft({ isbn: VOL, source: 'bn', pages: 162, heightMm: 200 });
const form = { seriesId: 's', volNumber: 6, isbn: VOL, pages: 162, spineMm: null, read: false };

test('volumeDocument: complete v2 document, accepted pages keep their source', () => {
  assert.deepEqual(volumeDocument(draft, form), {
    seriesId: 's', volNumber: 6, spineMm: null, heightMm: null, widthMm: null, pages: 162, isbn: VOL,
    read: false, coverUrl: '', sources: { pages: 'bn' }, schemaVersion: 2,
  });
});

test('volumeDocument: sources of corrected, typed and cleared values', () => {
  const sources = (d, values) => volumeDocument(d, { ...form, ...values }).sources;
  assert.deepEqual(sources(draft, { pages: 160, spineMm: 12.5 }), { pages: 'manual', spineMm: 'manual' });
  assert.deepEqual(sources(draft, { pages: null }), {});
  assert.deepEqual(sources({ ...draft, source: 'openlibrary' }, {}), { pages: 'openlibrary' });
  assert.deepEqual(sources(newDraft(), {}), { pages: 'manual' });
});

test('seriesDocument: height source, short name, series ISBNs only when there are any', () => {
  const values = { name: ' Lorem ', shortName: '', type: 'manga', lang: 'PL', publisher: 'Pub', heightMm: 200, order: 5, spineColor: '#112233', spineTextColor: '#445566' };
  assert.deepEqual(seriesDocument(draft, values, [SERIES]), {
    name: 'Lorem', shortName: 'Lorem', type: 'manga', lang: 'PL', publisher: 'Pub', order: 5, spineColor: '#112233', spineTextColor: '#445566',
    heightMm: 200, widthMm: null, sources: { heightMm: 'bn' }, seriesIsbns: [SERIES], schemaVersion: 2,
  });
  const other = seriesDocument(draft, { ...values, heightMm: 195 }, []);
  assert.deepEqual([other.sources, 'seriesIsbns' in other], [{ heightMm: 'manual' }, false]);
});

test('seriesPatch: never replaces a height, keeps other sources', () => {
  const height = (current, heightMm = 200) => seriesPatch(current, draft, { heightMm, seriesIsbns: [] });
  assert.equal(height({ heightMm: 175, sources: { heightMm: 'manual' } }), null);
  assert.equal(height({ heightMm: 180, sources: { heightMm: 'bn' } }), null);
  assert.equal(height({ heightMm: null, sources: {} }, null), null);
  assert.deepEqual(height({ heightMm: null, sources: { widthMm: 'manual' } }), { heightMm: 200, sources: { widthMm: 'manual', heightMm: 'bn' } });
  assert.deepEqual(height({ heightMm: null, sources: {} }, 198), { heightMm: 198, sources: { heightMm: 'manual' } });
});

test('seriesPatch: series ISBNs are added once', () => {
  const add = (known, seriesIsbns) => seriesPatch({ heightMm: 1, seriesIsbns: known }, draft, { heightMm: null, seriesIsbns });
  assert.deepEqual(add(undefined, [SERIES, SERIES]), { seriesIsbns: [SERIES] });
  assert.deepEqual(add([OTHER], [SERIES]), { seriesIsbns: [OTHER, SERIES] });
  assert.equal(add([SERIES], [SERIES]), null);
});

test('readFields: values, empty fields, messages for bad ones', () => {
  assert.deepEqual(readFields({ volNumber: '6,5', isbn: '', pages: '162', spineMm: '12.5', heightMm: '' }), {
    values: { volNumber: 6.5, isbn: null, pages: 162, spineMm: 12.5, heightMm: null }, errors: {},
  });
  const { errors } = readFields({ volNumber: '', isbn: '9788365229933', pages: 'x', spineMm: '200', heightMm: '20' });
  assert.deepEqual(Object.keys(errors), ['volNumber', 'isbn', 'pages', 'spineMm', 'heightMm']);
  assert.deepEqual(Object.keys(readFields({ volNumber: '0' }).values), ['volNumber']);
});

test('checkNewSeries: name, type and language are required', () => {
  assert.deepEqual(Object.keys(checkNewSeries({ name: ' ', type: '', lang: '' })), ['name', 'type', 'lang']);
  assert.deepEqual(checkNewSeries({ name: 'L', type: 'manga', lang: 'PL' }), {});
});

test('findDuplicates: number and ISBN', () => {
  const volumes = [{ volNumber: 6, isbn: null }, { volNumber: 7, isbn: VOL }];
  assert.equal(findDuplicates(volumes, { volNumber: 6, isbn: VOL }).length, 2);
  assert.deepEqual(findDuplicates(volumes, { volNumber: 8, isbn: null }), []);
});

test('formTexts: every value is a text the parsers accept, unknown ones are empty', () => {
  const texts = formTexts(newDraft({ ...draft, volume: 6.5, title: 'Lorem' }), 'Pub');
  assert.deepEqual([texts.volNumber, texts.isbn, texts.pages, texts.heightMm, texts.name, texts.publisher], ['6.5', VOL, '162', '200', 'Lorem', 'Pub']);
  assert.deepEqual(readFields(texts).errors, {});
  const empty = formTexts(newDraft({ volume: 0 }), '');
  assert.deepEqual([empty.volNumber, empty.isbn, empty.pages, empty.type, empty.lang], ['0', '', '', '', '']);
});
