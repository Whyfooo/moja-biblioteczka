import test from 'node:test';
import assert from 'node:assert/strict';
import { isOtherSeries, matchPublisher, normalizeName, rememberTitle, rememberedSeries, searchSeries, seriesByIsbn, similarity, suggestSeries } from '../js/seriesmatch.js';

const S = (id, name, shortName = name, extra = {}) => ({ id, name, shortName, publisher: 'Waneko', ...extra });
const all = [
  S('rz', 'Re: Zero - Życie w innym świecie od zera', 'Re: Zero'),
  S('tm', 'Toradora', 'Toradora', { type: 'manga' }),
  S('tl', 'Toradora', 'Toradora', { type: 'light novel' }),
  S('86', '86 - Eighty Six', '86'),
  S('86a', '86 - Alter', '86 Alter'),
  S('p3', 'Persona 3'), S('p5', 'Persona 5'),
  S('mw', 'Miłość to Wojna', 'Kaguya Sama', { publisher: 'Studio JG', seriesIsbns: ['9788365229878'] }),
  S('jp', 'Claymore', 'Claymore', { publisher: 'JP Fantastica', seriesIsbns: ['9788374711678', '9788382643800'] }),
];
const ids = list => list.map(s => s.id);

test('normalizeName', () => {
  assert.equal(normalizeName('Re: Zero – ŻYCIE, łódź!'), 're zero zycie lodz');
  assert.equal(normalizeName("Can't & Won't"), 'cant and wont');
  assert.equal(normalizeName(null), '');
});

test('seriesByIsbn: any number of the list, series without the field are skipped', () => {
  assert.deepEqual(ids(seriesByIsbn(all, ['9788382643800', '9788380012080'])), ['jp']);
  assert.deepEqual(seriesByIsbn(all, []), []);
  const twice = [...all, S('x', 'X', 'X', { seriesIsbns: ['9788365229878'] })];
  assert.deepEqual(ids(seriesByIsbn(twice, ['9788365229878'])), ['mw', 'x']);
});

test('suggestSeries: spelling differences, both series of one name, short names', () => {
  assert.deepEqual(ids(suggestSeries(all, 'MIŁOŚĆ TO WOJNA')), ['mw']);
  assert.deepEqual(ids(suggestSeries(all, 'Kaguya-sama')), ['mw']);
  assert.deepEqual(ids(suggestSeries(all, 'Toradora!')), ['tm', 'tl']);
  assert.equal(ids(suggestSeries(all, 'Re:Zero'))[0], 'rz');
  assert.equal(ids(suggestSeries(all, 'Re: Zero. Życie w innym świecie od zera'))[0], 'rz');
  assert.equal(ids(suggestSeries(all, '86 EIGHTY-SIX'))[0], '86');
  assert.equal(ids(suggestSeries(all, '86--ALTER'))[0], '86a');
});

test('suggestSeries: another number is another series, unrelated and empty titles give nothing', () => {
  assert.deepEqual(ids(suggestSeries(all, 'Persona 5')), ['p5']);
  assert.ok(similarity('Persona 3', 'Persona 5') < 0.55);
  for (const title of ['Zupełnie co innego', '', null]) assert.deepEqual(suggestSeries(all, title), []);
});

test('searchSeries: every word, no diacritics needed, publisher, matches at the start first', () => {
  assert.deepEqual(ids(searchSeries(all, 'milosc')), ['mw']);
  assert.deepEqual(ids(searchSeries(all, 'zycie zero')), ['rz']);
  assert.deepEqual(ids(searchSeries(all, 'studio')), ['mw']);
  assert.deepEqual(ids(searchSeries([S('b', 'Moja Gwiazda'), S('a', 'Gwiazda')], 'gwi')), ['a', 'b']);
  assert.equal(searchSeries(all, '  ').length, all.length);
  assert.deepEqual(searchSeries(all, 'qqq'), []);
});

test('matchPublisher: the owner\'s spelling or the new name', () => {
  const own = ['Waneko', 'Studio JG', 'JP Fantastica', 'Yen Press', 'VIZ', 'Seven Seas Entertainment'].map(publisher => ({ publisher }));
  const cases = [
    [['Wydawnictwo Studio JG'], 'Studio JG'],
    [['Shin Yasuda, Publishing House "J. P. Fantastica"'], 'JP Fantastica'],
    [['Yen Press LLC', 'Yen On'], 'Yen Press'],
    [['Yen On', 'Yen Press LLC'], 'Yen Press'],
    [['Viz Media LLC'], 'VIZ'],
    [['Seven Seas'], 'Seven Seas Entertainment'],
    [['Vizualia'], 'Vizualia'],
    [['Nowe'], 'Nowe'],
    [[], ''],
  ];
  for (const [names, expected] of cases) assert.equal(matchPublisher(names, own), expected, names.join());
});

test('rememberedSeries: the same title goes to the series chosen before, unless two fit', () => {
  const list = [
    { id: 'm', name: 'Toradora', shortName: 'Toradora' }, { id: 'n', name: 'Toradora', shortName: 'Toradora LN' },
    { id: 'z', name: 'Zew Nocy', shortName: 'Zew' }, { id: 'o', name: 'My Youth Romantic Comedy', shortName: 'Oregairu' },
    { id: 'g', name: 'Tokyo Ghoul', shortName: '' }, { id: 'r', name: 'Tokyo Ghoul Re:', shortName: '' },
  ];
  const memory = new Map();
  const book = title => ({ title, publishers: ['Studio JG'] });
  assert.equal(rememberedSeries(memory, book('Zew nocy'), list), null);
  for (const [title, id] of [['Zew nocy', 'z'], ['Toradora!', 'm'], ['Yahari ore no seishun', 'o'], ['Tokyo Ghoul', 'g'], [null, 'z']]) rememberTitle(memory, book(title), id);
  assert.equal(rememberedSeries(memory, book('ZEW NOCY'), list).id, 'z');
  assert.equal(rememberedSeries(memory, book('Toradora!'), list), null);
  assert.equal(rememberedSeries(memory, book('Yahari ore no seishun'), list).id, 'o');
  assert.equal(rememberedSeries(memory, book('Tokyo Ghoul'), list).id, 'g');
  assert.equal(rememberedSeries(memory, book(null), list), null);
  assert.equal(rememberedSeries(memory, book('Zew nocy'), list.slice(0, 2)), null); // deleted series
});

test('a new series with a similar name is noticed', () => {
  const list = [{ name: 'Tokyo Ghoul' }, { name: 'Zew Nocy' }];
  assert.deepEqual(suggestSeries(list, 'Tokyo Ghul').map(s => s.name), ['Tokyo Ghoul']);
  assert.deepEqual(suggestSeries(list, 'Frieren'), []);
});

test('isOtherSeries: only a title from a catalogue that is clearly different', () => {
  const seraph = S('s', 'Seraph of the End', 'Seraph');
  const other = (title, s, titleSource = 'bn') => isOtherSeries({ title, titleSource }, s);
  assert.ok(other('Erased', seraph));
  assert.ok(other('Erased', seraph, 'openlibrary'));
  for (const source of ['photo', null]) assert.equal(other('Erased', seraph, source), false);
  assert.equal(other('Erased', null), false);
  assert.equal(other(null, seraph), false);
  const by = id => all.find(s => s.id === id);
  for (const [title, id] of [['Miłość to wojna', 'mw'], ['Kaguya-sama', 'mw'], ['Re: Zero', 'rz'], ['Manga Claymore, wydanie zbiorcze nowe', 'jp']]) assert.equal(other(title, by(id)), false, title);
  assert.ok(other('Persona 5', by('p3')));
});

test('rememberTitle: a title read from a photo is not remembered', () => {
  const memory = new Map();
  rememberTitle(memory, { title: 'New Game!', titleSource: 'photo', publishers: [] }, 'mw');
  assert.equal(memory.size, 0);
  rememberTitle(memory, { title: 'Erased', titleSource: 'bn', publishers: [] }, 'mw'); // confirmed by the owner
  assert.equal(rememberedSeries(memory, { title: 'ERASED', titleSource: 'bn', publishers: [] }, all).id, 'mw');
});
