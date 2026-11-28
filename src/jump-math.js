// Pure helpers for the jump: which pair the cursor is in, and the arc position.

const APEX_MIN_PX = 60;
const APEX_DISTANCE_FACTOR = 0.35;
const APEX_MAX_VIEWPORT = 0.4;

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Pair index k and progress p for a cursor. While a jump timeline is still playing,
 * the cursor is read relative to that pair so a landing finishes cleanly.
 * @returns {{k:number, p:number}}
 */
export function pairAt(cursor, slideCount, active) {
  if (active && active.tl.isActive() && cursor >= active.k && cursor <= active.k + 1) {
    return { k: active.k, p: cursor - active.k };
  }
  const k = Math.min(Math.floor(cursor), slideCount - 1);
  return { k, p: k >= slideCount - 1 ? 0 : cursor - k };
}

/** True while the cat is between take-off and touch-down. */
export function airborne(J) {
  return J.t > 0 && J.t < 1;
}

/**
 * Box along the jump arc from A to B ({cx,bottom,w,h} in px) at t (0..1).
 * Apex height grows with travel distance. Returns the box plus the ground line under it.
 */
export function landingAt(A, B, t, viewportH) {
  const dist = Math.hypot(B.cx - A.cx, B.bottom - A.bottom);
  const apex = Math.min(viewportH * APEX_MAX_VIEWPORT, Math.max(APEX_MIN_PX, dist * APEX_DISTANCE_FACTOR));
  const ground = lerp(A.bottom, B.bottom, t);
  return {
    cx: lerp(A.cx, B.cx, t),
    bottom: ground - apex * 4 * t * (1 - t),
    ground,
    w: lerp(A.w, B.w, t),
    h: lerp(A.h, B.h, t),
  };
}
