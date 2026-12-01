// Scroll engine: Lenis smooth scroll + ScrollTrigger pins/triggers + one scroll cursor.
//
// cursor = k + p   k = slide index, p = 0..1 progress of the transit k → k+1
//   pinned on slide k        → cursor === k
//   slide k+1 scrolling in   → p = (scroll - transit.start) / (transit.end - transit.start)
// Everything continuous (bg mix, fades, volumes) is a function of the cursor
// (Boat "maps").

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { REDUCED_MOTION, PIN_LENGTH } from './config.js';

gsap.registerPlugin(ScrollTrigger);

function initLenis() {
  if (REDUCED_MOTION) return null;
  const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

function createPin(section) {
  if (REDUCED_MOTION) return;
  ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: () => `+=${window.innerHeight * PIN_LENGTH}`,
    pin: true,
    pinSpacing: true,
    anticipatePin: 1,
  });
}

/** Compute the cursor from the transit ScrollTriggers (ordered by pair index). */
function cursorAt(scroll, transits) {
  for (let k = 0; k < transits.length; k += 1) {
    const { start, end } = transits[k];
    if (scroll < start) return k;
    if (scroll < end) return k + (scroll - start) / Math.max(1, end - start);
  }
  return transits.length;
}

/**
 * Wire pins + transits for all slide sections (DOM order).
 * @param {HTMLElement[]} sections
 * @returns {{ cursor: () => number, onFrame: (fn: (c:number)=>void) => void, lenis: object|null }}
 */
export function createScrollEngine(sections) {
  const lenis = initLenis();
  const transits = [];
  sections.forEach((section, i) => {
    if (i > 0) {
      transits.push(ScrollTrigger.create({ trigger: section, start: 'top bottom', end: 'top top' }));
    }
    createPin(section);
  });

  const listeners = [];
  const cursor = () => cursorAt(window.scrollY, transits);
  gsap.ticker.add(() => {
    const c = cursor();
    listeners.forEach((fn) => fn(c));
  });

  window.addEventListener('load', () => ScrollTrigger.refresh());
  return { cursor, onFrame: (fn) => listeners.push(fn), lenis };
}
