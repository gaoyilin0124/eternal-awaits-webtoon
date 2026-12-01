// Pure scroll map: beats laid end to end along one axis measured in viewport heights.
//
//   beat i:  |start ── hold (pinned, steps reveal) ── holdEnd|── crossfade ──|start(i+1)
//
// Every visual is a pure function of the position, so scrolling up reverses exactly
// and nothing can be left half-played by fast scrolling.

import { TIMING } from './config.js';

/** Crossfade progress this close to an end counts as at rest (scrollY is rounded to px). */
const SNAP_EPSILON = 0.02;

/** Pin length of one beat with n steps. */
export function holdLength(type, n) {
  if (type === 'cover') return TIMING.coverHold;
  const tail = type === 'end' ? TIMING.endTail : TIMING.dwell;
  if (n === 0) return type === 'end' ? tail : TIMING.base;
  return TIMING.first + (n - 1) * TIMING.step + tail;
}

/**
 * @param {{type:string}[]} beats
 * @param {number[]} counts steps per beat
 * @returns {{segs: {start:number, hold:number, holdEnd:number}[], total:number}}
 */
export function buildTimeline(beats, counts) {
  let start = 0;
  const segs = beats.map((beat, i) => {
    const hold = holdLength(beat.type, counts[i]);
    const seg = Object.freeze({ start, hold, holdEnd: start + hold });
    start = seg.holdEnd + TIMING.crossfade;
    return seg;
  });
  return Object.freeze({ segs, total: segs[segs.length - 1].holdEnd });
}

/**
 * Where a position falls: beat k, local offset into it, crossfade progress p (0 = pinned).
 * @returns {{k:number, local:number, p:number}}
 */
export function locate(timeline, pos) {
  const { segs } = timeline;
  let k = segs.length - 1;
  for (let i = 0; i < segs.length - 1; i += 1) {
    if (pos < segs[i + 1].start) {
      k = i;
      break;
    }
  }
  const seg = segs[k];
  const local = Math.max(0, pos - seg.start);
  const p = k < segs.length - 1 && local > seg.hold
    ? Math.min(1, (local - seg.hold) / TIMING.crossfade)
    : 0;
  return { k, local, p };
}

/** Steps revealed at a local offset (0..n). */
export function stepsAt(local, n) {
  if (n === 0 || local < TIMING.first) return 0;
  return Math.min(n, 1 + Math.floor((local - TIMING.first) / TIMING.step));
}

/** Nearest end of a half-finished crossfade, or null when at rest already. */
export function snapTarget(timeline, pos) {
  const { k, p } = locate(timeline, pos);
  if (p <= SNAP_EPSILON || p >= 1 - SNAP_EPSILON) return null;
  return p < 0.5 ? timeline.segs[k].holdEnd : timeline.segs[k + 1].start;
}

/** Sprite walk progress 0..1: the walk spans the reserved walk steps, ending before the next step. */
export function walkProgress(local, walkSteps) {
  const span = TIMING.first + (walkSteps - 0.5) * TIMING.step;
  return Math.min(1, Math.max(0, local / span));
}
