// Slide DOM (cover + scenes): visible image box, crop, edge feather, lazy loading.
//
// <section.slide>            one viewport page (pinned by scroll.js)
//   <div.slide-stage>        100vw x 100vh, centers the frame
//     <div.frame>            the VISIBLE image box (cropped aspect) — all % coords live here
//       <div.art>            overflow hidden + feather mask
//         <img.art-img>      full screenshot, offset/scaled so only the crop region shows

import { SHOW_DEV, LOAD_AHEAD, LOAD_BEHIND } from './config.js';
import { el, missingOutline } from './dom.js';
import { loadImage } from './assets.js';

const DEFAULT_AR = 1.6;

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

/**
 * Build the DOM for one slide. Pure construction; nothing is loaded yet.
 * @returns {{ slide: object, section: HTMLElement, stage: HTMLElement, frame: HTMLElement,
 *   img: HTMLImageElement, path: string, state: { requested: boolean, loaded: boolean } }}
 */
export function buildSlideView(slide) {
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
  stage.append(frame);
  section.append(stage);

  return {
    slide,
    section,
    stage,
    frame,
    img,
    path: slide.image,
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

/** Slide opacity: in pair k → k+1 the outgoing slide fades 1→0 and the incoming 0→1. */
export function slideOpacity(i, cursor) {
  const k = Math.floor(cursor);
  const p = cursor - k;
  if (p === 0) return 1;
  if (i === k) return 1 - p;
  if (i === k + 1) return p;
  return 1;
}
