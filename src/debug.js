// ?debug: coordinate picker (click = point, Shift+drag = box) + spot/slot overlays.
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

function boxStyle(node, { x, y, w, h }) {
  node.style.left = `${x}%`;
  node.style.top = `${y}%`;
  node.style.width = `${w}%`;
  if (h) node.style.height = `${h}%`;
  else node.style.aspectRatio = '1';
}

function overlayFor(view) {
  const { slide, frame } = view;
  const layer = el('div', 'debug-layer');
  const { spot } = slide.cat;
  if (spot.w > 0) {
    const box = el('div', 'debug-box debug-box--spot');
    boxStyle(box, spot);
    box.dataset.label = `spot ${slide.id}`;
    layer.append(box);
  }
  slide.text.forEach((t, i) => {
    const box = el('div', 'debug-box debug-box--text');
    boxStyle(box, { x: t.x, y: t.y, w: t.w, h: 0 });
    box.style.aspectRatio = '3 / 1';
    box.dataset.label = `${t.type} ${i}`;
    layer.append(box);
  });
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
      ? {
        x: Math.min(start.x, end.x),
        y: Math.min(start.y, end.y),
        w: round1(Math.abs(end.x - start.x)),
        h: round1(Math.abs(end.y - start.y)),
      }
      : { x: end.x, y: end.y, w: 0 };
    copy(JSON.stringify(value), toast);
  });
}

/** Enable debug overlays + picker for all slide views. */
export function initDebug(views) {
  document.documentElement.classList.add('is-debug');
  views.forEach(overlayFor);
  attachPicker(createToast());
}
