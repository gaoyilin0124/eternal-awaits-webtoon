// Optional audio (never breaks the site): Howler beds + SFX.
//   - nothing plays before the first user gesture; muted by default (localStorage)
//   - beds loop; volume per bed follows the section weights, scrubbed by scroll
//   - missing files: one console.warn at boot, then silent forever (never requested)

import { Howl } from 'howler';
import { assetUrl } from './config.js';
import { el } from './dom.js';
import { exists, reportMissing, warnMissing } from './assets.js';

const STORAGE_KEY = 'eternal-awaits:sound';
const VOLUME_EPSILON = 0.01;
const SFX_VOLUME = 0.8;
/** Background beds play at this fraction of full volume (Nick 2026-12-01: half). */
const BED_VOLUME = 0.5;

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

/** Bed weights from section weights: flashback uses the earth bed unless a flashback bed exists. */
function bedWeights(beds, sections) {
  const weights = {};
  Object.entries(sections).forEach(([section, w]) => {
    const bed = section === 'flashback' && !beds.flashback ? 'earth' : section;
    weights[bed] = (weights[bed] ?? 0) + w;
  });
  return weights;
}

function buildToggle(onChange) {
  const btn = el('button', 'sound-toggle', { type: 'button' });
  const paint = (on) => {
    btn.textContent = on ? 'Sound on' : 'Sound off';
    btn.setAttribute('aria-pressed', String(on));
  };
  btn.addEventListener('click', () => onChange(paint));
  (document.querySelector('.ui-bar') ?? document.body).append(btn);
  return paint;
}

/**
 * @param {{beds: Record<string,string>, sfx: Record<string,string>}} audio
 */
export function createAudio(audio) {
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
    /** Per-frame bed volumes from the section weights (volumeIn × volumeOut across a crossfade). */
    render(sections) {
      if (!beds || !enabled) return;
      const weights = bedWeights(audio.beds, sections);
      beds.forEach((howl, name) => {
        if (!howl) return;
        const v = weights[name] ?? 0;
        if (Math.abs((volumes.get(name) ?? -1) - v) < VOLUME_EPSILON) return;
        volumes.set(name, v);
        howl.volume(v * BED_VOLUME);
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
