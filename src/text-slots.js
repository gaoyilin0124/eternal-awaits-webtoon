// HTML speech bubbles / captions positioned in % of the scene frame.
// Text comes only from story.json. Empty content → dev outline (dev / ?debug), nothing in production.

import { SHOW_DEV } from './config.js';
import { el } from './dom.js';

/**
 * @param {{type:string,x:number,y:number,w:number,tail:string,content:string}} slot
 * @param {string} label dev label
 * @returns {HTMLElement|null}
 */
export function buildTextSlot(slot, label) {
  const empty = slot.content === '';
  if (empty && !SHOW_DEV) return null;
  const node = el('div', `text-slot pop text-slot--${slot.type}${empty ? ' text-slot--empty' : ''}`);
  if (slot.type === 'bubble') node.classList.add(`tail-${slot.tail}`);
  node.style.left = `${slot.x}%`;
  node.style.top = `${slot.y}%`;
  node.style.width = `${slot.w}%`;
  node.dataset.slot = label;
  if (empty) {
    node.dataset.devLabel = `${slot.type} ${label} (empty)`;
    node.setAttribute('aria-hidden', 'true');
  } else {
    node.textContent = slot.content;
  }
  return node;
}
