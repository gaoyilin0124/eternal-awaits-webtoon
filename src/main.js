// Boot: load story.json, build beat DOM, wire scroll map + subsystems.
//
//   story.json → story-loader (validate, normalize) → beat views (scenes / narration)
//   scroll position → timeline.locate → { beat k, local, crossfade p }
//     → transitions (opacity/scale) · steps (reveals + sfx) · sprite · backgrounds · audio

import './styles/base.css';
import './styles/scenes.css';
import './styles/text.css';
import './styles/narration.css';
import './styles/sprite.css';
import './styles/end-credits.css';
import './styles/debug.css';
import { loadStory } from './story-loader.js';
import { IS_DEBUG, REDUCED_MOTION, LOAD_AHEAD, LOAD_BEHIND, WALK_STEPS } from './config.js';
import { buildSceneView } from './scenes.js';
import { buildNarrationView } from './narration.js';
import { buildEndView } from './end-credits.js';
import { buildTitle, fadeInTitle } from './cover.js';
import { createBackgrounds, sectionWeights } from './backgrounds.js';
import { createScrollEngine } from './scroll.js';
import { buildTimeline, locate, stepsAt, walkProgress } from './timeline.js';
import { beatVisual } from './transitions.js';
import { createStepper } from './steps.js';
import { initDebug } from './debug.js';
import { createAudio } from './audio.js';
import { createAutoScroll } from './autoscroll.js';
import { setStyle } from './dom.js';

const BACKDROP = 'art/background.jpg';

function showBootError(err) {
  console.error(err);
  const pre = document.createElement('pre');
  pre.className = 'boot-error';
  pre.textContent = String(err?.message ?? err);
  document.body.append(pre);
}

function buildViews(model) {
  const stage = document.getElementById('stage');
  const build = {
    narration: (beat) => buildNarrationView(beat),
    end: (beat) => buildEndView(beat, model.audio.credits),
  };
  const views = model.beats.map((beat) => (build[beat.type] ?? buildSceneView)(beat));
  views.forEach((v) => stage.append(v.root));
  return views;
}

function loadWindow(views, k) {
  const from = Math.max(0, k - LOAD_BEHIND);
  const to = Math.min(views.length - 1, k + LOAD_AHEAD);
  for (let i = from; i <= to; i += 1) views[i].load();
}

function startCover(model, views) {
  const titleNode = buildTitle(model.title, views[0]);
  fadeInTitle(titleNode, model.title, views[0].load());
  loadWindow(views, 0);
}

function paintBeat(view, visual, active) {
  const { root } = view;
  setStyle(root, 'opacity', visual.opacity.toFixed(3));
  setStyle(root, 'transform', visual.scale === 1 ? 'none' : `scale(${visual.scale.toFixed(4)})`);
  setStyle(root, 'visibility', visual.opacity > 0 ? 'visible' : 'hidden');
  root.classList.toggle('is-active', active);
}

function createRenderer(model, views, timeline, sys) {
  let lastPos = -1;
  let lastK = -1;
  /** Beat mostly on screen; enter SFX fire when it advances by one (scrolling forward). */
  let lastNear = -1;
  const hasLoop = views.some((v) => v.beat.sprite?.drive === 'loop');
  return (pos, timeS) => {
    if (pos === lastPos && !hasLoop) return;
    lastPos = pos;
    const loc = locate(timeline, pos);
    views.forEach((view, i) => {
      const n = view.steps.length;
      const shown = i < loc.k ? n : i > loc.k ? 0 : stepsAt(loc.local, n);
      sys.stepper.set(i, shown, i === loc.k);
      paintBeat(view, beatVisual(i, loc), i === loc.k || (i === loc.k + 1 && loc.p > 0));
    });
    [loc.k, loc.k + 1].filter((i) => views[i]?.sprite).forEach((i) => {
      const t = i === loc.k ? walkProgress(loc.local, WALK_STEPS) : 0;
      views[i].sprite.update(t, timeS);
    });
    [loc.k, loc.k + 1].filter((i) => views[i]?.roll).forEach((i) => {
      views[i].roll(i === loc.k ? Math.min(1, loc.local / timeline.segs[i].hold) : 0);
    });
    const weights = sectionWeights(model.beats, loc);
    sys.backgrounds.render(sectionWeights(model.beats, loc, 'backdrop'));
    sys.audio.render(weights);
    const near = loc.p > 0.5 ? loc.k + 1 : loc.k;
    if (near !== lastNear) {
      const sfx = model.beats[near].enterSfx;
      if (sfx && near === lastNear + 1) sys.audio.play(sfx, near);
      lastNear = near;
    }
    sys.audio.scope(near);
    if (loc.k !== lastK) {
      lastK = loc.k;
      loadWindow(views, loc.k);
    }
    sys.debug?.hud(model.beats[loc.k].id, sys.stepper.shownOf(loc.k), views[loc.k].steps.length, pos);
  };
}

/** Reduced motion: beats stack in normal flow with every step visible; no pin, scrub or smooth scroll. */
function startReduced(model, views, sys) {
  document.documentElement.classList.add('is-reduced');
  views.forEach((v, i) => {
    sys.stepper.set(i, v.steps.length);
    v.sprite?.showEnd();
  });
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    const i = views.findIndex((v) => v.root === e.target);
    loadWindow(views, i);
    const weights = sectionWeights(model.beats, { k: i, p: 0 });
    sys.backgrounds.render(sectionWeights(model.beats, { k: i, p: 0 }, 'backdrop'));
    sys.audio.render(weights);
  }), { rootMargin: '-45% 0px -45% 0px' });
  views.forEach((v) => io.observe(v.root));
}

async function boot() {
  const model = await loadStory();
  const views = buildViews(model);
  startCover(model, views);
  const audio = createAudio(model.audio);
  const sys = {
    audio,
    backgrounds: createBackgrounds(BACKDROP),
    stepper: createStepper(views, (name, owner) => audio.play(name, owner)),
    debug: IS_DEBUG ? initDebug(views) : null,
  };
  if (REDUCED_MOTION) {
    startReduced(model, views, sys);
    return;
  }
  const timeline = buildTimeline(model.beats, views.map((v) => v.steps.length));
  const engine = createScrollEngine(document.getElementById('track'), timeline);
  engine.onFrame(createRenderer(model, views, timeline, sys));
  createAutoScroll(engine);
}

boot().catch(showBootError);
