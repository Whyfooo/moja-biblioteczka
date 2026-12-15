// Helpers shared by all pages. No imports, DOM or network access, so Node can test them.

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes a value for HTML text. null and undefined become an empty string. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => HTML_ENTITIES[ch]);
}

/**
 * Escapes a value for a quoted HTML attribute.
 * Not enough for URLs (use safeCoverUrl), style (safeColor, spineWidth) or on* handlers (never put data there).
 */
export function escapeAttr(value) {
  return escapeHtml(value);
}

/** Hosts (with port, if not default) that covers may be loaded from. */
export const COVER_HOSTS = ['whyfooo.github.io'];

/**
 * Returns a normalized cover URL, or null unless it is an absolute https: URL on an allowed host.
 * The result is safe inside a quoted CSS url() too: the URL parser leaves ' ( ) \ as they are in
 * some parts of a URL, so they are percent-encoded here.
 */
export function safeCoverUrl(value) {
  if (typeof value !== 'string') return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  if (!COVER_HOSTS.includes(url.host)) return null;
  return url.href.replace(/['()\\]/g, ch => '%' + ch.charCodeAt(0).toString(16).toUpperCase());
}

/** Returns the color if it is #rrggbb, otherwise the fallback. */
export function safeColor(value, fallback) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

/** Spine width in mm, used when the type is not taken into account (single add and edit in admin). */
export const DEFAULT_SPINE_WIDTH = 9;

/** Default spine width in mm for a series type. */
export function defaultSpineWidth(type) {
  return type === 'light novel' ? 13 : DEFAULT_SPINE_WIDTH;
}

/** Stored spine width if it is a positive number, otherwise the default for the type. Always a number. */
export function spineWidth(width, type) {
  return Number.isFinite(width) && width > 0 ? width : defaultSpineWidth(type);
}

/** Firestore query snapshot -> array of plain objects with the document ID in `id`. */
export function docsToArray(snapshot) {
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
}
