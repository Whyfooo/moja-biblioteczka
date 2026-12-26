import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFormatMm, parseIsbn, parsePages, parseRowMm, parseSpineMm } from '../js/inputs.js';

const cases = (parse, valid, invalid) => {
  for (const [text, value] of valid) assert.equal(parse(text), value, text);
  for (const text of ['', '  ']) assert.equal(parse(text), null);
  for (const text of invalid) assert.equal(parse(text), undefined, text);
};

test('parseSpineMm: fractions with a dot or a comma, 1 to 99', () => {
  cases(parseSpineMm, [['12', 12], [' 12.5 ', 12.5], ['12,5', 12.5], ['1', 1], ['99', 99]],
    ['0', '0.5', '99.1', '100', '12.55', '12.', '-5', '1e1', 'abc', '12 mm']);
});

test('parseFormatMm: rejects centimetres typed by mistake', () => {
  cases(parseFormatMm, [['190', 190], ['128,5', 128.5]], ['19', '49.9', '501', '1900', 'x']);
});

test('parseRowMm: a row of volumes', () => {
  cases(parseRowMm, [['185', 185], ['5', 5], ['320,5', 320.5], ['999', 999]], ['4', '1000', '18,55', '185 mm']);
});

test('parsePages', () => {
  cases(parsePages, [['196', 196], ['1', 1]], ['0', '12.5', '10000', '-1', '151, [45]']);
});

test('parseIsbn: check digit, dashes, ISBN-10 converted to 13 digits', () => {
  cases(parseIsbn, [
    ['9788365229939', '9788365229939'], ['978-83-8001-208-0', '9788380012080'], ['9781975324193', '9781975324193'],
    ['0-306-40615-2', '9780306406157'], ['080442957x', '9780804429573'],
  ], ['9788365229933', '0306406153', '1234567890123', '978836522993', 'abc', '978836522993X']);
});
