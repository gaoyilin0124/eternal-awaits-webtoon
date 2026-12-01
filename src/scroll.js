// Scroll engine: Lenis smooth scroll (synced to ScrollTrigger) over one tall track.
// position (viewport heights) = scrollY / vh; the fixed stage renders beats from it
// (Boat "maps": every visual is a function of position). When scrolling rests inside a
// crossfade, the page eases to the nearer end so beats are never left half-faded.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { REDUCED_MOTION, SNAP_IDLE_MS, SNAP_DURATION_S } from './config.js';
import { snapTarget } from './timeline.js';

gsap.registerPlugin(ScrollTrigger);

/** Mobile URL-bar show/hide changes height a little; ignore those to avoid jumps. */
const RESIZE_MIN_DH = 150;

function initLenis() {
  if (REDUCED_MOTION) return null;
  const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

function watchInput(state) {
  const touchOn = () => { state.touching = true; state.snapping = false; state.lastMove = performance.now(); };
  const touchOff = () => { state.touching = false; state.lastMove = performance.now(); };
  const user = () => { state.snapping = false; state.lastMove = performance.now(); };
  window.addEventListener('touchstart', touchOn, { passive: true });
  window.addEventListener('touchend', touchOff, { passive: true });
  window.addEventListener('touchcancel', touchOff, { passive: true });
  ['wheel', 'keydown', 'pointerdown'].forEach((t) => window.addEventListener(t, user, { passive: true }));
  window.addEventListener('scroll', () => { state.lastMove = performance.now(); }, { passive: true });
}

function trySnap(state, lenis, timeline) {
  if (!lenis || state.auto || state.snapping || state.touching || lenis.isScrolling) return;
  if (performance.now() - state.lastMove < SNAP_IDLE_MS) return;
  const target = snapTarget(timeline, window.scrollY / state.vh);
  if (target === null) return;
  state.snapping = true;
  lenis.scrollTo(target * state.vh, {
    duration: SNAP_DURATION_S,
    onComplete: () => { state.snapping = false; },
  });
}

/**
 * @param {HTMLElement} track tall spacer that makes the page scrollable
 * @param {{total:number}} timeline
 * @returns {{ pos: () => number, onFrame: Function, lenis: object|null, setAuto: (on:boolean) => void }}
 */
export function createScrollEngine(track, timeline) {
  const lenis = initLenis();
  const state = { vh: window.innerHeight, vw: window.innerWidth, lastMove: 0, touching: false, snapping: false, auto: false };
  const setHeight = () => { track.style.height = `${Math.ceil((timeline.total + 1) * state.vh)}px`; };
  setHeight();
  watchInput(state);
  if (import.meta.env.DEV) window.__scroll = { state, lenis, timeline };

  window.addEventListener('resize', () => {
    const dh = Math.abs(window.innerHeight - state.vh);
    if (window.innerWidth === state.vw && dh < RESIZE_MIN_DH) return;
    const pos = window.scrollY / state.vh;
    state.vh = window.innerHeight;
    state.vw = window.innerWidth;
    setHeight();
    if (lenis) lenis.scrollTo(pos * state.vh, { immediate: true, force: true });
    else window.scrollTo(0, pos * state.vh);
  });

  const listeners = [];
  const pos = () => window.scrollY / state.vh;
  gsap.ticker.add((timeS) => {
    trySnap(state, lenis, timeline);
    const p = pos();
    listeners.forEach((fn) => fn(p, timeS));
  });
  return {
    pos,
    onFrame: (fn) => listeners.push(fn),
    lenis,
    /** Auto-scroll owns the page: no crossfade snapping while it runs. */
    setAuto: (on) => { state.auto = on; },
  };
}
