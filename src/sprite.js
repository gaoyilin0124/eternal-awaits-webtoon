// Sprite-sheet animation (spec §6). The sheet file is never cut or edited:
//   in place (layout auto): the sheet is a scene-size canvas with the poses already drawn;
//     each pose = the whole sheet clipped (clip-path) to its cell, one visible at a time.
//   path walk (row/column): one box showing a cell via background-position, moved along `path`.

import { SHOW_DEV, WALK_FRAME_EVERY, assetUrl } from './config.js';
import { el, missingOutline, setStyle } from './dom.js';
import { exists, loadImage, warnMissing } from './assets.js';
import { splitCells } from './alpha.js';

const lerp = (a, b, t) => a + (b - a) * t;

/** Point at fraction t along a polyline of {x,y} (% coords). */
export function pointOnPath(path, t) {
  if (path.length === 1) return path[0];
  const segs = path.slice(1).map((b, i) => ({ a: path[i], b, len: Math.hypot(b.x - path[i].x, b.y - path[i].y) }));
  const total = segs.reduce((s, g) => s + g.len, 0) || 1;
  let rest = Math.min(1, Math.max(0, t)) * total;
  for (const g of segs) {
    if (rest <= g.len || g === segs[segs.length - 1]) {
      const u = g.len ? rest / g.len : 1;
      return { x: lerp(g.a.x, g.b.x, u), y: lerp(g.a.y, g.b.y, u) };
    }
    rest -= g.len;
  }
  return path[path.length - 1];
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

function createInPlace(sprite, { frame, art }) {
  const layer = el('div', 'sprite-layer');
  const poses = Array.from({ length: sprite.frames }, () => el('img', 'canvas-img sprite-pose', { alt: '', draggable: 'false' }));
  const finalImg = sprite.finalImage ? el('img', 'canvas-img art-final', { alt: '', draggable: 'false' }) : null;
  if (finalImg) art.append(finalImg);
  const flags = { pose: new Set(), final: false };
  let ready = false;

  function render() {
    const pose = flags.pose.size ? Math.max(...flags.pose) : 0;
    poses.forEach((p, i) => p.classList.toggle('is-shown', ready && !flags.final && i === pose));
    finalImg?.classList.toggle('is-shown', flags.final);
  }

  async function load() {
    if (!exists(sprite.sheet)) {
      warnMissing(sprite.sheet, 'sprite sheet');
      if (SHOW_DEV) layer.append(missingOutline(sprite.sheet, 'sprite-missing'));
    } else if (await loadImage(poses[0], sprite.sheet)) {
      const cells = resolveCells(sprite, poses[0]);
      poses.forEach((p, i) => {
        if (i > 0) p.src = poses[0].src;
        p.style.clipPath = clipFor(cells[i], poses[0]);
      });
      layer.append(...poses);
      ready = true;
    }
    if (finalImg) await loadImage(finalImg, sprite.finalImage);
    render();
  }

  return {
    layer,
    load,
    stepFn: (step) => (shown) => {
      if (step.kind === 'final') flags.final = shown;
      else if (shown) flags.pose.add(step.pose);
      else flags.pose.delete(step.pose);
      render();
    },
    update() {},
    showEnd() {
      flags.final = Boolean(finalImg);
      flags.pose = new Set([sprite.frames - 1]);
      render();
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
    const pt = pointOnPath(sprite.path, t);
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
  return sprite.inPlace ? createInPlace(sprite, parts) : createWalker(sprite, parts);
}
