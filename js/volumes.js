// Volume input logic for the admin panel. No DOM or network access, so Node can test it.
import { SPINE_HINT, parseSpineMm } from './inputs.js';

/** One batch, so a bulk add is saved completely or not at all. */
export const MAX_BULK_VOLUMES = 500;

/** Polish plural: 1 tom, 2 tomy, 5 tomów. */
export function volumesWord(count) {
  if (count === 1) return 'tom';
  const tens = count % 100, ones = count % 10;
  return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? 'tomy' : 'tomów';
}

/** Text of a number field -> volume number: whole or half (6.5 or 6,5), 0 or more. Anything else gives null. */
export function parseVolumeNumber(text) {
  const value = text.trim();
  return /^\d{1,6}([.,]5)?$/.test(value) ? Number(value.replace(',', '.')) : null;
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
 * Parses the bulk field. Accepted lines: "5", "6.5", "1-13" (whole numbers, spaces around the dash allowed),
 * "5 12.5" (number and spine thickness in mm). A volume number takes only a dot, because "6,5" could mean volumes 6 and 5.
 * Repeated numbers are merged and an explicit thickness beats the default one.
 * Returns { entries: [{ num, width }], errors: [text] }. With any error the caller must not save anything.
 * `width` is the spine thickness. The name stays until phase C, because a cached admin.html may still read it.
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

    if (/^\d+,5(\s|$)/.test(line)) return fail('numer tomu połówkowego zapisz z kropką, np. 6.5.');
    const single = line.match(/^(\d{1,6}(?:\.5)?)(?:\s+([\d.,]+))?$/);
    if (!single) return fail('niezrozumiały zapis.');
    const num = Number(single[1]);
    const width = parseSpineMm(single[2] ?? '');
    if (width === undefined) return fail(`zła grubość grzbietu: ${SPINE_HINT}.`);
    const previous = widths.get(num) ?? null;
    if (width !== null && previous !== null && width !== previous) {
      return fail(`tom ${num} ma już w tym wpisie inną grubość (${previous} mm).`);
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
