// Decides what happens after each answer during a scan. No DOM or network access, so Node can test it.
// Answers come from outside (model, catalogues), so every value is checked here before the page uses it.
import { parseIsbn } from './inputs.js';

/**
 * What is known about the scanned volume. `source` ('bn', 'openlibrary' or null) is the origin of pages and heightMm,
 * `volumeSource` and `titleSource` ('bn', 'openlibrary', 'photo' or null) of the volume number and the title. `seriesIsbns` belong to the whole series,
 * `unclearIsbns` are numbers from the same record that still have to be checked.
 */
export function newDraft(values = {}) {
  return {
    isbn: null, source: null, title: null, titleSource: null, volume: null, volumeSource: null, volumeTitle: null, publishers: [],
    pages: null, heightMm: null, seriesIsbns: [], unclearIsbns: [], ...values,
  };
}

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = value => (typeof value === 'string' && value.trim()) || null;
const isbn = value => (typeof value === 'string' && parseIsbn(value)) || null;
const positive = value => (Number.isFinite(value) && value > 0 ? value : null);
const volumeNumber = value => (Number.isFinite(value) && value >= 0 ? value : null);
const unique = values => [...new Set(values)];

/** Checked answer of POST /scan, or null when it is not an object. */
export function readScan(raw) {
  if (!isObject(raw)) return null;
  const isbns = unique((Array.isArray(raw.isbns) ? raw.isbns : []).map(isbn).filter(Boolean)).slice(0, 5);
  return {
    title: text(raw.title),
    volume: volumeNumber(raw.volume),
    publisher: text(raw.publisher),
    isbns,
    isbnsRead: Math.max(isbns.length, Number.isInteger(raw.isbnsRead) ? raw.isbnsRead : 0),
    barcodeIsbn: isbn(raw.barcodeIsbn),
  };
}

/** Adds what the model read from a photo, only where nothing better is known. */
export function withPhoto(draft, scan) {
  if (!scan) return draft;
  const useVolume = draft.volume === null && scan.volume !== null;
  return {
    ...draft,
    title: draft.title ?? scan.title,
    titleSource: draft.title === null && scan.title !== null ? 'photo' : draft.titleSource,
    volume: useVolume ? scan.volume : draft.volume,
    volumeSource: useVolume ? 'photo' : draft.volumeSource,
    publishers: draft.publishers.length || !scan.publisher ? draft.publishers : [scan.publisher],
  };
}

/** Next step after reading a photo: ask the catalogue, or ask for the front cover. */
export function afterScan(scan) {
  if (scan.isbns.length) return { step: 'lookup', isbns: scan.isbns, barcodeIsbn: scan.barcodeIsbn };
  return { step: 'front', draft: newDraft(), badIsbns: scan.isbnsRead };
}

/** Only the volume number is missing: with it the library can find the volume in its series. */
export const needsNumber = draft => draft.volume === null && draft.seriesIsbns.length > 0;

/** Next step after the front cover: the form, or the catalogue when an ISBN turned up there after all. */
export function afterFront(draft, scan) {
  if (draft.isbn === null && scan.isbns.length) return afterScan(scan);
  const read = withPhoto(draft, scan);
  return { step: needsNumber(read) ? 'front' : 'form', draft: read };
}

/** Checked answer of POST /lookup, or null when it has an unknown shape. */
export function readLookup(raw) {
  if (!isObject(raw) || !Array.isArray(raw.results)) return null;
  const results = raw.results.filter(isObject).map(result => {
    const record = isObject(result.record) ? result.record : {};
    const related = (Array.isArray(record.relatedIsbns) ? record.relatedIsbns : []).filter(isObject)
      .map(r => ({ isbn: isbn(r.isbn), series: r.series === true })).filter(r => r.isbn);
    return {
      isbn: isbn(result.isbn),
      kind: ['volume', 'unnumbered', 'series', 'shared'].includes(result.kind) ? result.kind : 'none',
      series: text(record.series),
      volume: volumeNumber(record.volume),
      volumeTitle: text(record.volumeTitle),
      publisher: text(record.publisher),
      pages: positive(record.pages),
      heightMm: positive(record.heightMm),
      related,
    };
  }).filter(result => result.isbn);
  return { chosen: isbn(raw.chosen), results };
}

function bnDraft(result, results) {
  // A series ISBN printed next to the barcode counts too, but the record knows better which series it is.
  const printed = results.filter(r => r.kind === 'series').map(r => r.isbn);
  const inRecord = result.related.map(r => r.isbn);
  const seriesIsbns = result.related.length
    ? result.related.filter(r => r.series || printed.includes(r.isbn)).map(r => r.isbn)
    : printed;
  return newDraft({
    isbn: result.isbn, source: 'bn', title: result.series, titleSource: result.series && 'bn', volumeTitle: result.volumeTitle,
    volume: result.volume, volumeSource: result.volume === null ? null : 'bn',
    publishers: result.publisher ? [result.publisher] : [], pages: result.pages, heightMm: result.heightMm,
    seriesIsbns, unclearIsbns: inRecord.filter(i => !seriesIsbns.includes(i)),
  });
}

/** Next step after the National Library answered. `barcodeIsbn` is only a hint. */
export function afterLookup({ chosen, results }, barcodeIsbn = null) {
  const books = results.filter(r => r.kind === 'volume' || r.kind === 'unnumbered');
  const picked = books.find(r => r.isbn === chosen);
  if (picked) return { step: 'form', draft: bnDraft(picked, results) };
  if (books.length) {
    const numbered = books.filter(r => r.kind === 'volume');
    return { step: 'pick', drafts: (numbered.length ? numbered : books).map(r => bnDraft(r, results)) };
  }

  const unknown = results.filter(r => r.kind === 'none').map(r => r.isbn);
  // A shared number is the ISBN of one volume that the library lists in several, so only the volume number is missing.
  const shared = results.filter(r => r.kind === 'shared');
  const series = [...results.filter(r => r.kind === 'series'), ...shared];
  const own = [...unknown, ...shared.map(r => r.isbn)];
  if (!series.length) return unknown.length ? { step: 'openlibrary', isbns: unknown } : { step: 'front', draft: newDraft() };
  // A new release: the library knows the series, but not this volume yet.
  return {
    step: 'front',
    draft: newDraft({
      isbn: own.length === 1 ? own[0] : own.find(i => i === barcodeIsbn) ?? null,
      title: series[0].series, titleSource: series[0].series && 'bn', publishers: series[0].publisher ? [series[0].publisher] : [],
      seriesIsbns: unique(series.flatMap(r => (r.kind === 'series' ? [r.isbn] : r.related.filter(i => i.series).map(i => i.isbn)))),
    }),
  };
}

/** Checked answer of POST /series (one portion), or null when it has an unknown shape. `next` starts the next portion, null = the last one. */
export function readPortion(raw) {
  if (!isObject(raw) || !Array.isArray(raw.records)) return null;
  return {
    records: raw.records.filter(isObject).map(r => ({
      volume: volumeNumber(r.volume),
      volumeTitle: text(r.volumeTitle),
      year: positive(r.year),
      pages: positive(r.pages),
      heightMm: positive(r.heightMm),
      isbns: (Array.isArray(r.isbns) ? r.isbns : []).filter(isObject).map(i => ({ isbn: isbn(i.isbn), series: i.series === true })).filter(i => i.isbn),
    })),
    next: typeof raw.next === 'string' && /^\d{1,18}$/.test(raw.next) ? raw.next : null,
  };
}

/** Next step after Open Library answered. `books` come from parseOpenLibrary. */
export function afterOpenLibrary(isbns, books, barcodeIsbn = null) {
  const drafts = books.map(book => newDraft({
    isbn: book.isbn, source: 'openlibrary', title: book.title, titleSource: 'openlibrary', publishers: book.publishers, pages: book.pages,
    volume: book.volume, volumeSource: book.volume === null ? null : 'openlibrary',
  }));
  if (drafts.length === 1) return { step: 'form', draft: drafts[0] };
  if (drafts.length) return { step: 'pick', drafts };
  // Nobody knows the number, but it is valid, so it stays for the form.
  return {
    step: 'front',
    draft: newDraft({ isbn: isbns.length === 1 ? isbns[0] : isbns.find(i => i === barcodeIsbn) ?? null }),
  };
}

/** Moves the numbers that turned out to be series ISBNs. `lookup` is the answer about `draft.unclearIsbns`. */
export function withCheckedIsbns(draft, lookup) {
  const series = lookup.results.filter(r => r.kind === 'series').map(r => r.isbn);
  return {
    ...draft,
    seriesIsbns: unique([...draft.seriesIsbns, ...draft.unclearIsbns.filter(i => series.includes(i))]),
    unclearIsbns: [],
  };
}

/** Keeps what earlier steps found out about the same book (its series, ISBN), where the new draft knows nothing. */
export function keepKnown(known, draft) {
  const seriesIsbns = unique([...draft.seriesIsbns, ...known.seriesIsbns]).filter(i => i !== draft.isbn);
  return {
    ...draft,
    isbn: draft.isbn ?? known.isbn,
    title: draft.title ?? known.title,
    titleSource: (draft.title === null ? known : draft).titleSource,
    publishers: draft.publishers.length ? draft.publishers : known.publishers,
    seriesIsbns,
    unclearIsbns: draft.unclearIsbns.filter(i => !seriesIsbns.includes(i)),
  };
}

/** Why the owner has to photograph the front. `badIsbns`: how many numbers were misread, undefined when some were valid. */
export function frontNote(draft, badIsbns) {
  if (badIsbns !== undefined) {
    const word = badIsbns === 1 ? 'numer' : badIsbns < 5 ? 'numery' : 'numerów';
    return `Nie znalazłam ISBN-u, zeskanuj przód.${badIsbns ? ` Odczytano ${badIsbns} ${word}, poprawne 0.` : ''}`;
  }
  if (draft.seriesIsbns.length) {
    return `Znam serię${draft.title ? ` „${draft.title}”` : ''}, ale nie numer tomu. Wpisz go albo zeskanuj przód.`;
  }
  return draft.isbn ? `Katalogi nie znają numeru ${draft.isbn}. ${draft.volume === null ? 'Wpisz numer tomu albo zeskanuj' : 'Zeskanuj'} przód.` : 'Nie wiem, co to za tom. Zeskanuj przód.';
}

/**
 * An error with a message for the owner. `code` is an HTTP status, 'offline', 'timeout', 'answer', 'old-format', 'photo', 'camera'
 * or 'camera-denied'.
 */
export class ScanError extends Error {
  constructor(code, service = 'worker') {
    super(errorMessage(code, service));
    this.code = code;
  }
}

const OLD_FORMAT = 'Ta seria ma w bazie dokumenty w nieobsługiwanym formacie, więc niczego nie zapiszę. Ich listę pokazuje panel.';
const MESSAGES = {
  offline: 'Brak połączenia. Sprawdź internet i spróbuj ponownie.',
  timeout: 'Serwer nie odpowiedział na czas. Spróbuj ponownie.',
  answer: 'Serwer odpowiedział w nieznany sposób. Spróbuj ponownie, a jeśli to nie pomoże, wypełnij formularz ręcznie.',
  'old-format': OLD_FORMAT,
  photo: 'Nie udało się otworzyć zdjęcia. Wybierz plik JPEG, PNG albo WebP.',
  webp: 'Ta przeglądarka nie zapisuje obrazów WebP. Użyj Chrome albo Firefoksa.',
  camera: 'Nie udało się włączyć kamery. Użyj „Zrób zdjęcie”.',
  'camera-denied': 'Przeglądarka nie ma zgody na kamerę. Włącz ją w ustawieniach strony albo użyj „Zrób zdjęcie”.',
  400: 'Serwer nie przyjął tych numerów ISBN. Wpisz ISBN ręcznie.',
  401: 'Sesja wygasła. Zaloguj się ponownie.',
  403: 'To konto nie ma dostępu do skanera.',
  413: 'Zdjęcie jest za duże. Zrób je jeszcze raz.',
  415: 'Serwer nie rozpoznał formatu zdjęcia. Zrób je jeszcze raz.',
  500: 'Skaner nie jest skonfigurowany na serwerze (brak klucza Mistrala).',
};
const SERVICES = { scan: 'Odczyt okładki (Mistral)', lookup: 'Katalog Biblioteki Narodowej', series: 'Katalog Biblioteki Narodowej', openlibrary: 'Open Library' };

export function errorMessage(code, service) {
  if (code === 502) return `${SERVICES[service] ?? 'Usługa'}: chwilowo nie działa. Spróbuj ponownie.`;
  return MESSAGES[code] ?? `${SERVICES[service] ?? 'Serwer'}: błąd ${code}. Spróbuj ponownie.`;
}

const REPEAT_IS_SAFE = 'Spróbuj ponownie, tom nie zapisze się dwa razy.';
const SAVE_MESSAGES = {
  'permission-denied': 'To konto nie może zapisywać. Zaloguj się na konto właściciela.',
  unauthenticated: 'Sesja wygasła. Wyloguj się i zaloguj ponownie, formularz zostanie.',
  'not-found': 'Tej serii nie ma już w bazie. Wybierz inną.',
  'volume-not-found': 'Tego tomu nie ma już w bazie. Zeskanuj go jeszcze raz.',
  'old-format': OLD_FORMAT,
  timeout: `Serwer nie odpowiedział i nie wiem, czy tom się zapisał. ${REPEAT_IS_SAFE}`,
};

/** Message after a failed save. `code` comes from Firestore, or is 'timeout'. */
export const saveErrorMessage = code => SAVE_MESSAGES[code] ?? `Nie zapisano, brak odpowiedzi z bazy. Sprawdź internet. ${REPEAT_IS_SAFE}`;
