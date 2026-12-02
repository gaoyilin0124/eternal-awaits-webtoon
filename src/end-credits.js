// End beat: movie-style credits roll over the site backdrop (end beat sets backdrop "heaven": plain background.jpg).
//
//   thanks line(s) → group member names → credits title → reference lines (links clickable)
//
// The roll is a pure function of scroll progress t (0..1) through the end beat, so
// scrolling up rolls it back and auto-scroll plays it like a film's end credits.

import { el } from './dom.js';
import { linkify } from './narration.js';

/** Content top starts this far down the viewport (fraction of its height). */
const START_AT = 0.92;
/** When the roll finishes, the last line's bottom sits here (fraction of viewport height). */
const END_AT = 0.82;

function lineList(items, className) {
  return items.filter((t) => t !== '').map((t) => {
    const p = el('p', className);
    p.textContent = t;
    return p;
  });
}

function buildContent(beat, credits) {
  const content = el('div', 'roll-content');
  const block = (kind, nodes) => {
    if (!nodes.length) return;
    const div = el('div', `roll-block roll-block--${kind}`);
    div.append(...nodes);
    content.append(div);
  };
  block('thanks', lineList(beat.lines, 'roll-thanks'));
  block('names', lineList(beat.names, 'roll-name'));
  if (beat.showCredits && credits.length) {
    block('refs', [
      ...lineList([beat.creditsTitle ?? ''], 'roll-title'),
      ...credits.map(linkify),
    ]);
  }
  return content;
}

/**
 * @param {object} beat normalized end beat
 * @param {string[]} credits reference lines (audio.credits)
 */
export function buildEndView(beat, credits) {
  const root = el('section', `beat beat--end beat--${beat.section}`, { 'data-id': beat.id, 'aria-label': beat.label });
  const viewport = el('div', 'roll');
  const content = buildContent(beat, credits);
  viewport.append(content);
  root.append(viewport);

  const size = { vh: 0, h: 0 };
  const measure = () => {
    size.vh = viewport.clientHeight;
    size.h = content.offsetHeight;
  };
  new ResizeObserver(() => {
    measure();
    roll(lastT);
  }).observe(content);

  let lastT = 0;
  function roll(t) {
    lastT = t;
    if (!size.vh) measure();
    const { vh, h } = size;
    const from = vh * START_AT;
    const to = Math.min((vh - h) / 2, vh * END_AT - h);
    const y = from + (to - from) * t;
    content.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
  }

  return {
    beat,
    root,
    frame: null,
    steps: [],
    roll,
    load: () => Promise.resolve(),
  };
}
