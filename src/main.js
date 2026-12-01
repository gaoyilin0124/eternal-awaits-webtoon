// Boot: load story.json, build DOM, wire scroll engine + subsystems.

import './styles/base.css';
import './styles/scenes.css';
import './styles/text.css';
import './styles/debug.css';
import { loadStory } from './story-loader.js';
import { reportMissing } from './assets.js';
import { IS_DEBUG } from './config.js';
import { buildSlideView, requestSlide, loadWindow, slideOpacity } from './scenes.js';
import { buildTitle, fadeInTitle } from './cover.js';
import { createBackgrounds, earthWeight } from './backgrounds.js';
import { createScrollEngine } from './scroll.js';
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

/** The slide the reader is "in": switches halfway through each crossfade. */
function currentSlide(cursor) {
  return Math.round(cursor);
}

function warnMissingImages(model) {
  const paths = model.slides.map((s) => s.image);
  reportMissing([model.title.image, ...paths], 'image');
}

function buildViews(model) {
  const root = document.getElementById('story');
  const views = model.slides.map((slide) => buildSlideView(slide));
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

  const backgrounds = createBackgrounds();
  const renderText = createTextSlots(views);
  const audio = createAudio(model.audio, model.slides);
  const engine = createScrollEngine(views.map((v) => v.section));

  let lastIndex = -1;
  let lastCurrent = 0;
  engine.onFrame((cursor) => {
    const opacities = views.map((v, i) => slideOpacity(i, cursor));
    backgrounds.render(earthWeight(model.slides, cursor));
    views.forEach((v, i) => setStyle(v.frame, 'opacity', String(opacities[i])));
    renderText(cursor);
    audio.render(cursor);
    const current = currentSlide(cursor);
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
