// Auto-scroll mode: a toggle that scrolls the story at a steady reading pace.
// Any manual scroll input (wheel, touch, scroll keys) hands control back to the reader.
// Stops by itself at the end of the page.

import gsap from 'gsap';
import { AUTO_SCROLL_VH_PER_S } from './config.js';
import { el } from './dom.js';

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
/** Cap per-frame time so a background tab returning doesn't jump the page. */
const MAX_DT_S = 0.1;

function buildButton(onClick) {
  const btn = el('button', 'ui-toggle auto-toggle', { type: 'button' });
  btn.addEventListener('click', onClick);
  (document.querySelector('.ui-bar') ?? document.body).append(btn);
  return (on) => {
    btn.textContent = on ? 'Auto-scroll on' : 'Auto-scroll off';
    btn.setAttribute('aria-pressed', String(on));
  };
}

/**
 * @param {{ lenis: object|null, setAuto: (on:boolean) => void }} engine
 */
export function createAutoScroll(engine) {
  const { lenis } = engine;
  if (!lenis) return;
  let on = false;
  let lastTime = 0;
  const paint = buildButton(() => set(!on));

  function set(next) {
    on = next;
    lastTime = 0;
    engine.setAuto(on);
    paint(on);
  }

  gsap.ticker.add((timeS) => {
    if (!on) return;
    const dt = lastTime ? Math.min(MAX_DT_S, timeS - lastTime) : 0;
    lastTime = timeS;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (lenis.animatedScroll >= max - 1) {
      set(false);
      return;
    }
    const next = Math.min(max, lenis.animatedScroll + AUTO_SCROLL_VH_PER_S * window.innerHeight * dt);
    lenis.scrollTo(next, { immediate: true, force: true });
  });

  const stop = () => on && set(false);
  const inUi = (e) => e.target instanceof Element && e.target.closest('.ui-bar');
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchstart', (e) => !inUi(e) && stop(), { passive: true });
  window.addEventListener('keydown', (e) => {
    const onButton = e.target instanceof Element && e.target.closest('.auto-toggle');
    if (SCROLL_KEYS.has(e.key) && !(onButton && e.key === ' ')) stop();
  });
  paint(false);
}
