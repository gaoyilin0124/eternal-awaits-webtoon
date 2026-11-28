// Cover title: hand-lettered title.png placed at title.position (% of the cover frame),
// faded in after the cover image loads. Missing title → dev outline that runs the same fade.

import gsap from 'gsap';
import { REDUCED_MOTION, SHOW_DEV } from './config.js';
import { el, missingOutline } from './dom.js';
import { exists, loadImage } from './assets.js';

const START_DELAY_S = 0.4;
const OUTLINE_ASPECT = '3 / 1';

function placeTitle(node, position) {
  node.style.left = `${position.x}%`;
  node.style.top = `${position.y}%`;
  node.style.width = `${position.w}%`;
}

/**
 * Create the title layer inside the cover frame. Returns the node to fade, or null
 * (missing in production: nothing rendered).
 */
export function buildTitle(title, coverView) {
  const wrap = el('div', 'title');
  placeTitle(wrap, title.position);
  if (exists(title.image)) {
    const img = el('img', 'title-img', { alt: '', draggable: 'false' });
    wrap.append(img);
    loadImage(img, title.image);
  } else if (SHOW_DEV) {
    const outline = missingOutline(title.image, 'title-outline');
    outline.style.aspectRatio = OUTLINE_ASPECT;
    wrap.append(outline);
  } else {
    loadImage(new Image(), title.image); // warns once, never requests
    return null;
  }
  wrap.style.opacity = '0';
  coverView.frame.append(wrap);
  return wrap;
}

/** Fade the title in (spec §1). Waits for the cover image to settle. */
export function fadeInTitle(node, title, coverReady) {
  if (!node) return;
  const duration = title.fadeMs / 1000;
  coverReady.then(() => {
    if (REDUCED_MOTION) {
      gsap.to(node, { opacity: 1, duration: Math.min(duration, 0.6), delay: START_DELAY_S });
      return;
    }
    gsap.fromTo(
      node,
      { opacity: 0, filter: 'blur(6px)', y: 8 },
      { opacity: 1, filter: 'blur(0px)', y: 0, duration, delay: START_DELAY_S, ease: 'power2.out' },
    );
  });
}
