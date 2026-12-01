// Beat-to-beat crossfade (spec §3): outgoing beat fades out, incoming fades in with a
// subtle 1.02 → 1 scale. Pure function of the scroll location.

const INCOMING_SCALE = 0.02;

export const smooth = (t) => t * t * (3 - 2 * t);

/**
 * @param {number} i beat index
 * @param {{k:number, p:number}} loc
 * @returns {{opacity:number, scale:number}}
 */
export function beatVisual(i, loc) {
  const e = smooth(loc.p);
  if (i === loc.k) return { opacity: 1 - e, scale: 1 };
  if (i === loc.k + 1) return { opacity: e, scale: 1 + INCOMING_SCALE * (1 - e) };
  return { opacity: 0, scale: 1 };
}
