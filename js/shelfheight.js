// How high a volume is drawn on the shelf: 1 px = 1 mm. No imports, DOM or network access, so Node can test it.

/** For volumes whose height nobody knows. Only for drawing: never saved to the database. */
export const DEFAULT_HEIGHT_MM = 190;

/** Sources that are not a measurement of this copy, with the name shown to people. The National Library gives whole centimetres. */
const APPROXIMATE = { bn: 'BN', openlibrary: 'Open Library', estimate: 'szacunek' };

/** The same limits as in the panel, so a broken document cannot stretch the whole shelf. */
const isHeight = value => Number.isFinite(value) && value >= 50 && value <= 500;

/**
 * The first known height: of the volume, then of its series, then the default.
 * Returns { heightMm, source }: `source` is the stored one ('manual', 'photo', 'bn'...), or null when the height is unknown.
 * A height stored without a source counts as measured.
 */
export function drawnHeight(volume, series) {
  for (const document of [volume, series]) {
    if (isHeight(document?.heightMm)) return { heightMm: document.heightMm, source: document.sources?.heightMm ?? 'manual' };
  }
  return { heightMm: DEFAULT_HEIGHT_MM, source: null };
}

/** Note for the popup when the drawn height is not a measurement, otherwise ''. */
export function heightNote({ heightMm, source }) {
  if (source === null) return `Wysokość nieznana, rysuję ${heightMm} mm`;
  const name = Object.hasOwn(APPROXIMATE, source) ? APPROXIMATE[source] : null;
  return name ? `Wysokość ok. ${String(heightMm).replace('.', ',')} mm (${name})` : '';
}
