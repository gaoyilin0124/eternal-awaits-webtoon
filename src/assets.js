// Asset probing, image loading and missing-asset bookkeeping.

import { assetUrl } from './config.js';

const probes = new Map();
const warned = new Set();

/** console.warn once per missing file. */
export function warnMissing(path, kind = 'asset') {
  if (warned.has(path)) return;
  warned.add(path);
  console.warn(`[assets] missing ${kind}: ${path}`);
}

/** All paths reported missing so far (copy). */
export function missingPaths() {
  return [...warned];
}

async function headOk(path, mimePrefix) {
  try {
    const res = await fetch(assetUrl(path), { method: 'HEAD', cache: 'no-cache' });
    const type = res.headers.get('content-type') ?? '';
    return res.ok && type.startsWith(mimePrefix);
  } catch {
    return false;
  }
}

/**
 * Check whether a file exists without downloading it. Cached per path.
 * Dev servers answer unknown paths with index.html, so the MIME type is checked too.
 * @param {string|null} path
 * @param {'image/'|'audio/'} mimePrefix
 * @returns {Promise<boolean>}
 */
export function probe(path, mimePrefix = 'image/') {
  if (!path) return Promise.resolve(false);
  if (!probes.has(path)) probes.set(path, headOk(path, mimePrefix));
  return probes.get(path);
}

/**
 * Point an <img> at a story path and resolve when it settles.
 * @param {HTMLImageElement} img
 * @param {string} path
 * @returns {Promise<boolean>} true when loaded
 */
export function loadImage(img, path) {
  return new Promise((resolve) => {
    const done = (ok) => {
      if (!ok) warnMissing(path, 'image');
      resolve(ok);
    };
    img.addEventListener('load', () => done(true), { once: true });
    img.addEventListener('error', () => done(false), { once: true });
    img.src = assetUrl(path);
  });
}

/** Preload an image without attaching it; resolves to the element or null. */
export function preloadImage(path) {
  const img = new Image();
  img.decoding = 'async';
  return loadImage(img, path).then((ok) => (ok ? img : null));
}
