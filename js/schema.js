// Data model v2: building documents. No imports, DOM or network access: pages, scripts and tests share it.
// The model is described in ARCHITECTURE.md. Documents in another format are handled by js/docversion.js.

export const SCHEMA_VERSION = 2;

/** Fields whose origin is kept in `sources`: 'manual', 'bn', 'openlibrary' or 'estimate'. */
const SOURCED_FIELDS = ['spineMm', 'heightMm', 'widthMm', 'pages'];

/**
 * Fields to save after editing a document by hand, with matching `sources`: a changed value becomes 'manual',
 * an unchanged one keeps its source, an empty one (null) loses it. `current` is the stored document.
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
