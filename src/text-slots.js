// HTML speech bubbles / captions positioned in % of the scene frame.
// Text comes only from story.json. Empty content → dev outline (dev / ?debug), nothing in production.

import { SHOW_DEV } from './config.js';
import { el } from './dom.js';

const VISIBLE_RANGE = 0.6;

function buildSlot(slot, i) {
  const empty = slot.content === '';
  const node = el('div', `text-slot text-slot--${slot.type}${empty ? ' text-slot--empty' : ''}`);
  if (slot.type === 'bubble') node.classList.add(`tail-${slot.tail}`);
  node.style.left = `${slot.x}%`;
  node.style.top = `${slot.y}%`;
  node.style.width = `${slot.w}%`;
  if (empty) {
    node.dataset.devLabel = `${slot.type} ${i} (empty)`;
    node.setAttribute('aria-hidden', 'true');
  } else {
    node.textContent = slot.content;
  }
  return node;
}

/** Build text layers for all views; returns a per-frame visibility updater. */
export function createTextSlots(views) {
  const layers = views.map(({ slide, frame }) => {
    const slots = slide.text.filter((t) => t.content !== '' || SHOW_DEV);
    if (slots.length === 0) return null;
    const layer = el('div', 'text-layer');
    slide.text.forEach((t, i) => {
      if (t.content !== '' || SHOW_DEV) layer.append(buildSlot(t, i));
    });
    frame.append(layer);
    return layer;
  });
  const state = layers.map(() => false);

  return function render(cursor) {
    layers.forEach((layer, i) => {
      if (!layer) return;
      const on = Math.abs(cursor - i) < VISIBLE_RANGE;
      if (on === state[i]) return;
      state[i] = on;
      layer.classList.toggle('is-on', on);
    });
  };
}
