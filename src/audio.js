// Optional audio (never breaks the site): Howler beds + SFX.
//   - nothing plays before the first user gesture; on by default, choice kept in localStorage
//   - beds loop; volume per bed follows the section weights, scrubbed by scroll
//   - missing files: one console.warn at boot, then silent forever (never requested)

import { Howl } from 'howler';
import { assetUrl } from './config.js';
import { el } from './dom.js';
import { exists, reportMissing, warnMissing } from './assets.js';

const STORAGE_KEY = 'eternal-awaits:sound';
const VOLUME_EPSILON = 0.01;
const SFX_VOLUME = 0.8;
/** Background beds play at this fraction of full volume (kept well under the SFX). */
const BED_VOLUME = 0.08;
/** A clip whose beat is left fades out this fast. */
const LEAVE_FADE_MS = 400;
/** Clipped SFX ({src, maxMs}) fade out over this long before their cut point. */
const CLIP_FADE_MS = 1500;

/** SFX entries are a path, or {src, maxMs, volume?} (volume 0–1, default SFX_VOLUME) to play only the start of a long file. */
const sfxSrc = (entry) => (typeof entry === 'string' ? entry : entry.src);

function readEnabled() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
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

/** Play only the first maxMs of a long file, fading out at the end; restarts cleanly on replay. */
function playClip(howl, maxMs, volume = SFX_VOLUME) {
  howl.stop();
  howl.volume(volume);
  const id = howl.play();
  const fadeAt = Math.max(0, maxMs - CLIP_FADE_MS);
  howl.once('play', () => {
    window.setTimeout(() => {
      if (!howl.playing(id)) return;
      howl.fade(volume, 0, CLIP_FADE_MS, id);
      howl.once('fade', () => howl.stop(id), id);
    }, fadeAt);
  }, id);
  return id;
}

/** Fade a playing sound out quickly, then stop it. */
function fadeStop(howl, id) {
  if (!howl.playing(id)) return;
  howl.fade(howl.volume(id), 0, LEAVE_FADE_MS, id);
  howl.once('fade', () => howl.stop(id), id);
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
 * @param {{beds: Record<string,string>, sfx: Record<string,string|{src:string,maxMs:number}>}} audio
 */
export function createAudio(audio) {
  reportMissing([...Object.values(audio.beds), ...Object.values(audio.sfx).map(sfxSrc)], 'audio');
  let enabled = readEnabled();
  let unlocked = false;
  let beds = null;
  const sfx = new Map();
  const volumes = new Map();
  /** Last section weights from the renderer; applied on unlock so beds start at the right level. */
  let lastSections = null;
  /** Clips playing for a beat: { howl, id, owner } — stopped when that beat is left. */
  let clips = [];

  function ensureBeds() {
    if (beds) return;
    beds = new Map(Object.entries(audio.beds).map(([name, path]) => [name, makeHowl(path, true)]));
    // Preload SFX with the beds so a long file is ready before its scene (no first-play delay).
    Object.entries(audio.sfx).forEach(([name, entry]) => sfx.set(name, makeHowl(sfxSrc(entry), false)));
  }

  function applyPlayState() {
    if (!unlocked) return;
    ensureBeds();
    beds.forEach((howl) => {
      if (!howl) return;
      if (enabled && !howl.playing()) howl.play();
      if (!enabled) howl.pause();
    });
    if (!enabled) clips.forEach((c) => c.howl.stop(c.id));
    if (enabled && lastSections) setBedVolumes(lastSections);
  }

  function setBedVolumes(sections) {
    const weights = bedWeights(audio.beds, sections);
    beds.forEach((howl, name) => {
      if (!howl) return;
      const v = weights[name] ?? 0;
      if (Math.abs((volumes.get(name) ?? -1) - v) < VOLUME_EPSILON) return;
      volumes.set(name, v);
      howl.volume(v * BED_VOLUME);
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
      lastSections = sections;
      if (beds && enabled) setBedVolumes(sections);
    },
    /** Stop clips that belong to a beat other than the one on screen. */
    scope(beatIndex) {
      if (!clips.length) return;
      clips.filter((c) => c.owner !== beatIndex).forEach((c) => fadeStop(c.howl, c.id));
      clips = clips.filter((c) => c.owner === beatIndex && c.howl.playing(c.id));
    },
    /** Fire a named SFX for beat `owner` (no-op when muted, locked or missing). */
    play(name, owner = -1) {
      if (!enabled || !unlocked) return;
      const entry = audio.sfx[name];
      if (!entry) return;
      if (!sfx.has(name)) sfx.set(name, makeHowl(sfxSrc(entry), false));
      const howl = sfx.get(name);
      if (!howl) return;
      if (typeof entry === 'string') {
        howl.play();
        return;
      }
      clips = [...clips.filter((c) => c.howl !== howl), { howl, id: playClip(howl, entry.maxMs, entry.volume), owner }];
    },
  };
}
