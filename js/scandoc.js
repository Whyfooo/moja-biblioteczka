// Scan form -> documents to save (data model v2). No DOM or network access, so Node can test it.
import { requireCurrent } from './docversion.js';
import { FORMAT_HINT, SPINE_HINT, parseFormatMm, parseIsbn, parsePages, parseSpineMm } from './inputs.js';
import { newSeries, newVolume, withManualSources } from './schema.js';
import { parseVolumeNumber } from './volumes.js';

const VOLUME_FIELDS = {
  volNumber: [text => parseVolumeNumber(text) ?? undefined, 'Podaj numer tomu: liczba całkowita lub połówkowa, np. 6 albo 6.5.'],
  isbn: [parseIsbn, 'Zły ISBN: potrzebne 13 lub 10 cyfr z poprawną cyfrą kontrolną.'],
  pages: [parsePages, 'Liczba stron musi być liczbą całkowitą od 1 do 9999.'],
  spineMm: [parseSpineMm, `Zła grubość grzbietu: ${SPINE_HINT}.`],
  heightMm: [parseFormatMm, `Zła wysokość: ${FORMAT_HINT}.`],
};

const asText = value => (value === null ? '' : String(value));

/** First texts of the form. `publisher` is already in the owner's spelling (matchPublisher). */
export function formTexts(draft, publisher) {
  return {
    volNumber: asText(draft.volume), spineMm: '', isbn: asText(draft.isbn), pages: asText(draft.pages), heightMm: asText(draft.heightMm),
    read: false, remember: true,
    name: asText(draft.title), shortName: '', type: '', lang: '', publisher, spineColor: '#4a7a5a', spineTextColor: '#c8f0d8',
  };
}

/** Texts of the form fields -> { values, errors }, both keyed by field. Save only when `errors` is empty. */
export function readFields(texts) {
  const values = {}, errors = {};
  for (const [field, [parse, message]] of Object.entries(VOLUME_FIELDS)) {
    if (!Object.hasOwn(texts, field)) continue;
    values[field] = parse(texts[field]);
    if (values[field] === undefined) errors[field] = message;
  }
  return { values, errors };
}

/** Errors of the new series part, keyed by field. Type and language have no default, so both must be chosen. */
export function checkNewSeries({ name, type, lang }) {
  return {
    ...(!name.trim() && { name: 'Podaj nazwę serii.' }),
    ...(!type && { type: 'Wybierz typ.' }),
    ...(!lang && { lang: 'Wybierz język.' }),
  };
}

// The proposed value with its source. withManualSources then turns a corrected value into 'manual' and keeps an accepted one.
const proposal = (field, value, source) => (value === null || !source ? {} : { [field]: value, sources: { [field]: source } });

/** Complete v2 document of the volume. */
export function volumeDocument(draft, { seriesId, volNumber, isbn, pages, spineMm, read }) {
  return {
    ...newVolume({ seriesId, volNumber, read }),
    ...withManualSources(proposal('pages', draft.pages, draft.source), { spineMm, pages }),
    isbn,
  };
}

/** Complete v2 document of a new series. `seriesIsbns` is stored only when there is something to store. */
export function seriesDocument(draft, { name, shortName, type, lang, publisher, heightMm, order, spineColor, spineTextColor }, seriesIsbns) {
  return {
    ...newSeries({
      name: name.trim(), shortName: shortName.trim() || name.trim(), type, lang, publisher: publisher.trim(), order, spineColor, spineTextColor,
    }),
    ...withManualSources(proposal('heightMm', draft.heightMm, draft.source), { heightMm, widthMm: null }),
    ...(seriesIsbns.length && { seriesIsbns }),
  };
}

/**
 * Fields to update in an existing series, or null when there is nothing to change. `current` must be fresh:
 * a height that is already there is never replaced, and known series ISBNs are kept.
 */
export function seriesPatch(current, draft, { heightMm, seriesIsbns }) {
  requireCurrent([current]);
  const patch = {};
  if ((current.heightMm ?? null) === null && heightMm !== null) {
    const { sources } = withManualSources(proposal('heightMm', draft.heightMm, draft.source), { heightMm });
    Object.assign(patch, { heightMm, sources: { ...current.sources, ...sources } });
  }
  const known = Array.isArray(current.seriesIsbns) ? current.seriesIsbns : [];
  const added = seriesIsbns.filter(isbn => !known.includes(isbn));
  if (added.length) patch.seriesIsbns = [...known, ...new Set(added)];
  return Object.keys(patch).length ? patch : null;
}

/** Warnings about volumes the series already has. `volumes` must be a fresh read. */
export function findDuplicates(volumes, { volNumber, isbn }) {
  const sameIsbn = isbn ? volumes.find(v => v.isbn === isbn) : undefined;
  return [
    ...(volumes.some(v => v.volNumber === volNumber) ? [`Ta seria ma już tom ${volNumber}.`] : []),
    ...(sameIsbn ? [`Ten ISBN ma już tom ${sameIsbn.volNumber} tej serii.`] : []),
  ];
}

/**
 * What one save writes: { volume, newSeries, seriesUpdate }, unused parts are null. `current` is the fresh series, null for a new one.
 * `request`: { volumeId, seriesId, isNewSeries, order, draft, texts, values, seriesIsbns }, where `texts` and `values` come from the form
 * (readFields) and `seriesIsbns` are the ones the owner agreed to store.
 */
export function planSave({ seriesId, order, draft, texts, values, seriesIsbns }, current) {
  const heightMm = values.heightMm ?? null;
  return {
    volume: volumeDocument(draft, { ...values, seriesId, read: texts.read }),
    newSeries: current ? null : seriesDocument(draft, { ...texts, heightMm, order }, seriesIsbns),
    seriesUpdate: current ? seriesPatch(current, draft, { heightMm, seriesIsbns }) : null,
  };
}
