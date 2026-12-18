// Pure logic for scripts/migrate-v2.mjs. Documents have the backup shape: { id, data }.
// Keep it: backups from before 16.12.2026 are in v1, and the pages read only v2, so after restoring one the migration is needed again.
// Note the names: v1 `width` is the spine (now spineMm), v2 `widthMm` is the cover.
import { SCHEMA_VERSION } from '../../js/schema.js';
import { diffWithBackup } from './diff.mjs';

/**
 * Half volumes that v1 stores multiplied by ten. An explicit list approved by the owner, never a rule:
 * Bleach 71 and volumes 15, 25, 35 of other series are real numbers.
 */
export const HALF_VOLUMES = {
  AaB61mG9uzxIbqG6H8aW: { from: 65, to: 6.5 }, // Oregairu
  '5PgJGmHKhb2jhxE1wxxU': { from: 75, to: 7.5 }, // Oregairu
};

/**
 * Volume data in the v2 shape. v2 data is returned as it is. Extra keys are kept.
 * An unusable v1 width becomes null (unknown thickness).
 */
export function volumeToV2(id, data) {
  if (data.schemaVersion >= SCHEMA_VERSION) return data;
  const { width, ...rest } = data;
  const half = Object.hasOwn(HALF_VOLUMES, id) ? HALF_VOLUMES[id] : null;
  const spineMm = Number.isFinite(width) && width > 0 ? width : null;
  return {
    ...rest,
    volNumber: half && half.from === data.volNumber ? half.to : data.volNumber,
    spineMm,
    heightMm: null,
    widthMm: null,
    pages: null,
    isbn: null,
    sources: spineMm === null ? {} : { spineMm: 'manual' },
    schemaVersion: SCHEMA_VERSION,
  };
}

/** Series data in the v2 shape. v2 data is returned as it is. */
export function seriesToV2(data) {
  if (data.schemaVersion >= SCHEMA_VERSION) return data;
  return { ...data, heightMm: null, widthMm: null, sources: {}, schemaVersion: SCHEMA_VERSION };
}

const V2_VOLUME_FIELDS = ['spineMm', 'heightMm', 'widthMm', 'pages', 'isbn', 'sources'];
const V2_SERIES_FIELDS = ['heightMm', 'widthMm', 'sources'];
const isVolumeNumber = value => Number.isFinite(value) && value >= 0 && Number.isInteger(value * 2);

/** Reasons why a document cannot be migrated safely, or why a v2 document is not complete. */
function documentProblems(collection, { id, data }) {
  const v2Fields = collection === 'volumes' ? V2_VOLUME_FIELDS : V2_SERIES_FIELDS;
  const problems = [];
  if (Object.hasOwn(data, 'schemaVersion') && data.schemaVersion !== SCHEMA_VERSION) {
    return [`nieznana wersja schematu: ${JSON.stringify(data.schemaVersion)}`];
  }
  if (data.schemaVersion === SCHEMA_VERSION) {
    const missing = v2Fields.filter(field => !Object.hasOwn(data, field));
    if (missing.length) problems.push(`dokument v2 bez pól: ${missing.join(', ')}`);
    if (collection === 'volumes' && Object.hasOwn(data, 'width')) {
      problems.push('dokument v2 ma stare pole width (zapis ze starej karty?). Sprawdź numer i grubość tomu w panelu, a pole width usuń w konsoli Firebase');
    }
  } else {
    const early = v2Fields.filter(field => Object.hasOwn(data, field));
    if (early.length) problems.push(`dokument v1 ma już pola v2: ${early.join(', ')}`);
    if (collection === 'volumes' && !(Number.isFinite(data.width) && data.width > 0)) {
      problems.push(`zła grubość width: ${JSON.stringify(data.width)}`);
    }
    const half = Object.hasOwn(HALF_VOLUMES, id) ? HALF_VOLUMES[id] : null;
    if (collection === 'volumes' && half && data.volNumber !== half.from && data.volNumber !== half.to) {
      problems.push(`tom z listy połówek ma numer ${data.volNumber}, a nie ${half.from}`);
    }
  }
  if (collection === 'volumes' && !isVolumeNumber(data.volNumber)) {
    problems.push(`zły numer tomu: ${JSON.stringify(data.volNumber)}`);
  }
  return problems;
}

/**
 * Plans the migration of { series, volumes }. Returns:
 *   target: the expected state afterwards,
 *   changes: updates leading to it, in the format of diffWithBackup,
 *   skipped: how many documents are v2 already,
 *   problems: texts; with any of them nothing may be written.
 */
export function planMigration(state) {
  const all = [...state.series, ...state.volumes];
  const target = {
    series: state.series.map(({ id, data }) => ({ id, data: seriesToV2(data) })),
    volumes: state.volumes.map(({ id, data }) => ({ id, data: volumeToV2(id, data) })),
  };
  return {
    target,
    changes: diffWithBackup(state, target),
    skipped: all.filter(d => d.data.schemaVersion === SCHEMA_VERSION).length,
    problems: ['series', 'volumes'].flatMap(collection => state[collection]
      .flatMap(d => documentProblems(collection, d).map(text => `${collection}/${d.id}: ${text}`))),
  };
}

/** Control totals for v1, v2 and mixed states. Only the sum of volume numbers may change, by the listed half volumes. */
export function totals({ series, volumes }) {
  const data = volumes.map(v => v.data);
  const sum = values => Math.round(values.reduce((a, b) => a + b, 0) * 10) / 10;
  return {
    'serie': series.length,
    'tomy': volumes.length,
    'suma grubości (mm)': sum(data.map(v => v.spineMm ?? v.width ?? 0)),
    'suma numerów': sum(data.map(v => v.volNumber)),
    'przeczytane': data.filter(v => v.read).length,
    'z okładką': data.filter(v => v.coverUrl).length,
    'z polem note': data.filter(v => Object.hasOwn(v, 'note')).length,
  };
}
