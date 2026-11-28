// Fetch + validate story.json and derive a frozen, normalized model.
// The raw story object is never mutated; everything returned is a new frozen object.

import { assetUrl } from './config.js';

const SECTIONS = ['heaven', 'earth'];
const EDGES = ['feather', 'hard'];
const TEXT_TYPES = ['bubble', 'caption'];
const TAILS = ['bl', 'br', 'tl', 'tr'];
const NO_CROP = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;
const isPct = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** Collects validation problems for one owner (scene id / "title" / ...). */
function checker(owner, errors) {
  const fail = (field, msg) => errors.push(`[story.json] ${owner}: "${field}" ${msg}`);
  return {
    fail,
    str(v, field, optional = false) {
      if (v === undefined && optional) return true;
      if (!isStr(v)) return fail(field, 'must be a non-empty string'), false;
      return true;
    },
    pct(v, field, optional = false) {
      if (v === undefined && optional) return true;
      if (!isPct(v)) return fail(field, `must be a number 0–100 (got ${JSON.stringify(v)})`), false;
      return true;
    },
    oneOf(v, list, field) {
      if (!list.includes(v)) return fail(field, `must be one of ${list.join('|')} (got ${JSON.stringify(v)})`), false;
      return true;
    },
  };
}

function checkSpot(spot, field, c) {
  if (!isObj(spot)) return c.fail(field, 'must be an object {x,y,w[,h]}'), false;
  return [
    c.pct(spot.x, `${field}.x`),
    c.pct(spot.y, `${field}.y`),
    c.pct(spot.w, `${field}.w`),
    c.pct(spot.h, `${field}.h`, true),
  ].every(Boolean);
}

function checkCat(cat, c) {
  if (cat === undefined) return true;
  if (!isObj(cat)) return c.fail('cat', 'must be an object'), false;
  const okImage = c.str(cat.image, 'cat.image', true);
  const okSpot = checkSpot(cat.spot, 'cat.spot', c);
  const okFrames = cat.frames === undefined
    || (Array.isArray(cat.frames) && cat.frames.every(isStr))
    || (c.fail('cat.frames', 'must be an array of paths'), false);
  return okImage && okSpot && okFrames;
}

function checkCrop(crop, c) {
  if (crop === undefined) return true;
  if (!isObj(crop)) return c.fail('crop', 'must be an object'), false;
  const ok = ['top', 'right', 'bottom', 'left'].map((k) => c.pct(crop[k] ?? 0, `crop.${k}`)).every(Boolean);
  if (!ok) return false;
  const h = (crop.left ?? 0) + (crop.right ?? 0);
  const v = (crop.top ?? 0) + (crop.bottom ?? 0);
  if (h >= 100 || v >= 100) return c.fail('crop', 'insets leave no visible area'), false;
  return true;
}

function checkText(text, c) {
  if (text === undefined) return true;
  if (!Array.isArray(text)) return c.fail('text', 'must be an array'), false;
  return text.map((slot, i) => {
    const f = `text[${i}]`;
    if (!isObj(slot)) return c.fail(f, 'must be an object'), false;
    return [
      c.oneOf(slot.type, TEXT_TYPES, `${f}.type`),
      c.pct(slot.x, `${f}.x`), c.pct(slot.y, `${f}.y`), c.pct(slot.w, `${f}.w`),
      slot.tail === undefined || c.oneOf(slot.tail, TAILS, `${f}.tail`),
      typeof slot.content === 'string' || (c.fail(`${f}.content`, 'must be a string'), false),
    ].every(Boolean);
  }).every(Boolean);
}

function checkAudioRef(audio, c) {
  if (audio === undefined) return true;
  if (!isObj(audio)) return c.fail('audio', 'must be an object'), false;
  const okBed = c.str(audio.bed, 'audio.bed', true);
  const okSfx = audio.sfx === undefined || (Array.isArray(audio.sfx) && audio.sfx.every(isStr))
    || (c.fail('audio.sfx', 'must be an array of sfx keys'), false);
  return okBed && okSfx;
}

function checkSlide(raw, owner, errors, isCover) {
  const c = checker(owner, errors);
  if (!isObj(raw)) return c.fail(owner, 'must be an object'), false;
  return [
    isCover || c.str(raw.id, 'id'),
    c.oneOf(raw.section, SECTIONS, 'section'),
    c.str(raw.image, 'image'),
    c.str(raw.bg, 'bg', true),
    checkCat(raw.cat, c),
    checkCrop(raw.crop, c),
    raw.edge === undefined || c.oneOf(raw.edge, EDGES, 'edge'),
    checkText(raw.text, c),
    checkAudioRef(raw.audio, c),
  ].every(Boolean);
}

function normalizeSlide(raw, index, isCover, number = index) {
  const cat = raw.cat ?? {};
  const spot = cat.spot ?? { x: 0, y: 0, w: 0 };
  return {
    index,
    isCover,
    id: isCover ? 'cover' : raw.id,
    label: isCover ? 'Cover' : `Scene ${number}`,
    section: raw.section,
    image: raw.image,
    bg: raw.bg ?? null,
    cat: {
      image: cat.image ?? null,
      spot: { x: spot.x, y: spot.y, w: spot.w, h: spot.h ?? null },
      frames: [...(cat.frames ?? [])],
    },
    crop: { ...NO_CROP, ...(raw.crop ?? {}) },
    edge: raw.edge ?? (isCover ? 'hard' : 'feather'),
    text: (raw.text ?? []).map((t) => ({ tail: 'bl', ...t })),
    audio: { bed: raw.audio?.bed ?? raw.section, sfx: [...(raw.audio?.sfx ?? [])] },
  };
}

function checkTop(story, errors) {
  const c = checker('story', errors);
  if (!isObj(story)) return c.fail('root', 'must be an object'), false;
  const t = checker('title', errors);
  const okTitle = isObj(story.title)
    ? [t.str(story.title.image, 'image'), checkSpot({ ...story.title.position, h: undefined }, 'position', t),
      story.title.fadeMs === undefined || (typeof story.title.fadeMs === 'number' && story.title.fadeMs >= 0)
        || (t.fail('fadeMs', 'must be a number ≥ 0'), false)].every(Boolean)
    : (c.fail('title', 'is required'), false);
  const okScenes = Array.isArray(story.scenes) || (c.fail('scenes', 'must be an array'), false);
  const okAudio = story.audio === undefined || isObj(story.audio) || (c.fail('audio', 'must be an object'), false);
  return okTitle && okScenes && okAudio;
}

function normalizeAudio(audio) {
  return { beds: { ...(audio?.beds ?? {}) }, sfx: { ...(audio?.sfx ?? {}) } };
}

/**
 * Validate a parsed story. Fatal problems throw; a bad scene is skipped (console.error).
 * @param {unknown} story
 * @returns {{ title: object, slides: object[], audio: object }}
 */
export function buildModel(story) {
  const fatal = [];
  if (!checkTop(story, fatal) || !checkSlide(story.cover, 'cover', fatal, true)) {
    throw new Error(fatal.join('\n'));
  }
  const slides = [normalizeSlide(story.cover, 0, true)];
  const seen = new Set();
  story.scenes.forEach((raw, i) => {
    const errors = [];
    const owner = isObj(raw) && isStr(raw.id) ? raw.id : `scenes[${i}]`;
    const ok = checkSlide(raw, owner, errors, false);
    if (ok && seen.has(raw.id)) errors.push(`[story.json] ${owner}: duplicate id`);
    if (errors.length) {
      errors.forEach((e) => console.error(e));
      console.error(`[story.json] ${owner}: skipped`);
      return;
    }
    seen.add(raw.id);
    slides.push(normalizeSlide(raw, slides.length, false, i + 1));
  });
  if (slides.length < 2) throw new Error('[story.json] no valid scenes');
  const title = { fadeMs: 1800, ...story.title, position: { ...story.title.position } };
  return deepFreeze({ title, slides, audio: normalizeAudio(story.audio) });
}

/** Fetch and validate story.json. Throws with a readable message on failure. */
export async function loadStory() {
  const url = assetUrl('story.json');
  let res;
  try {
    res = await fetch(url, { cache: 'no-cache' });
  } catch (err) {
    throw new Error(`[story.json] network error loading ${url}: ${err.message}`);
  }
  if (!res.ok) throw new Error(`[story.json] HTTP ${res.status} loading ${url}`);
  let json;
  try {
    json = await res.json();
  } catch (err) {
    throw new Error(`[story.json] invalid JSON: ${err.message}`);
  }
  return buildModel(json);
}
