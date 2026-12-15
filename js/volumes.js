// Volume input logic for the admin panel. No imports, DOM or network access, so Node can test it.

/** One batch, so a bulk add is saved completely or not at all. */
export const MAX_BULK_VOLUMES = 500;
const MAX_WIDTH = 99;

/** Polish plural: 1 tom, 2 tomy, 5 tomów. */
export function volumesWord(count) {
  if (count === 1) return 'tom';
  const tens = count % 100, ones = count % 10;
  return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? 'tomy' : 'tomów';
}

/** Text of a number field -> whole number (0 or more), or null. Half volumes: see parseBulkVolumes. */
export function parseVolumeNumber(text) {
  return /^\d{1,6}$/.test(text.trim()) ? Number(text) : null;
}

/** [1, 3, 4, 5] -> "1, 3–5" */
export function formatVolumeNumbers(numbers) {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < sorted.length; i++) {
    const from = sorted[i];
    while (sorted[i + 1] === sorted[i] + 1) i++;
    parts.push(from === sorted[i] ? `${from}` : `${from}–${sorted[i]}`);
  }
  return parts.join(', ');
}

/**
 * Parses the bulk field. Accepted lines: "5", "1-13" (spaces around the dash allowed), "5 12" (number and width in mm).
 * Repeated numbers are merged and an explicit width beats the default one.
 * Returns { entries: [{ num, width }], errors: [text] }. With any error the caller must not save anything.
 * Half volumes (6.5) are rejected until the numbering migration, because the database stores them as 65.
 */
export function parseBulkVolumes(raw, defaultWidth) {
  const widths = new Map(); // num -> explicit width, or null for the default
  const errors = [];

  raw.split('\n').forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) return;
    const fail = reason => errors.push(`Linia ${index + 1} („${line}”): ${reason}`);

    const range = line.match(/^(\d{1,6})\s*[-–]\s*(\d{1,6})$/);
    if (range) {
      const from = Number(range[1]), to = Number(range[2]);
      if (from > to) return fail('początek zakresu jest większy niż koniec.');
      if (to - from >= MAX_BULK_VOLUMES) return fail(`najwyżej ${MAX_BULK_VOLUMES} tomów naraz.`);
      for (let num = from; num <= to; num++) if (!widths.has(num)) widths.set(num, null);
      return;
    }

    const single = line.match(/^(\d{1,6})(?:\s+(\d{1,6}))?$/);
    if (!single) return fail('niezrozumiały zapis.');
    const num = Number(single[1]);
    const width = single[2] === undefined ? null : Number(single[2]);
    if (width !== null && (width < 1 || width > MAX_WIDTH)) return fail(`szerokość musi być od 1 do ${MAX_WIDTH} mm.`);
    const previous = widths.get(num) ?? null;
    if (width !== null && previous !== null && width !== previous) {
      return fail(`tom ${num} ma już w tym wpisie inną szerokość (${previous} mm).`);
    }
    widths.set(num, width ?? previous);
  });

  if (!errors.length && widths.size > MAX_BULK_VOLUMES) {
    errors.push(`Najwyżej ${MAX_BULK_VOLUMES} tomów naraz, a wpis ma ${widths.size}.`);
  }
  const entries = [...widths]
    .map(([num, width]) => ({ num, width: width ?? defaultWidth }))
    .sort((a, b) => a.num - b.num);
  return { entries, errors };
}

/** Splits entries into new ones and numbers the series already has. */
export function splitExisting(entries, existingVolumes) {
  const existing = new Set(existingVolumes.map(v => v.volNumber));
  return {
    toAdd: entries.filter(e => !existing.has(e.num)),
    skipped: entries.filter(e => existing.has(e.num)).map(e => e.num),
  };
}
