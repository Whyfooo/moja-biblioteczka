// Data model v2: mapping from v1 and building documents. No imports, DOM or network access: pages, scripts and tests share it.
// The model is described in ARCHITECTURE.md. Note the names: v1 `width` is the spine (now spineMm), v2 `widthMm` is the cover.

export const SCHEMA_VERSION = 2;

/**
 * Half volumes that v1 stores multiplied by ten. An explicit list approved by the owner, never a rule:
 * Bleach 71 and volumes 15, 25, 35 of other series are real numbers.
 */
export const HALF_VOLUMES = {
  AaB61mG9uzxIbqG6H8aW: { from: 65, to: 6.5 }, // Oregairu
  '5PgJGmHKhb2jhxE1wxxU': { from: 75, to: 7.5 }, // Oregairu
};

/** Fields whose origin is kept in `sources`: 'manual', 'bn', 'openlibrary' or 'estimate'. */
const SOURCED_FIELDS = ['spineMm', 'heightMm', 'widthMm', 'pages'];

/**
 * Volume data in the v2 shape. v2 data is returned as it is. Extra keys, such as the `id` added by docsToArray, are kept.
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

/**
 * Fields to save after editing a document by hand, with matching `sources`: a changed value becomes 'manual',
 * an unchanged one keeps its source, an empty one (null) loses it. `current` is the document in the v2 shape.
 */
export function withManualSources(current, values) {
  const sources = { ...current.sources };
  for (const field of SOURCED_FIELDS) {
    if (!Object.hasOwn(values, field)) continue;
    if (values[field] === null) delete sources[field];
    else if (values[field] !== current[field] || !sources[field]) sources[field] = 'manual';
  }
  return { ...values, sources, schemaVersion: SCHEMA_VERSION };
}

/** Complete v2 document for a new volume. Values typed in the panel count as measured by hand. */
export function newVolume({ seriesId, volNumber, spineMm = null, read = false, coverUrl = '' }) {
  return withManualSources({}, {
    seriesId, volNumber, spineMm, heightMm: null, widthMm: null, pages: null, isbn: null, read, coverUrl,
  });
}

/** Complete v2 document for a new series. */
export function newSeries(fields) {
  return withManualSources({}, { heightMm: null, widthMm: null, ...fields });
}
