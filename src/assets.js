// Asset existence (from the build-time public/ manifest), image loading,
// and one-warning-per-missing-file bookkeeping.

import manifest from 'virtual:public-manifest';
import { assetUrl } from './config.js';

const present = new Set(manifest);
const warned = new Set();

/** True when the file exists in public/ (path relative to public/). */
export function exists(path) {
  return Boolean(path) && present.has(path.replace(/^\/+/, ''));
}

/** console.warn once per missing file. */
export function warnMissing(path, kind = 'asset') {
  if (warned.has(path)) return;
  warned.add(path);
  console.warn(`[assets] missing ${kind}: ${path}`);
}

/** Warn once for each declared path that is not present. Returns the missing list. */
export function reportMissing(paths, kind) {
  const missing = [...new Set(paths.filter(Boolean))].filter((p) => !exists(p));
  missing.forEach((p) => warnMissing(p, kind));
  return missing;
}

/**
 * Point an <img> at a story path and resolve when it settles.
 * Missing files are never requested.
 * @param {HTMLImageElement} img
 * @param {string} path
 * @returns {Promise<boolean>} true when loaded
 */
export function loadImage(img, path) {
  if (!exists(path)) {
    warnMissing(path, 'image');
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    img.addEventListener('load', () => resolve(true), { once: true });
    img.addEventListener('error', () => {
      warnMissing(path, 'image (failed to decode)');
      resolve(false);
    }, { once: true });
    img.src = assetUrl(path);
  });
}

/** Preload an image without attaching it; resolves to the element or null. */
export function preloadImage(path) {
  const img = new Image();
  img.decoding = 'async';
  return loadImage(img, path).then((ok) => (ok ? img : null));
}
