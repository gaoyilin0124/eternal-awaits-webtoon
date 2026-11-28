// Boot: load story.json, build DOM, wire scroll engine + subsystems.

import './styles/base.css';
import './styles/scenes.css';
import './styles/cat.css';
import './styles/text.css';
import './styles/debug.css';
import { loadStory } from './story-loader.js';
import { exists, reportMissing } from './assets.js';
import { IS_DEBUG, SHOW_DEV, REDUCED_MOTION, JUMP_TRIGGER_VIEWPORT } from './config.js';
import { buildSlideView, requestSlide, loadWindow, slideOpacity } from './scenes.js';
import { buildTitle, fadeInTitle } from './cover.js';
import { createBackgrounds, earthWeight } from './backgrounds.js';
import { createScrollEngine } from './scroll.js';
import { createCatJump } from './cat-jump.js';
import { initDebug } from './debug.js';
import { createTextSlots } from './text-slots.js';
import { createAudio } from './audio.js';
import { setStyle } from './dom.js';

function showBootError(err) {
  console.error(err);
  const pre = document.createElement('pre');
  pre.className = 'boot-error';
  pre.textContent = String(err?.message ?? err);
  document.body.append(pre);
}

/** A slide has a real cutout when both its cat-free bg and cat image exist. */
function hasCutout(slide) {
  return exists(slide.bg) && exists(slide.cat.image);
}

/** Per-slide cat info. Proxy cats (no cutout) only take part in dev / ?debug. */
function catInfo(slide) {
  const real = hasCutout(slide);
  const avail = slide.cat.spot.w > 0 && (real || SHOW_DEV);
  return { real, avail, ratio: null };
}

/** jumpPairs[k]: pair k → k+1 jumps (cat on both sides, motion allowed), else plain fade. */
function jumpPairsFor(cats) {
  return cats.slice(0, -1).map((c, k) => !REDUCED_MOTION && c.avail && cats[k + 1].avail);
}

/** The slide the reader is "in": switches when the next slide crosses the jump threshold. */
function currentSlide(cursor, threshold) {
  const k = Math.floor(cursor);
  return cursor - k >= threshold ? k + 1 : k;
}

function warnMissingImages(model) {
  const paths = model.slides.flatMap((s) => [s.image, s.bg, s.cat.image, ...s.cat.frames]);
  reportMissing([model.title.image, ...paths], 'image');
}

function buildViews(model) {
  const root = document.getElementById('story');
  const views = model.slides.map((slide) => buildSlideView(slide, hasCutout(slide)));
  views.forEach((v) => root.append(v.section));
  return views;
}

function startCover(model, views) {
  const titleNode = buildTitle(model.title, views[0]);
  const coverReady = requestSlide(views[0]);
  requestSlide(views[1]);
  if (views[2]) requestSlide(views[2]);
  fadeInTitle(titleNode, model.title, coverReady);
}

async function boot() {
  const model = await loadStory();
  warnMissingImages(model);
  const views = buildViews(model);
  startCover(model, views);
  if (IS_DEBUG) initDebug(views);

  const cats = model.slides.map(catInfo);
  const jumpPairs = jumpPairsFor(cats);
  const backgrounds = createBackgrounds();
  const renderText = createTextSlots(views);
  const audio = createAudio(model.audio, model.slides);
  const cat = createCatJump(model.slides, views, cats, jumpPairs, (name) => audio.play(name));
  const engine = createScrollEngine(views.map((v) => v.section), {
    onJumpForward: (k) => cat.forward(k),
    onJumpBack: (k) => cat.back(k),
  });

  const threshold = 1 - JUMP_TRIGGER_VIEWPORT;
  let lastIndex = -1;
  let lastCurrent = 0;
  engine.onFrame((cursor) => {
    const opacities = views.map((v, i) => slideOpacity(i, cursor, jumpPairs));
    backgrounds.render(earthWeight(model.slides, cursor));
    cat.render(cursor, threshold, (i) => opacities[i]);
    views.forEach((v, i) => setStyle(v.frame, 'opacity', String(opacities[i])));
    renderText(cursor);
    audio.render(cursor);
    const current = currentSlide(cursor, threshold);
    if (current !== lastCurrent) {
      lastCurrent = current;
      model.slides[current].audio.sfx.forEach((name) => audio.play(name));
    }
    const index = Math.round(cursor);
    if (index !== lastIndex) {
      lastIndex = index;
      loadWindow(views, index);
    }
  });
}

boot().catch(showBootError);
