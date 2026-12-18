import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_NEXT, newestWithPrefix, nextVolumeSeries, rankSeries } from '../js/seriesrank.js';

const S = (id, publisher = 'Studio JG') => ({ id, name: id, shortName: id, publisher });
const V = (seriesId, volNumber, isbn = null) => ({ seriesId, volNumber, isbn });
const upTo = (seriesId, last) => Array.from({ length: last }, (_, i) => V(seriesId, i + 1));

// Like the owner's library on 18.12.2026: sorted by name, "Zew Nocy" last and with the oldest ISBN of its prefix.
const series = [S('Inna'), S('Kindergarten Wars'), S('Moja Gwiazda'), S('Obca', 'Waneko'), S('Rozkwitając z tobą'), S('Spice & Wolf'), S('Zew Nocy')];
const volumes = [
  ...upTo('Zew Nocy', 18), V('Zew Nocy', 19, '9788384340196'),
  ...upTo('Kindergarten Wars', 9), V('Kindergarten Wars', 12, '9788384341810'),
  ...upTo('Rozkwitając z tobą', 8), V('Rozkwitając z tobą', 10, '9788384340875'),
  ...upTo('Spice & Wolf', 4), V('Spice & Wolf', 5, '9788384340752'),
  ...upTo('Moja Gwiazda', 14), V('Moja Gwiazda', 15, '9788382577372'),
  ...upTo('Obca', 19), ...upTo('Inna', 2),
];
const NEW = '9788384349991';
const rank = ({ volume = null, isbn = NEW, titleSource = null, ...rest } = {}) =>
  rankSeries({ series, volumes, similar: [], recent: [], publisher: 'Studio JG', draft: { volume, isbn, titleSource }, ...rest })
    .map(g => [g.title, g.series.map(s => s.id)]);

test('Zew Nocy 20, unknown to the catalogues: the first series of the list', () => {
  assert.deepEqual(rank({ volume: 20 }), [
    ['Pasuje: kolejny tom 20', ['Zew Nocy']],
    ['Ten sam prefiks ISBN', ['Kindergarten Wars', 'Rozkwitając z tobą', 'Spice & Wolf']],
    ['Wydawca: Studio JG', ['Inna', 'Moja Gwiazda']],
  ]);
});

test('without a number: the prefix group from the newest ISBN', () => {
  assert.deepEqual(rank()[0], ['Ten sam prefiks ISBN', ['Kindergarten Wars', 'Rozkwitając z tobą', 'Spice & Wolf', 'Zew Nocy']]);
});

test('nextVolumeSeries: gaps and halves count, stored numbers and volume 1 do not', () => {
  const next = number => [...nextVolumeSeries([V('a', 5), V('a', 6), V('a', 9), V('b', 6), V('b', 6.5), V('c', 0)], number)];
  assert.deepEqual(next(7), ['a', 'b']);
  assert.deepEqual(next(10), ['a']);
  assert.deepEqual(next(6.5), ['a']);
  assert.deepEqual(next(6), []);
  for (const number of [1, 0.5, 0, null, 8]) assert.deepEqual(next(number), [], String(number));
});

test('newestWithPrefix: the highest ISBN of the same prefix, nothing for foreign or missing numbers', () => {
  const list = [V('a', 1, '9788384340196'), V('a', 2, '9788384340875'), V('a', 3, '9788382577372'), V('b', 1), V('c', 1, '9781975324193')];
  assert.deepEqual([...newestWithPrefix(list, NEW)], [['a', '9788384340875']]);
  for (const isbn of ['9781975324193', null]) assert.equal(newestWithPrefix(list, isbn).size, 0);
});

test('next volume: only series of the known publisher, all series when it is unknown', () => {
  assert.deepEqual(rank({ volume: 20, publisher: null, isbn: null }), [['Pasuje: kolejny tom 20', ['Obca', 'Zew Nocy']]]);
  assert.ok(!rank({ volume: 20, publisher: 'Waneko' })[0][1].includes('Zew Nocy'));
});

test('too many matching series: no group, they only lead the other groups', () => {
  const many = Array.from({ length: MAX_NEXT + 1 }, (_, i) => S(`s${i}`));
  const all = [S('a'), ...many];
  const stored = [V('a', 7, '9788384341810'), V('s3', 1, '9788384340196'), ...many.map(s => V(s.id, 1))];
  assert.deepEqual(rank({ series: all, volumes: stored, volume: 2 }), [
    ['Ten sam prefiks ISBN', ['s3', 'a']], ['Wydawca: Studio JG', ['s0', 's1', 's2', 's4', 's5']],
  ]);
  const five = rank({ series: all.slice(0, -1), volumes: stored, volume: 2 });
  assert.deepEqual(five[0], ['Pasuje: kolejny tom 2', ['s0', 's1', 's2', 's3', 's4']]);
});

test('a title from a catalogue goes before the number, one from a photo after it', () => {
  const titles = titleSource => rank({ volume: 20, similar: [series[5]], titleSource }).map(([title]) => title).slice(0, 2);
  for (const source of ['bn', 'openlibrary']) assert.deepEqual(titles(source), ['Najbardziej podobne', 'Pasuje: kolejny tom 20']);
  for (const source of ['photo', null]) assert.deepEqual(titles(source), ['Pasuje: kolejny tom 20', 'Najbardziej podobne']);
});

test('order of all groups, nothing twice, deleted series skipped', () => {
  const groups = rank({ volume: 20, similar: [series[5]], recent: ['Obca', 'deleted', 'Zew Nocy', 'Moja Gwiazda'] });
  assert.deepEqual(groups, [
    ['Pasuje: kolejny tom 20', ['Zew Nocy']], ['Najbardziej podobne', ['Spice & Wolf']], ['Z tej sesji', ['Moja Gwiazda', 'Obca']],
    ['Ten sam prefiks ISBN', ['Kindergarten Wars', 'Rozkwitając z tobą']], ['Wydawca: Studio JG', ['Inna']],
  ]);
});

test('volumes not read: the list as before', () => {
  assert.deepEqual(rank({ volumes: [], volume: 20, recent: ['Zew Nocy'] }), [
    ['Z tej sesji', ['Zew Nocy']], ['Wydawca: Studio JG', ['Inna', 'Kindergarten Wars', 'Moja Gwiazda', 'Rozkwitając z tobą', 'Spice & Wolf']],
  ]);
  assert.deepEqual(rank({ volumes: [], publisher: null }), []);
});
