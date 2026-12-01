// Scene + cover beat DOM: visible image box, crop, edge feather, flashback treatment,
// bubble overlays (steps), text slots, sprite. Lazy: nothing loads until view.load().
//
// <section.beat>                 one full-viewport page (absolute inside the fixed stage)
//   <div.beat-stage>             centers the frame
//     <div.frame>                the VISIBLE image box (cropped aspect) — all % coords live here
//       <div.art>  img.canvas-img (+ final image)      feather mask
//       <div.vignette>           flashback treatment (code-only)
//       <div.overlays> img.canvas-img.overlay ...      team bubbles, same canvas as the scene
//       sprite + text layers

import { SHOW_DEV, DEFAULT_AR } from './config.js';
import { el, missingOutline } from './dom.js';
import { exists, loadImage } from './assets.js';
import { alphaBox } from './alpha.js';
import { buildTextSlot } from './text-slots.js';
import { createSprite } from './sprite.js';

const MISSING_TOP = 6;
const MISSING_GAP = 14;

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

/** Section element + stage + frame shared by every image-based beat. */
export function buildShell(beat, extraClass = '') {
  const root = el('section', `beat beat--${beat.type} beat--${beat.section} ${extraClass}`.trim(), {
    'data-id': beat.id,
    'aria-label': beat.label,
  });
  const stage = el('div', 'beat-stage');
  const frame = el('div', `frame frame--${beat.edge}`);
  Object.entries(cropVars(beat.crop)).forEach(([k, v]) => frame.style.setProperty(k, v));
  frame.style.setProperty('--ar', String(DEFAULT_AR));
  stage.append(frame);
  root.append(stage);
  return { root, stage, frame };
}

/** Set the frame aspect from a loaded image (cropped region). */
export function applyAspect(frame, img, crop) {
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) return;
  const ar = (w * (100 - crop.left - crop.right)) / (h * (100 - crop.top - crop.bottom));
  frame.style.setProperty('--ar', ar.toFixed(4));
}

/** Toggle a reveal class; used by every step. */
export const revealer = (nodes) => (shown) => nodes.forEach((n) => n.classList.toggle('is-shown', shown));

function overlayStep(path, effect, i, layer, loaders) {
  if (!exists(path) && SHOW_DEV) {
    const box = missingOutline(path, 'overlay-missing pop');
    box.style.top = `${MISSING_TOP + i * MISSING_GAP}%`;
    layer.append(box);
    loadImage(new Image(), path); // warns once
    return revealer([box]);
  }
  const img = el('img', `canvas-img overlay pop fx-${effect}`, { alt: '', decoding: 'async', draggable: 'false' });
  layer.append(img);
  loaders.push(() => loadImage(img, path).then((ok) => {
    const b = ok ? alphaBox(img) : null;
    if (b) img.style.transformOrigin = `${b.x + b.w / 2}% ${b.y + b.h / 2}%`;
    return ok;
  }));
  return revealer([img]);
}

function bubbleStep(step, i, layers, loaders) {
  if (step.overlay) return overlayStep(step.overlay, step.effect, i, layers.overlays, loaders);
  const nodes = step.text.map((t, j) => buildTextSlot(t, `${i}.${j}`)).filter(Boolean);
  layers.text.append(...nodes);
  return revealer(nodes);
}

function buildArt(beat, frame) {
  const art = el('div', 'art');
  const img = el('img', 'canvas-img art-img', { alt: beat.label, decoding: 'async', draggable: 'false' });
  art.append(img);
  frame.append(art);
  if (beat.section === 'flashback' && beat.treatment !== 'none') {
    frame.classList.add('is-treated');
    frame.append(el('div', 'vignette', { 'aria-hidden': 'true' }));
  }
  return { art, img };
}

function loadBase(beat, frame, img) {
  return () => loadImage(img, beat.image).then((ok) => {
    if (ok) applyAspect(frame, img, beat.crop);
    else if (SHOW_DEV) frame.append(missingOutline(beat.image, 'missing-frame'));
    frame.classList.add(ok ? 'is-loaded' : 'is-missing');
    return ok;
  });
}

/**
 * Build a cover or scene beat view.
 * @returns {{beat, root, frame, steps: ((shown:boolean)=>void)[], load: () => Promise<void>, update?: Function}}
 */
export function buildSceneView(beat) {
  const { root, frame } = buildShell(beat);
  const { art, img } = buildArt(beat, frame);
  const layers = { overlays: el('div', 'overlays'), text: el('div', 'text-layer') };
  const loaders = [loadBase(beat, frame, img)];
  const sprite = beat.sprite ? createSprite(beat.sprite, { frame, art, baseImg: img }) : null;
  frame.append(layers.overlays);
  if (sprite) {
    frame.append(sprite.layer);
    loaders.push(sprite.load);
  }
  frame.append(layers.text);

  let bubbleNo = 0;
  const steps = beat.steps.map((step) => {
    if (step.kind === 'bubble') return bubbleStep(step, bubbleNo++, layers, loaders);
    if (sprite && ['final', 'walk'].includes(step.kind)) return sprite.stepFn(step);
    return () => {};
  });

  let started = null;
  return {
    beat,
    root,
    frame,
    steps,
    sprite,
    load() {
      started ??= Promise.all(loaders.map((fn) => fn())).then(() => undefined);
      return started;
    },
  };
}
