// Parsers for admin form fields. No imports, DOM or network access, so Node can test them.
// Every parser returns the value, null for an empty field, or undefined when the text is not valid.

function parseMm(text, min, max) {
  const value = text.trim();
  if (!value) return null;
  if (!/^\d{1,3}([.,]\d)?$/.test(value)) return undefined;
  const mm = Number(value.replace(',', '.'));
  return mm >= min && mm <= max ? mm : undefined;
}

export const SPINE_HINT = 'liczba od 1 do 99 mm, najwyżej jedno miejsce po przecinku';
export const FORMAT_HINT = 'liczba od 50 do 500 mm, najwyżej jedno miejsce po przecinku';

/** Spine thickness in mm. */
export const parseSpineMm = text => parseMm(text, 1, 99);

/** Height or width of the book format in mm. The lower limit catches centimetres typed by mistake. */
export const parseFormatMm = text => parseMm(text, 50, 500);

export const ROW_HINT = 'liczba od 5 do 999 mm, najwyżej jedno miejsce po przecinku';
/** Width of a whole row of volumes in mm. */
export const parseRowMm = text => parseMm(text, 5, 999);

/** Page count. */
export function parsePages(text) {
  const value = text.trim();
  if (!value) return null;
  return /^[1-9]\d{0,3}$/.test(value) ? Number(value) : undefined;
}

const isbn13CheckDigit = digits => {
  const sum = [...digits.slice(0, 12)].reduce((total, digit, i) => total + digit * (i % 2 ? 3 : 1), 0);
  return String((10 - (sum % 10)) % 10);
};

/** ISBN-13 or ISBN-10 with a correct check digit, spaces and dashes allowed. Always returned as 13 digits. */
export function parseIsbn(text) {
  const value = text.replace(/[\s\-–]/g, '').toUpperCase();
  if (!value) return null;
  if (/^97[89]\d{10}$/.test(value)) return isbn13CheckDigit(value) === value[12] ? value : undefined;
  if (!/^\d{9}[\dX]$/.test(value)) return undefined;
  const sum = [...value].reduce((total, digit, i) => total + (digit === 'X' ? 10 : Number(digit)) * (10 - i), 0);
  if (sum % 11) return undefined;
  const digits = `978${value.slice(0, 9)}`;
  return digits + isbn13CheckDigit(digits);
}
