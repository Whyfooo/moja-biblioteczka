import test from 'node:test';
import assert from 'node:assert/strict';
import { publisherByIsbn, registrant } from '../js/publishers.js';
import { isOtherSeries, seriesGroups } from '../js/seriespick.js';

const S = (id, name, shortName = name, extra = {}) => ({ id, name, shortName, publisher: 'Waneko', ...extra });
const all = [
  S('rz', 'Re: Zero - Życie w innym świecie od zera', 'Re: Zero'), S('p3', 'Persona 3'),
  S('mw', 'Miłość to Wojna', 'Kaguya Sama', { publisher: 'Studio JG' }), S('zn', 'Zew Nocy', 'Zew Nocy', { publisher: 'Studio JG' }),
  S('jp', 'Claymore', 'Claymore', { publisher: 'JP Fantastica' }),
];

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

const groups = values => seriesGroups({ series: all, similar: [], recent: [], publisher: null, ...values }).map(g => [g.title, g.series.map(s => s.id)]);

test('seriesGroups: similar, session, publisher; nothing twice, no empty groups', () => {
  assert.deepEqual(groups({}), []);
  assert.deepEqual(groups({ publisher: 'Nowe' }), []);
  assert.deepEqual(groups({ similar: [all[4]], recent: ['rz', 'deleted', 'zn', 'jp'], publisher: 'Studio JG' }), [
    ['Najbardziej podobne', ['jp']], ['Z tej sesji', ['zn', 'rz']], ['Wydawca: Studio JG', ['mw']],
  ]);
  assert.deepEqual(groups({ recent: ['p3', 'zn'] }), [['Z tej sesji', ['p3', 'zn']]]);
  // a series without a publisher never belongs to an unknown one
  assert.deepEqual(seriesGroups({ series: [S('x', 'X', 'X', { publisher: '' })], similar: [], recent: [], publisher: '' }), []);
});

test('registrant: the length follows the Polish ranges', () => {
  const cases = { 9788380012080: '8001', 9788365229939: '65229', 9788374716710: '7471', 9788392604006: '926040', 9788388272004: '88272', 9788301000004: '01' };
  for (const [isbn, expected] of Object.entries(cases)) assert.equal(registrant(isbn), expected, isbn);
  for (const isbn of ['9781975324193', '978838001208', '', null, undefined]) assert.equal(registrant(isbn), null);
});

test('publisherByIsbn: the table in the owner\'s spelling, stored series ISBNs first', () => {
  assert.equal(publisherByIsbn('9788380012080', all), 'Studio JG');
  assert.equal(publisherByIsbn('9788374716710', [S('a', 'A', 'A', { publisher: 'J. P. Fantastica' })]), 'J. P. Fantastica');
  assert.equal(publisherByIsbn('9781975324193', all), null);
  assert.equal(publisherByIsbn('9788301000004', all), null);
  const learned = publisher => S(publisher, 'X', 'X', { publisher, seriesIsbns: ['9788301000011'] });
  assert.equal(publisherByIsbn('9788301000004', [...all, learned('Nowe')]), 'Nowe');
  assert.equal(publisherByIsbn('9788301000004', [...all, learned('Nowe'), learned('Inne')]), null);
});
