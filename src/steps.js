// Per-beat scroll steps (spec §5): reveal state + SFX on downward crossings.

/** Max steps crossed in one frame that still fire SFX (a big jump stays silent). */
const SFX_BURST_MAX = 2;

/**
 * Tracks how many steps each view shows and applies changes.
 * @param {object[]} views beat views ({beat, steps: ((shown:boolean)=>void)[]})
 * @param {(name:string, owner:number)=>void} playSfx
 */
export function createStepper(views, playSfx) {
  const shown = views.map(() => 0);

  /** Show the first n steps of view i. fireSfx: this is the active beat moving forward. */
  function set(i, n, fireSfx = false) {
    const from = shown[i];
    if (from === n) return;
    shown[i] = n;
    const { steps, beat } = views[i];
    const lo = Math.min(from, n);
    const hi = Math.max(from, n);
    for (let j = lo; j < hi; j += 1) steps[j](n > from);
    if (fireSfx && n > from && n - from <= SFX_BURST_MAX) {
      beat.steps.slice(from, n).forEach((s) => s.sfx.forEach((name) => playSfx(name, i)));
    }
  }

  return { set, shownOf: (i) => shown[i] };
}
