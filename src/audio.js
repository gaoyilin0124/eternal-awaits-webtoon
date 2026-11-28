// Optional audio (never breaks the site): Howler beds + SFX.
//   - nothing plays before the first user gesture; muted by default (localStorage)
//   - beds loop; volume per bed = volumeIn × volumeOut (Boat pattern), scrubbed by the cursor
//   - missing files: one console.warn at boot, then silent forever (never requested)

import { Howl } from 'howler';
import { assetUrl } from './config.js';
import { el } from './dom.js';
import { exists, reportMissing, warnMissing } from './assets.js';

const STORAGE_KEY = 'eternal-awaits:sound';
const VOLUME_EPSILON = 0.01;
const SFX_VOLUME = 0.8;

function readEnabled() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

function saveEnabled(on) {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    /* storage unavailable (private mode): state just isn't remembered */
  }
}

function makeHowl(path, loop) {
  if (!exists(path)) return null;
  return new Howl({
    src: [assetUrl(path)],
    loop,
    volume: loop ? 0 : SFX_VOLUME,
    onloaderror: () => warnMissing(path, 'audio (failed to load)'),
    onplayerror: () => warnMissing(path, 'audio (failed to play)'),
  });
}

/** Bed weights for a cursor: the bed of slide k fades out (volumeOut) as slide k+1's fades in (volumeIn). */
function bedWeights(slides, cursor) {
  const k = Math.min(Math.floor(cursor), slides.length - 1);
  const p = cursor - k;
  const out = slides[k].audio.bed;
  const into = slides[Math.min(k + 1, slides.length - 1)].audio.bed;
  const weights = { [out]: 1 - p };
  weights[into] = (weights[into] ?? 0) + p;
  return weights;
}

function buildToggle(onChange) {
  const btn = el('button', 'sound-toggle', { type: 'button' });
  const paint = (on) => {
    btn.textContent = on ? 'Sound on' : 'Sound off';
    btn.setAttribute('aria-pressed', String(on));
  };
  btn.addEventListener('click', () => onChange(paint));
  document.body.append(btn);
  return paint;
}

/**
 * @param {{beds: Record<string,string>, sfx: Record<string,string>}} audio
 * @param {object[]} slides
 */
export function createAudio(audio, slides) {
  reportMissing([...Object.values(audio.beds), ...Object.values(audio.sfx)], 'audio');
  let enabled = readEnabled();
  let unlocked = false;
  let beds = null;
  const sfx = new Map();
  const volumes = new Map();

  function ensureBeds() {
    if (beds) return;
    beds = new Map(Object.entries(audio.beds).map(([name, path]) => [name, makeHowl(path, true)]));
  }

  function applyPlayState() {
    if (!unlocked) return;
    ensureBeds();
    beds.forEach((howl) => {
      if (!howl) return;
      if (enabled && !howl.playing()) howl.play();
      if (!enabled) howl.pause();
    });
  }

  const paint = buildToggle((repaint) => {
    enabled = !enabled;
    saveEnabled(enabled);
    unlocked = true;
    repaint(enabled);
    applyPlayState();
  });
  paint(enabled);

  const unlock = () => {
    unlocked = true;
    applyPlayState();
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach((type) => {
    window.addEventListener(type, unlock, { once: true, passive: true });
  });

  return {
    /** Per-frame bed volumes from the cursor. */
    render(cursor) {
      if (!beds || !enabled) return;
      const weights = bedWeights(slides, cursor);
      beds.forEach((howl, name) => {
        if (!howl) return;
        const v = weights[name] ?? 0;
        if (Math.abs((volumes.get(name) ?? -1) - v) < VOLUME_EPSILON) return;
        volumes.set(name, v);
        howl.volume(v);
      });
    },
    /** Fire a named SFX (no-op when muted, locked or missing). */
    play(name) {
      if (!enabled || !unlocked) return;
      const path = audio.sfx[name];
      if (!path) return;
      if (!sfx.has(name)) sfx.set(name, makeHowl(path, false));
      sfx.get(name)?.play();
    },
  };
}
