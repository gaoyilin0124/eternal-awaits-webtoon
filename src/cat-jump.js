// The jumping cat: ONE fixed-position jumper for the whole story (never two cats).
//
//   rest on slide i      jumper sits on slide i's live spot (moves with the slide)
//   pair k → k+1 (jump)  A = slide k spot as when pinned (follow: stays fixed in viewport
//                            while slide k scrolls away)
//                        B = slide k+1 spot as when pinned (the cat lands where the slide
//                            settles; the slide scrolls in under it). Both re-read every
//                            frame from layout, so landing is exact at any size.
//                        J.t 0→1 driven by a gsap timeline (crouch, arc, land),
//                        played on trigger, reversed on scroll back
//   pair k → k+1 (fade)  no motion: jumper rests on k, then on k+1, with the slide's opacity
//
// Faces show the real cutout (cat.image / frames) or, in dev/?debug, a proxy box.

import gsap from 'gsap';
import { el, setStyle } from './dom.js';
import { assetUrl } from './config.js';
import { frameRects } from './scenes.js';
import { pairAt, airborne, landingAt } from './jump-math.js';

const REST0 = Object.freeze({ t: 0, sx: 1, sy: 1, rot: 0, pose: 0 });
const REST1 = Object.freeze({ t: 1, sx: 1, sy: 1, rot: 0, pose: 1 });

/** Spot box in px: {cx, bottom, w, h} from a frame rect + % spot. */
function spotBox(rect, spot, ratio) {
  const w = (spot.w / 100) * rect.width;
  const h = spot.h ? (spot.h / 100) * rect.height : w / (ratio || 1);
  const left = rect.left + (spot.x / 100) * rect.width;
  const top = rect.top + (spot.y / 100) * rect.height;
  return { cx: left + w / 2, bottom: top + h, w, h };
}

function buildJumpTimeline(J, sfx) {
  const tl = gsap.timeline({ paused: true });
  tl.to(J, { sx: 1.08, sy: 0.85, duration: 0.12, ease: 'power1.out' })
    .addLabel('launch')
    .call(() => sfx('jump'))
    .to(J, { t: 1, duration: 0.56, ease: 'power1.inOut' }, 'launch')
    .fromTo(J, { rot: -10 }, { rot: 10, duration: 0.56, ease: 'none', immediateRender: false }, 'launch')
    .to(J, { sx: 0.93, sy: 1.15, duration: 0.2, ease: 'power1.out' }, 'launch')
    .to(J, { sx: 1, sy: 1, duration: 0.2 }, 'launch+=0.3')
    .to(J, { pose: 1, duration: 0.2, ease: 'none' }, 'launch+=0.48')
    .addLabel('touch', 'launch+=0.56')
    .to(J, { sx: 1.06, sy: 0.9, rot: 0, duration: 0.05 }, 'touch')
    .to(J, { sx: 1, sy: 1, duration: 0.12, ease: 'back.out(2)' })
    .call(() => sfx('land'));
  return tl;
}

function buildFace(info, slide) {
  if (info.real) {
    const img = el('img', 'cat-face-img', { alt: '', draggable: 'false' });
    img.src = assetUrl(slide.cat.image);
    img.addEventListener('load', () => {
      info.ratio = img.naturalWidth / img.naturalHeight; // runtime measurement, not story data
    }, { once: true });
    return img;
  }
  const proxy = el('div', 'proxy-cat');
  proxy.textContent = `CAT ${slide.id}`;
  return proxy;
}

/**
 * @param {object[]} slides normalized slides
 * @param {object[]} views slide views (scenes.js)
 * @param {{avail:boolean, real:boolean, ratio:number|null}[]} cats per-slide cat info
 * @param {boolean[]} jumpPairs jumpPairs[k] = pair k→k+1 uses the jump (else fade)
 * @param {(name:string)=>void} sfx
 */
export function createCatJump(slides, views, cats, jumpPairs, sfx) {
  const root = el('div', 'jumper', { 'aria-hidden': 'true' });
  const faces = [el('div', 'cat-face'), el('div', 'cat-face')];
  const shadow = el('div', 'jump-shadow', { 'aria-hidden': 'true' });
  root.append(...faces);
  document.body.append(shadow, root);

  const faceSlide = [-1, -1];
  const base = { w: 0, h: 0 };
  let active = null; // { k, tl, J }

  function setFace(n, i) {
    if (faceSlide[n] === i) return;
    faceSlide[n] = i;
    faces[n].replaceChildren(buildFace(cats[i], slides[i]));
  }

  function setFrame(n, i, t) {
    const { frames } = slides[i].cat;
    const img = faces[n].firstElementChild;
    if (!cats[i].real || frames.length === 0 || !(img instanceof HTMLImageElement)) return;
    const path = t > 0 && t < 1 ? frames[Math.min(frames.length - 1, Math.floor(t * frames.length))] : slides[i].cat.image;
    const url = assetUrl(path);
    if (!img.src.endsWith(url)) img.src = url;
  }

  function settle(a) {
    if (a) a.tl.progress(a.tl.reversed() ? 0 : 1).kill();
  }

  function start(k, fromEnd) {
    settle(active);
    const J = { ...(fromEnd ? REST1 : REST0) };
    active = { k, J, tl: buildJumpTimeline(J, sfx) };
    if (fromEnd) active.tl.progress(1).reverse();
    else active.tl.play(0);
  }

  function box(i, which) {
    return spotBox(frameRects(views[i])[which], slides[i].cat.spot, cats[i].ratio);
  }

  function draw(b, J, dir, opacityA, opacityB) {
    if (Math.abs(b.w - base.w) > 1 || Math.abs(b.h - base.h) > 1) {
      if (!airborne(J)) {
        base.w = b.w;
        base.h = b.h;
        root.style.width = `${b.w}px`;
        root.style.height = `${b.h}px`;
      }
    }
    const sx = (b.w / (base.w || 1)) * J.sx;
    const sy = (b.h / (base.h || 1)) * J.sy;
    const tf = `translate(${(b.cx - base.w / 2).toFixed(1)}px, ${(b.bottom - base.h).toFixed(1)}px) `
      + `rotate(${(J.rot * dir).toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    setStyle(root, 'transform', tf);
    setStyle(root, 'visibility', 'visible');
    setStyle(faces[0], 'opacity', opacityA.toFixed(3));
    setStyle(faces[1], 'opacity', opacityB.toFixed(3));
  }

  function hide() {
    setStyle(root, 'visibility', 'hidden');
    setStyle(shadow, 'opacity', '0');
  }

  function drawRest(i, opacity) {
    if (!cats[i].avail) return hide();
    setFace(0, i);
    setFrame(0, i, 0);
    setStyle(shadow, 'opacity', '0');
    return draw(box(i, 'live'), REST0, 1, opacity, 0);
  }

  function drawFlight(k, J) {
    const A = box(k, 'pinned');
    const B = box(k + 1, 'pinned');
    setFace(0, k);
    setFace(1, k + 1);
    setFrame(0, k, J.t);
    const pos = landingAt(A, B, J.t, window.innerHeight);
    draw(pos, J, Math.sign(B.cx - A.cx) || 1, 1 - J.pose, J.pose);
    const flying = J.t > 0 && J.t < 1;
    setStyle(shadow, 'opacity', flying ? '0.22' : '0');
    if (flying) {
      const sw = pos.w * 0.7 * (1 - 0.5 * Math.sin(Math.PI * J.t));
      setStyle(shadow, 'transform', `translate(${(pos.cx - sw / 2).toFixed(1)}px, ${(pos.ground - 6).toFixed(1)}px)`);
      setStyle(shadow, 'width', `${sw.toFixed(0)}px`);
    }
  }

  /** Per-frame render from the scroll cursor; opacityOf(i) = current slide opacity. */
  function render(cursor, threshold, opacityOf) {
    const { k, p } = pairAt(cursor, slides.length, active);
    if (active && active.k === k && (active.tl.isActive() || p > 0)) return drawFlight(k, active.J);
    if (p === 0 || k >= slides.length - 1) return drawRest(k, opacityOf(k));
    if (jumpPairs[k]) return drawFlight(k, p >= threshold ? REST1 : REST0);
    const i = p < threshold ? k : k + 1;
    return drawRest(i, opacityOf(i));
  }

  return {
    render,
    forward(k) {
      if (!jumpPairs[k]) return;
      if (active?.k === k) active.tl.play();
      else start(k, false);
    },
    back(k) {
      if (!jumpPairs[k]) return;
      if (active?.k === k) active.tl.reverse();
      else start(k, true);
    },
  };
}
