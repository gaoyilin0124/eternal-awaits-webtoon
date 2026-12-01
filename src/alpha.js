// Read-only alpha analysis of loaded team PNGs (bubble centres, sprite pose cells).
// Draws a downscaled copy into an offscreen canvas and reads it; the file is never written.

const SAMPLE_W = 400;
const ALPHA_MIN = 16;

function alphaGrid(img) {
  const scale = Math.min(1, SAMPLE_W / img.naturalWidth);
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  return { w, h, scale, at: (x, y) => data[(y * w + x) * 4 + 3] >= ALPHA_MIN };
}

function boundsIn(g, x0, x1) {
  let top = g.h;
  let bottom = -1;
  let left = x1;
  let right = x0 - 1;
  for (let y = 0; y < g.h; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      if (!g.at(x, y)) continue;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  return bottom < 0 ? null : { left, top, right: right + 1, bottom: bottom + 1 };
}

/**
 * Bounding box of the opaque pixels, as % of the image (null if fully transparent / unreadable).
 * @param {HTMLImageElement} img loaded image
 * @returns {{x:number,y:number,w:number,h:number}|null}
 */
export function alphaBox(img) {
  try {
    const g = alphaGrid(img);
    const b = boundsIn(g, 0, g.w);
    if (!b) return null;
    return { x: (b.left / g.w) * 100, y: (b.top / g.h) * 100, w: ((b.right - b.left) / g.w) * 100, h: ((b.bottom - b.top) / g.h) * 100 };
  } catch {
    return null;
  }
}

/** Column runs of opaque pixels, split at empty columns. */
function columnRuns(g) {
  const runs = [];
  let start = -1;
  for (let x = 0; x <= g.w; x += 1) {
    let filled = false;
    for (let y = 0; x < g.w && y < g.h && !filled; y += 1) filled = g.at(x, y);
    if (filled && start < 0) start = x;
    if (!filled && start >= 0) {
      runs.push([start, x]);
      start = -1;
    }
  }
  return runs;
}

/** Merge the runs separated by the smallest gaps until `count` remain. */
function mergeRuns(runs, count) {
  let merged = runs.map((r) => [...r]);
  while (merged.length > count) {
    let best = 0;
    for (let i = 1; i < merged.length - 1; i += 1) {
      if (merged[i + 1][0] - merged[i][1] < merged[best + 1][0] - merged[best][1]) best = i;
    }
    merged = [...merged.slice(0, best), [merged[best][0], merged[best + 1][1]], ...merged.slice(best + 2)];
  }
  return merged;
}

/**
 * Split an in-place sprite sheet into `count` pose cells (left → right), px of the natural image.
 * @returns {{x:number,y:number,w:number,h:number}[]|null} null when fewer separated poses than count
 */
export function splitCells(img, count) {
  try {
    const g = alphaGrid(img);
    const runs = columnRuns(g);
    if (runs.length < count) return null;
    const inv = 1 / g.scale;
    return mergeRuns(runs, count).map(([x0, x1]) => {
      const b = boundsIn(g, x0, x1);
      const pad = 2;
      const left = Math.max(0, b.left - pad);
      const top = Math.max(0, b.top - pad);
      return {
        x: Math.round(left * inv),
        y: Math.round(top * inv),
        w: Math.round((Math.min(g.w, b.right + pad) - left) * inv),
        h: Math.round((Math.min(g.h, b.bottom + pad) - top) * inv),
      };
    });
  } catch {
    return null;
  }
}
