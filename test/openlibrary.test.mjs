import test from 'node:test';
import assert from 'node:assert/strict';
import { openLibraryUrl, parseOpenLibrary, splitTitle } from '../js/openlibrary.js';

const A = '9780316339155', B = '9781421539645';
const answer = (isbn, details) => ({ [`ISBN:${isbn}`]: { details } });

test('url asks for all numbers at once', () => {
  assert.equal(openLibraryUrl([A, B]), `https://openlibrary.org/api/books?bibkeys=ISBN:${A},ISBN:${B}&format=json&jscmd=details`);
});

test('splitTitle: marked numbers, trailing numbers, names made of numbers', () => {
  const cases = [
    ['Lorem Ipsum, Vol. 3 (light novel)', 'Lorem Ipsum', 3],
    ['Lorem Ipsum (Manga) Volume 12', 'Lorem Ipsum', 12],
    ['Lorem Ipsum, Vol. 10.5', 'Lorem Ipsum', 10.5],
    ['Lorem Ipsum #4', 'Lorem Ipsum', 4],
    ['Is It Lorem? 1', 'Is It Lorem?', 1],
    ['Lorem -Ipsum Dolor-, Vol. 2', 'Lorem -Ipsum Dolor', 2],
    ['86', '86', null],
    ['Lorem 2021', 'Lorem 2021', null],
    ['Lorem, Vol. 1-2', 'Lorem, Vol. 1-2', null],
    ['Lorem Ipsum', 'Lorem Ipsum', null],
  ];
  for (const [input, title, volume] of cases) assert.deepEqual(splitTitle(input), { title, volume }, input);
});

test('number from the title, the subtitle or the series field; marked beats trailing', () => {
  const volume = details => parseOpenLibrary(answer(A, details), [A])[0].volume;
  assert.equal(volume({ title: 'Lorem 1' }), 1);
  assert.equal(volume({ title: 'Lorem', subtitle: 'Black Edition, Vol. 2' }), 2);
  assert.equal(volume({ title: 'Lorem', series: ['Lorem: Black Edition #3'] }), 3);
  assert.equal(volume({ title: 'Lorem 100', subtitle: 'Volume 4' }), 4);
  assert.equal(volume({ title: 'Lorem' }), null);
});

test('values: publishers, pages, anything malformed is dropped', () => {
  assert.deepEqual(parseOpenLibrary(answer(A, { title: ' Lorem  Ipsum ', number_of_pages: 278, publishers: ['X LLC', 5, 'Y'] }), [A]), [
    { isbn: A, title: 'Lorem Ipsum', volume: null, publishers: ['X LLC', 'Y'], pages: 278 },
  ]);
  for (const pages of ['278', 0, -1, 2.5, 10000]) {
    assert.equal(parseOpenLibrary(answer(A, { title: 'L', number_of_pages: pages }), [A])[0].pages, null);
  }
});

test('nothing found, another number, no title, wrong answer', () => {
  assert.deepEqual(parseOpenLibrary({}, [A]), []);
  assert.deepEqual(parseOpenLibrary(answer(B, { title: 'L' }), [A]), []);
  assert.deepEqual(parseOpenLibrary(answer(A, { publishers: ['X'] }), [A]), []);
  assert.deepEqual(parseOpenLibrary({ [`ISBN:${A}`]: null }, [A]), []);
  for (const raw of [null, [], '<html>', 5]) assert.throws(() => parseOpenLibrary(raw, [A]), TypeError);
});
