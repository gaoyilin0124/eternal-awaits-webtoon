// Global runtime flags + URL helper. Read-only after module load.

const params = new URLSearchParams(window.location.search);
const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

export const IS_DEV = import.meta.env.DEV;
export const IS_DEBUG = params.has('debug');
/** Dev outlines / proxy cats are visible in dev mode or with ?debug. */
export const SHOW_DEV = IS_DEV || IS_DEBUG;
export const REDUCED_MOTION = reducedQuery.matches;

/** Jump starts when the next scene's top crosses this fraction of the viewport (from top). */
export const JUMP_TRIGGER_VIEWPORT = 0.6;
/** Pin length per scene, as a fraction of viewport height. */
export const PIN_LENGTH = 1;
/** Lazy-load window around the current scene index. */
export const LOAD_BEHIND = 1;
export const LOAD_AHEAD = 2;

/** Resolve a story.json path (relative to public/) under the Vite base. */
export function assetUrl(path) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
}
