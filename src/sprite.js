// Sprite-sheet animation (spec §6). The sheet file is never cut or edited:
//   cutout walk (layout auto): the sheet is a scene-size canvas with separate poses drawn on it.
//     Each pose = the whole sheet clipped (clip-path) to its cell, moved so the cell's feet
//     (bottom-centre) follow `path`, mirrored (scaleX -1) when the pose faces away from the
//     walk direction. Frames cycle with scroll; a small bob marks each step.
//   path walk (row/column): one box showing a cell via background-position, moved along `path`.

import { SHOW_DEV, WALK_FRAME_EVERY, assetUrl } from './config.js';
import { el, missingOutline, setStyle } from './dom.js';
import { exists, loadImage, warnMissing } from './assets.js';
import { splitCells } from './alpha.js';

const lerp = (a, b, t) => a + (b - a) * t;
/** Step bob height, % of the scene height. */
const STEP_BOB = 0.6;

/** Point + horizontal direction (1 right, -1 left) at fraction t along a polyline of {x,y} (% coords). */
export function pathAt(path, t) {
  if (path.length === 1) return { ...path[0], dir: 1 };
  const segs = path.slice(1).map((b, i) => ({ a: path[i], b, len: Math.hypot(b.x - path[i].x, b.y - path[i].y) }));
  const total = segs.reduce((sum, g) => sum + g.len, 0) || 1;
  let rest = Math.min(1, Math.max(0, t)) * total;
  for (const g of segs) {
    if (rest <= g.len || g === segs[segs.length - 1]) {
      const u = g.len ? Math.min(1, rest / g.len) : 1;
      return { x: lerp(g.a.x, g.b.x, u), y: lerp(g.a.y, g.b.y, u), dir: g.b.x < g.a.x ? -1 : 1 };
    }
    rest -= g.len;
  }
  return { ...path[path.length - 1], dir: 1 };
}

function equalCells(img, count) {
  const w = img.naturalWidth / count;
  return Array.from({ length: count }, (_, i) => ({ x: Math.round(i * w), y: 0, w: Math.round(w), h: img.naturalHeight }));
}

function clipFor(cell, img) {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const pct = (v, d) => `${((v / d) * 100).toFixed(3)}%`;
  return `inset(${pct(cell.y, H)} ${pct(W - cell.x - cell.w, W)} ${pct(H - cell.y - cell.h, H)} ${pct(cell.x, W)})`;
}

function resolveCells(sprite, img) {
  if (sprite.cells?.length === sprite.frames) return sprite.cells;
  const found = splitCells(img, sprite.frames);
  if (!found) {
    console.error(`[sprite] ${sprite.sheet}: fewer than ${sprite.frames} separated poses; using equal columns. Tell Nick.`);
    return equalCells(img, sprite.frames);
  }
  if (SHOW_DEV) console.info(`[sprite] computed cells for ${sprite.sheet} (paste into story.json):`, JSON.stringify(found));
  return found;
}

/** Pose order for a direction: poses already facing it first, then mirrored ones. */
function cycleFor(facing, dir) {
  const want = dir > 0 ? 'right' : 'left';
  const order = facing.map((f, i) => ({ i, flip: f !== want }));
  return [...order.filter((o) => !o.flip), ...order.filter((o) => o.flip)];
}

function createCutout(sprite, { art }) {
  const layer = el('div', 'sprite-layer');
  const poses = Array.from({ length: sprite.frames }, () => el('img', 'canvas-img sprite-pose', { alt: '', draggable: 'false' }));
  const finalImg = sprite.finalImage ? el('img', 'canvas-img art-final', { alt: '', draggable: 'false' }) : null;
  if (finalImg) art.append(finalImg);
  const state = { cells: null, final: false, last: '' };
  let lastT = 0;

  /** Cells in % of the sheet: centre x + bottom y (the feet anchor). */
  function anchors(cells, img) {
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    return cells.map((c) => ({ cx: ((c.x + c.w / 2) / W) * 100, by: ((c.y + c.h) / H) * 100 }));
  }

  async function load() {
    if (!exists(sprite.sheet)) {
      warnMissing(sprite.sheet, 'sprite sheet');
      if (SHOW_DEV) layer.append(missingOutline(sprite.sheet, 'sprite-missing'));
    } else if (await loadImage(poses[0], sprite.sheet)) {
      const cells = resolveCells(sprite, poses[0]);
      state.cells = anchors(cells, poses[0]);
      poses.forEach((p, i) => {
        if (i > 0) p.src = poses[0].src;
        p.style.clipPath = clipFor(cells[i], poses[0]);
        p.style.transformOrigin = `${state.cells[i].cx}% ${state.cells[i].by}%`;
      });
      layer.append(...poses);
      draw(lastT);
    }
    if (finalImg) await loadImage(finalImg, sprite.finalImage);
  }

  function draw(t) {
    if (!state.cells) return;
    const pt = pathAt(sprite.path, t);
    const phase = t / WALK_FRAME_EVERY;
    const cycle = cycleFor(sprite.facing, pt.dir);
    const { i, flip } = cycle[Math.floor(phase) % cycle.length];
    const bob = t > 0 && t < 1 ? -STEP_BOB * Math.sin((phase % 1) * Math.PI) : 0;
    const c = state.cells[i];
    const tf = `translate(${(pt.x - c.cx).toFixed(2)}%, ${(pt.y - c.by + bob).toFixed(2)}%) scaleX(${flip ? -1 : 1})`;
    const key = `${i}|${tf}|${state.final}`;
    if (key === state.last) return;
    state.last = key;
    setStyle(poses[i], 'transform', tf);
    poses.forEach((p, j) => p.classList.toggle('is-shown', !state.final && j === i));
  }

  return {
    layer,
    load,
    stepFn: (step) => (shown) => {
      if (step.kind !== 'final') return;
      state.final = shown;
      finalImg?.classList.toggle('is-shown', shown);
      draw(lastT);
    },
    update(t) {
      lastT = t;
      draw(t);
    },
    showEnd() {
      state.final = Boolean(finalImg);
      finalImg?.classList.toggle('is-shown', state.final);
      lastT = 1;
      draw(1);
    },
  };
}

function createWalker(sprite, { frame }) {
  const layer = el('div', 'sprite-layer');
  const walker = el('div', 'sprite-walker');
  walker.style.width = `${sprite.box.w}%`;
  layer.append(walker);
  const size = { w: 0, h: 0 };
  new ResizeObserver(([e]) => {
    size.w = e.contentRect.width;
    size.h = e.contentRect.height;
  }).observe(frame);

  async function load() {
    const probe = new Image();
    if (await loadImage(probe, sprite.sheet)) {
      const row = sprite.layout !== 'column';
      const cw = row ? probe.naturalWidth / sprite.frames : probe.naturalWidth;
      const ch = row ? probe.naturalHeight : probe.naturalHeight / sprite.frames;
      walker.style.aspectRatio = `${cw} / ${ch}`;
      walker.style.backgroundImage = `url("${assetUrl(sprite.sheet)}")`;
      walker.style.backgroundSize = row ? `${sprite.frames * 100}% 100%` : `100% ${sprite.frames * 100}%`;
    } else if (SHOW_DEV) {
      walker.classList.add('is-missing');
      walker.append(missingOutline(`${sprite.sheet} (sprite)`, 'sprite-missing'));
    } else {
      walker.hidden = true;
    }
  }

  function draw(t, frameNo) {
    const pt = pathAt(sprite.path, t);
    setStyle(walker, 'transform', `translate(${((pt.x / 100) * size.w).toFixed(1)}px, ${((pt.y / 100) * size.h).toFixed(1)}px)`);
    const pos = sprite.frames > 1 ? `${(frameNo / (sprite.frames - 1)) * 100}%` : '0%';
    setStyle(walker, 'background-position', sprite.layout === 'column' ? `0% ${pos}` : `${pos} 0%`);
  }

  return {
    layer,
    load,
    stepFn: () => () => {},
    /** t = walk progress 0..1 (scroll), timeS = clock for drive "loop". */
    update(t, timeS) {
      const n = sprite.frames;
      const f = sprite.drive === 'loop' ? Math.floor(timeS * sprite.fps) % n : Math.floor(t / WALK_FRAME_EVERY) % n;
      draw(t, f);
    },
    showEnd() {
      draw(1, 0);
    },
  };
}

/**
 * @param {object} sprite normalized sprite
 * @param {{frame:HTMLElement, art:HTMLElement}} parts
 */
export function createSprite(sprite, parts) {
  return sprite.layout === 'auto' ? createCutout(sprite, parts) : createWalker(sprite, parts);
}
