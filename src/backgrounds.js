// Section background crossfade (heaven ↔ earth), driven by the scroll cursor.

import { setStyle } from './dom.js';

const smooth = (t) => t * t * (3 - 2 * t);

/** Earth weight 0..1 for a cursor position between slides a and b. */
export function earthWeight(slides, cursor) {
  const k = Math.min(Math.floor(cursor), slides.length - 1);
  const p = cursor - k;
  const a = slides[k].section === 'earth' ? 1 : 0;
  const b = slides[Math.min(k + 1, slides.length - 1)].section === 'earth' ? 1 : 0;
  return a + (b - a) * smooth(p);
}

export function createBackgrounds() {
  const earth = document.querySelector('.bg-earth');
  return {
    render(weight) {
      setStyle(earth, 'opacity', weight.toFixed(3));
    },
  };
}
