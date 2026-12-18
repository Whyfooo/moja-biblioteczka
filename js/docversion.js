// Guard against documents in another format than the pages know (for example v1 restored from an old backup).
// They are never drawn and never changed. No DOM or network access, so Node can test it.
import { SCHEMA_VERSION } from './schema.js';

export const isCurrent = data => data?.schemaVersion === SCHEMA_VERSION;

/** Documents -> { current, skipped }. Pages use only `current` and say how many were skipped. */
export function splitByVersion(docs) {
  return { current: docs.filter(isCurrent), skipped: docs.filter(d => !isCurrent(d)) };
}

const PLURAL = new Intl.PluralRules('pl');
const DOCUMENTS = { one: 'dokument', few: 'dokumenty' };

/** "Pominięto 2 dokumenty w nieobsługiwanym formacie.", or '' when nothing was skipped. */
export const skippedText = count =>
  (count ? `Pominięto ${count} ${DOCUMENTS[PLURAL.select(count)] ?? 'dokumentów'} w nieobsługiwanym formacie.` : '');

/**
 * Returns the documents when all of them are current, otherwise throws an error with the code 'old-format'. For decisions about a write:
 * there skipping would be wrong, because for example a skipped volume could be added for the second time.
 */
export function requireCurrent(docs) {
  const { skipped } = splitByVersion(docs);
  if (skipped.length) throw Object.assign(new Error(`ta seria ma dokumenty w nieobsługiwanym formacie (${skipped.length}). Zobacz listę na górze panelu.`), { code: 'old-format' });
  return docs;
}

/** Rows of the list in the panel: [{ collection, id, label, version }]. `names` maps series IDs to names. */
export function describeSkipped({ series, volumes }, names) {
  const version = d => (d.schemaVersion === undefined ? 'brak' : JSON.stringify(d.schemaVersion));
  return [
    ...series.map(d => ({ collection: 'series', id: d.id, label: String(d.name ?? 'bez nazwy'), version: version(d) })),
    ...volumes.map(d => ({ collection: 'volumes', id: d.id, label: `${names.get(d.seriesId) ?? d.seriesId}, tom ${d.volNumber}`, version: version(d) })),
  ];
}
