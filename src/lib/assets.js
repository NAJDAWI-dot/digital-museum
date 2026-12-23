import LIGHT from 'virtual:light-photos';

// Resolves project image references. Data can contain three shapes:
//  - repo-relative paths ("images/p1-cover.jpg") — need the Vite base prefix
//  - data URIs (fresh uploads from the editor) — pass through
//  - absolute URLs — pass through
// '#' is the editor's placeholder for "no link yet" — treat it as absent.
export const isRealLink = (url) => Boolean(url) && url !== '#';

export function resolveAsset(src) {
  if (!src) return src;
  if (src.startsWith('data:') || /^https?:\/\//.test(src)) return src;
  return import.meta.env.BASE_URL + src.replace(/^\//, '');
}

// Lighter copies of the photos in public/images (scripts/light-photos.mjs).
// Anything else, such as a fresh upload or another site's picture, has none.
const copiesOf = (src) => LIGHT[src?.replace(/^\//, '')];
const copy = (src, width) =>
  resolveAsset(`images/light/${src.replace(/^\/?images\//, '').replace(/\.\w+$/, '')}-${width}.webp`);

/** The lightest copy that is at least `width` pixels wide. */
export function photoAt(src, width) {
  const copies = copiesOf(src);
  return copies ? copy(src, copies[1].find((w) => w >= width) ?? copies[1].at(-1)) : resolveAsset(src);
}
/** src, srcSet and sizes for an <img>, so the browser takes the copy it needs. */
export function photo(src, sizes) {
  const copies = copiesOf(src);
  if (!copies) return { src: resolveAsset(src) };
  return { src: resolveAsset(src), srcSet: copies[1].map((w) => `${copy(src, w)} ${w}w`).join(', '), sizes };
}
