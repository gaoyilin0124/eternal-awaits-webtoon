import './styles/base.css';
import './styles/scenes.css';
import './styles/debug.css';
import { loadStory } from './story-loader.js';
import { exists, reportMissing } from './assets.js';
import { buildSlideView, requestSlide, loadWindow } from './scenes.js';
import { buildTitle, fadeInTitle } from './cover.js';
import { createBackgrounds, earthWeight } from './backgrounds.js';
import { createScrollEngine } from './scroll.js';
import { initDebug } from './debug.js';
import { IS_DEBUG } from './config.js';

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

function buildViews(model) {
  const root = document.getElementById('story');
  const views = model.slides.map((slide) => buildSlideView(slide, hasCutout(slide)));
  views.forEach((v) => root.append(v.section));
  return views;
}

function warnMissingImages(model) {
  const paths = model.slides.flatMap((s) => [s.image, s.bg, s.cat.image, ...s.cat.frames]);
  reportMissing([model.title.image, ...paths], 'image');
}

async function boot() {
  const model = await loadStory();
  warnMissingImages(model);
  const views = buildViews(model);
  const titleNode = buildTitle(model.title, views[0]);
  const coverReady = requestSlide(views[0]);
  requestSlide(views[1]);
  requestSlide(views[2]);
  fadeInTitle(titleNode, model.title, coverReady);
  if (IS_DEBUG) initDebug(views);

  const backgrounds = createBackgrounds();
  const engine = createScrollEngine(views.map((v) => v.section), {
    onJumpForward: () => {},
    onJumpBack: () => {},
  });
  let lastIndex = -1;
  engine.onFrame((cursor) => {
    backgrounds.render(earthWeight(model.slides, cursor));
    const index = Math.round(cursor);
    if (index !== lastIndex) {
      lastIndex = index;
      loadWindow(views, index);
    }
  });
}

boot().catch(showBootError);
