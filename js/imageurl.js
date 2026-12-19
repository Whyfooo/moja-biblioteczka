// Addresses of pictures in the image repository (docs/ETAP-5.md). No DOM or network access, so Node can test it.
// The repository belongs to another GitHub organization, so nothing published there shares the origin with this site.
const REPO = 'biblioteczka-obrazy/obrazy';
const PAGES = 'https://biblioteczka-obrazy.github.io/obrazy/';
const RAW = `https://raw.githubusercontent.com/${REPO}/main/`;
export const ACTIONS_URL = `https://github.com/${REPO}/actions`;

/** How long after sending the spare address may be used, while GitHub Pages is still publishing. */
export const SPARE_FOR_MS = 30 * 60_000;

const PATH = /^(spines|covers)\/[A-Za-z0-9]{20}-[0-9a-f]{12}\.webp$/;

/** "spines/<volume ID>-<hash>.webp", or null for anything that the Worker has not named. */
function imagePath(value) {
  if (typeof value !== 'string' || !value.startsWith(PAGES)) return null;
  const path = value.slice(PAGES.length);
  return PATH.test(path) ? path : null;
}

/** The address when it is a spine in the image repository, otherwise null. Safe in src and in a quoted CSS url(). */
export const safeSpineUrl = value => (imagePath(value)?.startsWith('spines/') ? value : null);

/** The address when the Worker has named it for this volume and kind ('spine' or 'cover'), otherwise null. */
export const ownImageUrl = (value, kind, volumeId) => (imagePath(value)?.startsWith(`${kind}s/${volumeId}-`) ? value : null);

/** The same file straight from the repository, only for a picture sent from this device a moment ago. Never stored in the database. */
export function spareUrl({ state, url, sentAt }, now) {
  const path = state === 'sent' && now - sentAt < SPARE_FOR_MS ? imagePath(url) : null;
  return path && RAW + path;
}
