// Global runtime flags, timing constants + URL helper. Read-only after module load.

const params = new URLSearchParams(window.location.search);
const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

export const IS_DEV = import.meta.env.DEV;
export const IS_DEBUG = params.has('debug');
/** Dev outlines are visible in dev mode or with ?debug. */
export const SHOW_DEV = IS_DEV || IS_DEBUG;
export const REDUCED_MOTION = reducedQuery.matches;

/**
 * Scroll lengths, in viewport heights (1 = 100vh of scrolling).
 *   hold (pin) = first + (steps - 1) * step + dwell   (beats with steps)
 *              = base                                  (beats without steps)
 *   crossfade  = scrubbed fade between every pair of beats
 */
export const TIMING = Object.freeze({
  coverHold: 0.5,
  base: 0.8,
  first: 0.35,
  step: 0.6,
  dwell: 0.55,
  /** End credits roll: scroll length of the whole roll. */
  endRoll: 4.5,
  crossfade: 0.9,
});

/** Scroll must be idle this long before a half-finished crossfade snaps to its nearest end. */
export const SNAP_IDLE_MS = 180;
export const SNAP_DURATION_S = 0.6;

/** Walking sprites reserve this many steps of pin length (walk length ≈ (steps - 0.5) × step). */
export const WALK_STEPS = 6;
/** Walking sprites advance one frame every this fraction of the walk. */
export const WALK_FRAME_EVERY = 0.035;

/** Auto-scroll pace, viewport heights per second (one bubble step ≈ 1.3 s). */
export const AUTO_SCROLL_VH_PER_S = 0.45;

/** Lazy-load window around the current beat index. */
export const LOAD_BEHIND = 1;
export const LOAD_AHEAD = 2;

/** Aspect used before an image has loaded (final scene canvas 1921×1090). */
export const DEFAULT_AR = 1921 / 1090;

/** Resolve a story.json path (relative to public/) under the Vite base. */
export function assetUrl(path) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
}
