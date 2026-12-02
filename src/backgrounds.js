// Site backdrop (team background.jpg, fixed behind everything) + section tint layers
// (spec Palette): heaven = none, earth = slate → gold glow, flashback = desaturated + cream wash.

import { el, setStyle } from './dom.js';
import { exists, loadImage } from './assets.js';
import { smooth } from './transitions.js';

const SECTIONS = ['heaven', 'earth', 'flashback'];

/**
 * Section weights for a location: beat k's section blends into beat k+1's across the crossfade.
 * key 'backdrop' gives the tint weights (a beat may show a different backdrop than its section's music).
 * @returns {Record<'heaven'|'earth'|'flashback', number>}
 */
export function sectionWeights(beats, loc, key = 'section') {
  const weights = { heaven: 0, earth: 0, flashback: 0 };
  const a = beats[loc.k][key];
  const b = beats[Math.min(loc.k + 1, beats.length - 1)][key];
  const e = smooth(loc.p);
  weights[a] += 1 - e;
  weights[b] += e;
  return weights;
}

/** @param {string} photoPath backdrop image (relative to public/) */
export function createBackgrounds(photoPath) {
  const root = document.getElementById('bg');
  if (exists(photoPath)) {
    const photo = el('img', 'bg-photo', { alt: '', decoding: 'async' });
    const gray = el('img', 'bg-photo', { alt: '', decoding: 'async' });
    root.querySelector('.bg-base').after(photo);
    root.querySelector('.bg-flashback').prepend(gray);
    loadImage(photo, photoPath);
    loadImage(gray, photoPath);
  } else {
    loadImage(new Image(), photoPath); // warns once; CSS gradient fallback stays
  }
  const layers = Object.fromEntries(SECTIONS.slice(1).map((s) => [s, root.querySelector(`.bg-${s}`)]));
  return {
    render(weights) {
      Object.entries(layers).forEach(([s, node]) => setStyle(node, 'opacity', weights[s].toFixed(3)));
    },
  };
}
