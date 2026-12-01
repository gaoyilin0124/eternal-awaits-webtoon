// ?debug: coordinate picker (click = point, Shift+drag = box), text-slot + sprite box/path
// outlines, and a HUD with the current beat id + step index.
// Coordinates are % of the frame (= visible, cropped image box), 1 decimal.

import { el } from './dom.js';

const round1 = (v) => Math.round(v * 10) / 10;
const clampPct = (v) => Math.min(100, Math.max(0, v));
const TOAST_MS = 2200;

function pctIn(frame, clientX, clientY) {
  const r = frame.getBoundingClientRect();
  return {
    x: round1(clampPct(((clientX - r.left) / r.width) * 100)),
    y: round1(clampPct(((clientY - r.top) / r.height) * 100)),
  };
}

function box(className, label, { x, y, w, h }) {
  const node = el('div', `debug-box ${className}`);
  node.style.left = `${x}%`;
  node.style.top = `${y}%`;
  node.style.width = `${w}%`;
  if (h) node.style.height = `${h}%`;
  else node.style.aspectRatio = '3 / 1';
  node.dataset.label = label;
  return node;
}

function spriteOutlines(sprite, layer) {
  if (!sprite) return;
  sprite.path.forEach((pt, i) => {
    const dot = el('div', 'debug-dot');
    dot.style.left = `${pt.x}%`;
    dot.style.top = `${pt.y}%`;
    dot.dataset.label = `path ${i} (${pt.x}, ${pt.y})`;
    layer.append(dot);
  });
  if (sprite.box) layer.append(box('debug-box--sprite', 'sprite box', { ...sprite.box, h: 0 }));
}

function overlayFor(view) {
  const { beat, frame } = view;
  if (!frame || beat.type !== 'scene') return;
  const layer = el('div', 'debug-layer');
  beat.steps.forEach((s, i) => s.text.forEach((t, j) => {
    layer.append(box('debug-box--text', `step ${i + 1} ${t.type} ${j}`, { x: t.x, y: t.y, w: t.w, h: 0 }));
  }));
  spriteOutlines(beat.sprite, layer);
  frame.append(layer);
}

function createToast() {
  const toast = el('div', 'debug-toast', { role: 'status' });
  document.body.append(toast);
  let timer = 0;
  return (text) => {
    toast.textContent = text;
    toast.classList.add('is-on');
    clearTimeout(timer);
    timer = setTimeout(() => toast.classList.remove('is-on'), TOAST_MS);
  };
}

async function copy(text, toast) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`copied ${text}`);
  } catch {
    toast(`${text} (clipboard blocked — copy by hand)`);
  }
}

function frameAt(event) {
  return event.target instanceof Element ? event.target.closest('.frame') : null;
}

function attachPicker(toast) {
  let drag = null;
  window.addEventListener('pointerdown', (e) => {
    const frame = frameAt(e);
    if (!frame) return;
    drag = { frame, start: pctIn(frame, e.clientX, e.clientY), shift: e.shiftKey };
  });
  window.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const { frame, start, shift } = drag;
    drag = null;
    const end = pctIn(frame, e.clientX, e.clientY);
    const moved = Math.abs(end.x - start.x) + Math.abs(end.y - start.y) > 0.5;
    const value = shift && moved
      ? { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: round1(Math.abs(end.x - start.x)), h: round1(Math.abs(end.y - start.y)) }
      : { x: end.x, y: end.y, w: 0 };
    copy(JSON.stringify(value), toast);
  });
}

/**
 * Enable debug overlays + picker + HUD.
 * @returns {{hud: (beatId:string, step:number, steps:number, pos:number) => void}}
 */
export function initDebug(views) {
  document.documentElement.classList.add('is-debug');
  views.forEach(overlayFor);
  attachPicker(createToast());
  const hud = el('div', 'debug-hud', { 'aria-hidden': 'true' });
  document.body.append(hud);
  return {
    hud(beatId, step, steps, pos) {
      const text = `${beatId} · step ${step}/${steps} · ${pos.toFixed(2)}vh`;
      if (hud.textContent !== text) hud.textContent = text;
    },
  };
}
