// Series order logic. No imports, DOM or network access, so Node can test it.

/**
 * Moves a series to a drop target: { caseIdx, before: id }, { caseIdx, after: id }, or { caseIdx } for the end.
 * `cases` holds arrays of series IDs, one per bookcase, and is not modified.
 * Returns new arrays, or null when nothing changes (same place, or an ID that is not there).
 */
export function moveSeries(cases, seriesId, { caseIdx, before, after }) {
  const from = cases.findIndex(ids => ids.includes(seriesId));
  const anchor = before ?? after;
  if (from === -1 || !cases[caseIdx] || anchor === seriesId) return null;

  // The anchor is looked up after taking the series out, so its index is already the final one.
  const result = cases.map(ids => ids.filter(id => id !== seriesId));
  const target = result[caseIdx];
  let index = target.length;
  if (anchor !== undefined) {
    index = target.indexOf(anchor);
    if (index === -1) return null;
    if (before === undefined) index++;
  }
  target.splice(index, 0, seriesId);
  return from === caseIdx && cases[from].indexOf(seriesId) === index ? null : result;
}

/** Order for a new series at the end: one more than the highest order in use. */
export function nextOrder(series) {
  return Math.max(-1, ...series.map(s => s.order).filter(Number.isFinite)) + 1;
}

/** Order field: empty means the end, a whole number (0 or more) is used as it is, anything else gives null. */
export function parseOrder(text, series) {
  const value = text.trim();
  if (!value) return nextOrder(series);
  return /^\d{1,6}$/.test(value) ? Number(value) : null;
}
