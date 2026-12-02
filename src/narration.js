// Narration beats (spec §4): centered text column over the section background.
//   label image (full-canvas team lettering) → own step, fades in first
//   lines → one step each (fade + rise)
//   text image (team-lettered transparent PNG) → one step; optional side image pops in next
//   (end beat: see end-credits.js; linkify is shared with it)

import { SHOW_DEV, DEFAULT_AR } from './config.js';
import { el, missingOutline } from './dom.js';
import { exists, loadImage } from './assets.js';
import { applyAspect, revealer } from './scenes.js';
import { alphaBox } from './alpha.js';

const URL_RE = /https?:\/\/[^\s()]+/g;
const TRAILING = /[.,;:]+$/;

/** Credit line → <p> with real links; text nodes only (no innerHTML). */
export function linkify(line) {
  const p = el('p', 'credit-line');
  let last = 0;
  for (const m of line.matchAll(URL_RE)) {
    const url = m[0].replace(TRAILING, '');
    p.append(document.createTextNode(line.slice(last, m.index)));
    const a = el('a', '', { href: url, target: '_blank', rel: 'noopener noreferrer' });
    a.textContent = url;
    p.append(a);
    last = m.index + url.length;
  }
  p.append(document.createTextNode(line.slice(last)));
  return p;
}

function lineNode(text, i) {
  if (text !== '') {
    const p = el('p', 'narr-line rise');
    p.textContent = text;
    return p;
  }
  if (!SHOW_DEV) return null;
  const p = el('p', 'narr-line narr-line--empty rise', { 'aria-hidden': 'true' });
  p.dataset.devLabel = `line ${i + 1} (empty)`;
  return p;
}

function imageNode(path, className, alt, loaders) {
  if (!exists(path) && SHOW_DEV) {
    loadImage(new Image(), path);
    return missingOutline(path, `${className} narr-missing`);
  }
  const img = el('img', className, { alt, decoding: 'async', draggable: 'false' });
  loaders.push(() => loadImage(img, path));
  return img;
}

function buildLabel(beat, stage, loaders) {
  const frame = el('div', 'frame frame--hard label-frame');
  frame.style.setProperty('--ar', String(DEFAULT_AR));
  frame.style.setProperty('--img-w', '100%');
  frame.style.setProperty('--img-h', '100%');
  if (!exists(beat.labelImage) && SHOW_DEV) {
    frame.append(missingOutline(beat.labelImage, 'missing-frame fade'));
    loadImage(new Image(), beat.labelImage);
  } else {
    const img = el('img', 'canvas-img label-img fade', { alt: 'Location label', decoding: 'async', draggable: 'false' });
    frame.append(img);
    loaders.push(() => loadImage(img, beat.labelImage).then((ok) => {
      if (!ok) return false;
      applyAspect(frame, img, beat.crop);
      // Centre of the lettering: the label shows enlarged in the middle, then fades when the first line appears.
      const b = alphaBox(img);
      if (b) {
        frame.style.setProperty('--cx', (b.x + b.w / 2).toFixed(2));
        frame.style.setProperty('--cy', (b.y + b.h / 2).toFixed(2));
      }
      return true;
    }));
  }
  stage.append(frame);
  const reveal = revealer([...frame.children]);
  return { reveal, settle: (settled) => frame.classList.toggle('is-settled', settled) };
}

function buildMedia(beat, column, loaders) {
  const media = el('div', `narr-media${beat.side ? ` has-side side-${beat.side.position}` : ''}`);
  const text = imageNode(beat.image, 'narr-image rise', 'Text panel', loaders);
  media.append(text);
  const fns = { image: revealer([text]), side: () => {} };
  if (beat.side) {
    const side = imageNode(beat.side.image, 'narr-side pop', 'Scene image', loaders);
    media.append(side);
    fns.side = revealer([side]);
  }
  column.append(media);
  return fns;
}

/**
 * Build a narration beat view.
 * @param {object} beat normalized beat
 */
export function buildNarrationView(beat) {
  const root = el('section', `beat beat--${beat.type} beat--${beat.section}`, { 'data-id': beat.id, 'aria-label': beat.label });
  const stage = el('div', 'beat-stage');
  const column = el('div', 'narr');
  const lines = el('div', 'narr-lines');
  const loaders = [];
  root.append(stage);

  const label = beat.labelImage ? buildLabel(beat, stage, loaders) : null;
  const labelFn = label ? label.reveal : () => {};
  const lineFns = beat.lines.map((text, i) => {
    const node = lineNode(text, i);
    if (!node) return () => {};
    lines.append(node);
    const show = revealer([node]);
    if (i !== 0 || !label) return show;
    return (shown) => {
      label.settle(shown);
      show(shown);
    };
  });
  column.append(lines);
  const media = beat.image ? buildMedia(beat, column, loaders) : null;
  stage.append(column);

  const steps = beat.steps.map((s) => ({
    label: labelFn, line: lineFns[s.line], image: media?.image, side: media?.side,
  }[s.kind] ?? (() => {})));

  let started = null;
  return {
    beat,
    root,
    frame: stage.querySelector('.frame'),
    steps,
    load() {
      started ??= Promise.all(loaders.map((fn) => fn())).then(() => undefined);
      return started;
    },
  };
}
