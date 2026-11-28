// Slide DOM (cover + scenes): visible image box, crop, edge feather, lazy loading.
//
// <section.slide>            one viewport page (pinned by scroll.js)
//   <div.slide-stage>        100vw x 100vh, centers the frame
//     <div.frame>            the VISIBLE image box (cropped aspect) — all % coords live here
//       <div.art>            overflow hidden + feather mask
//         <img.art-img>      full screenshot, offset/scaled so only the crop region shows

import { SHOW_DEV, LOAD_AHEAD, LOAD_BEHIND } from './config.js';
import { el, missingOutline } from './dom.js';
import { exists, loadImage } from './assets.js';

const DEFAULT_AR = 1.6;

/** Path the slide displays: the cat-free bg when a real cutout exists, else the full image. */
export function displayPath(slide, hasCutout) {
  return hasCutout ? slide.bg : slide.image;
}

function cropVars(crop) {
  const visW = 100 - crop.left - crop.right;
  const visH = 100 - crop.top - crop.bottom;
  return {
    '--img-w': `${(100 / visW) * 100}%`,
    '--img-h': `${(100 / visH) * 100}%`,
    '--img-x': `${(-crop.left / visW) * 100}%`,
    '--img-y': `${(-crop.top / visH) * 100}%`,
    '--clip': `inset(${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%)`,
  };
}

/** Optional team files declared but not delivered yet (dev/debug badge list). */
function missingBadges(slide) {
  const optional = [slide.bg, slide.cat.image].filter((p) => p && !exists(p));
  if (!SHOW_DEV || optional.length === 0) return null;
  const list = el('div', 'missing-list');
  optional.forEach((p) => list.append(missingOutline(p, 'missing-badge')));
  return list;
}

/**
 * Build the DOM for one slide. Pure construction; nothing is loaded yet.
 * @returns {{ slide: object, section: HTMLElement, stage: HTMLElement, frame: HTMLElement,
 *   img: HTMLImageElement, path: string, state: { requested: boolean, loaded: boolean } }}
 */
export function buildSlideView(slide, hasCutout) {
  const section = el('section', `slide slide--${slide.section}`, {
    'data-id': slide.id,
    'aria-label': slide.label,
  });
  const stage = el('div', 'slide-stage');
  const frame = el('div', `frame frame--${slide.edge}`);
  const art = el('div', 'art');
  const img = el('img', 'art-img', { alt: slide.label, decoding: 'async', draggable: 'false' });

  Object.entries(cropVars(slide.crop)).forEach(([k, v]) => frame.style.setProperty(k, v));
  frame.style.setProperty('--ar', String(DEFAULT_AR));
  art.append(img);
  frame.append(art);
  const badges = missingBadges(slide);
  if (badges) frame.append(badges);
  stage.append(frame);
  section.append(stage);

  return {
    slide,
    section,
    stage,
    frame,
    img,
    path: displayPath(slide, hasCutout),
    state: { requested: false, loaded: false },
  };
}

function applyAspect(view) {
  const { naturalWidth: w, naturalHeight: h } = view.img;
  const { crop } = view.slide;
  if (!w || !h) return;
  const ar = (w * (100 - crop.left - crop.right)) / (h * (100 - crop.top - crop.bottom));
  view.frame.style.setProperty('--ar', ar.toFixed(4));
}

/**
 * Start loading a slide's display image (idempotent).
 * @returns {Promise<boolean>}
 */
export function requestSlide(view, onSettled) {
  if (view.state.requested) return Promise.resolve(view.state.loaded);
  view.state.requested = true;
  return loadImage(view.img, view.path).then((ok) => {
    view.state.loaded = ok;
    if (ok) {
      applyAspect(view);
    } else {
      view.img.hidden = true;
      if (SHOW_DEV) view.frame.append(missingOutline(view.path, 'missing-frame'));
    }
    view.frame.classList.add(ok ? 'is-loaded' : 'is-missing');
    onSettled?.(view, ok);
    return ok;
  });
}

/** Load the window [index-behind, index+ahead] around the current slide. */
export function loadWindow(views, index, onSettled) {
  const from = Math.max(0, index - LOAD_BEHIND);
  const to = Math.min(views.length - 1, index + LOAD_AHEAD);
  for (let i = from; i <= to; i += 1) requestSlide(views[i], onSettled);
}

/** Frame rect relative to the viewport, plus the rect it has when its slide is pinned (stage at top 0). */
export function frameRects(view) {
  const frame = view.frame.getBoundingClientRect();
  const stage = view.stage.getBoundingClientRect();
  const pinned = {
    left: frame.left - stage.left,
    top: frame.top - stage.top,
    width: frame.width,
    height: frame.height,
  };
  return { live: frame, pinned };
}

/**
 * Slide opacity for the plain-fade fallback: in a fade pair k → k+1 the outgoing slide
 * fades 1→0 and the incoming 0→1 across the transit. Jump pairs keep both at 1.
 */
export function slideOpacity(i, cursor, jumpPairs) {
  const k = Math.floor(cursor);
  const p = cursor - k;
  if (p === 0) return 1;
  if (i === k && !jumpPairs[k]) return 1 - p;
  if (i === k + 1 && !jumpPairs[k]) return p;
  return 1;
}
