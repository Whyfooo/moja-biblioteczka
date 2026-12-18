import test from 'node:test';
import assert from 'node:assert/strict';
import { newDraft } from '../js/scanflow.js';
import { checkNewSeries, findDuplicates, formTexts, planSave, readFields, seriesDocument, seriesPatch, volumeDocument } from '../js/scandoc.js';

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
  const height = (current, heightMm = 200) => seriesPatch({ ...current, schemaVersion: 2 }, draft, { heightMm, seriesIsbns: [] });
  assert.equal(height({ heightMm: 175, sources: { heightMm: 'manual' } }), null);
  assert.equal(height({ heightMm: 180, sources: { heightMm: 'bn' } }), null);
  assert.equal(height({ heightMm: null, sources: {} }, null), null);
  assert.deepEqual(height({ heightMm: null, sources: { widthMm: 'manual' } }), { heightMm: 200, sources: { widthMm: 'manual', heightMm: 'bn' } });
  assert.deepEqual(height({ heightMm: null, sources: {} }, 198), { heightMm: 198, sources: { heightMm: 'manual' } });
});

test('seriesPatch: series ISBNs are added once', () => {
  const add = (known, seriesIsbns) => seriesPatch({ heightMm: 1, seriesIsbns: known, schemaVersion: 2 }, draft, { heightMm: null, seriesIsbns });
  assert.deepEqual(add(undefined, [SERIES, SERIES]), { seriesIsbns: [SERIES] });
  assert.deepEqual(add([OTHER], [SERIES]), { seriesIsbns: [OTHER, SERIES] });
  assert.equal(add([SERIES], [SERIES]), null);
});

test('a series in another format is never changed, a new one needs no check', () => {
  const texts = formTexts({ ...draft, volume: 6 }, 'Pub');
  const request = { seriesId: 's', order: 0, draft, texts, values: readFields(texts).values, seriesIsbns: [] };
  for (const schemaVersion of [undefined, 1, 3, '2']) assert.throws(() => planSave(request, { name: 'S', schemaVersion }), { code: 'old-format' });
  assert.ok(planSave(request, null).newSeries);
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

test('planSave: new series with its volume, or the volume and only what the series lacks', () => {
  const texts = { ...formTexts({ ...draft, volume: 6, title: 'Lorem' }, 'Pub'), type: 'manga', lang: 'PL', read: true };
  const request = { seriesId: 's', order: 7, draft, texts, values: readFields(texts).values, seriesIsbns: [SERIES] };
  const created = planSave(request, null);
  assert.deepEqual([created.volume.seriesId, created.volume.volNumber, created.volume.read, created.seriesUpdate], ['s', 6, true, null]);
  assert.deepEqual([created.newSeries.name, created.newSeries.order, created.newSeries.heightMm, created.newSeries.seriesIsbns], ['Lorem', 7, 200, [SERIES]]);
  assert.ok(!('volNumber' in created.newSeries) && !('read' in created.newSeries));

  const added = planSave(request, { name: 'Lorem', heightMm: null, sources: {}, schemaVersion: 2 });
  assert.deepEqual([added.newSeries, added.seriesUpdate], [null, { heightMm: 200, sources: { heightMm: 'bn' }, seriesIsbns: [SERIES] }]);
  const { heightMm, ...withoutHeight } = request.values; // the form has no height field when the series has a height
  assert.equal(planSave({ ...request, values: withoutHeight }, { heightMm: 198, sources: {}, seriesIsbns: [SERIES], schemaVersion: 2 }).seriesUpdate, null);
});
