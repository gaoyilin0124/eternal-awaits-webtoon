// Fetch + validate story.json and derive a frozen, normalized beat model.
// The raw story object is never mutated; everything returned is a new frozen object.
//
// Normalized step = { kind, overlay|null, text[], sfx[] , pose? }
//   scene      kinds: walk (sprite walk length), final (sprite final image), bubble, sfx
//   narration  kinds: label, line, image, side
//   end        no steps: the credits roll is driven by scroll position

import { assetUrl, WALK_STEPS } from './config.js';
import { checkBeat, checkTop, isObj, isStr } from './validate.js';

const NO_CROP = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

const step = (kind, extra = {}) => ({ kind, overlay: null, text: [], sfx: [], ...extra });

function normalizeSprite(s) {
  if (!s) return null;
  return {
    sheet: s.sheet,
    frames: s.frames,
    layout: s.layout ?? 'row',
    cells: s.cells ? s.cells.map((r) => ({ ...r })) : null,
    facing: [...(s.facing ?? [])],
    finalImage: s.finalImage ?? null,
    box: s.box ? { ...s.box } : null,
    path: (s.path ?? []).map((pt) => ({ ...pt })),
    drive: s.drive ?? 'scroll',
    fps: s.fps ?? 8,
  };
}

/** Sprite steps come first: the walk reserves pin length, then the optional final image. */
function spriteSteps(sprite) {
  if (!sprite) return [];
  const walk = Array.from({ length: WALK_STEPS }, () => step('walk'));
  return sprite.finalImage ? [...walk, step('final')] : walk;
}

function sceneSteps(raw, sprite) {
  const own = (raw.steps ?? []).map((s) => step(s.overlay || s.text ? 'bubble' : 'sfx', {
    overlay: s.overlay ?? null,
    effect: s.effect ?? 'pop',
    text: (s.text ?? []).map((t) => ({ tail: 'bl', ...t })),
    sfx: s.sfx ? [s.sfx] : [],
  }));
  return [...spriteSteps(sprite), ...own];
}

function narrationSteps(raw) {
  const steps = [
    ...(raw.label ? [step('label')] : []),
    ...(raw.lines ?? []).map((_, i) => step('line', { line: i })),
    ...(raw.image ? [step('image')] : []),
    ...(raw.side ? [step('side')] : []),
  ];
  if (raw.sfx && steps.length) steps[0] = { ...steps[0], sfx: [raw.sfx] };
  return steps;
}



function labelFor(raw, sceneNo) {
  if (raw.type === 'cover') return 'Cover';
  const fromId = /^scene(\d+)$/.exec(raw.id);
  if (raw.type === 'scene') return `Scene ${fromId ? fromId[1] : sceneNo}`;
  if (raw.type === 'end') return 'End';
  return raw.image ? 'Text panel' : 'Narration';
}

function normalizeBeat(raw, index, sceneNo, hasCredits) {
  const sprite = raw.type === 'scene' ? normalizeSprite(raw.sprite) : null;
  const isPng = isStr(raw.image) && /\.png$/i.test(raw.image);
  const steps = {
    cover: () => [], scene: () => sceneSteps(raw, sprite), narration: () => narrationSteps(raw), end: () => [],
  }[raw.type]();
  return {
    index,
    type: raw.type,
    id: raw.id,
    label: labelFor(raw, sceneNo),
    section: raw.section,
    backdrop: raw.backdrop ?? raw.section,
    enterSfx: raw.enterSfx ?? null,
    image: raw.image ?? null,
    transparent: isPng,
    edge: isPng ? 'hard' : (raw.edge ?? 'feather'),
    treatment: isPng ? 'none' : (raw.treatment ?? 'default'),
    crop: { ...NO_CROP, ...(raw.crop ?? {}) },
    labelImage: raw.label?.image ?? null,
    side: raw.side ? { image: raw.side.image, position: raw.side.position ?? 'right' } : null,
    lines: [...(raw.lines ?? [])],
    names: [...(raw.names ?? [])],
    creditsTitle: raw.creditsTitle ?? null,
    showCredits: raw.type === 'end' && raw.credits === true && hasCredits,
    sprite,
    steps,
  };
}

function normalizeAudio(audio) {
  return {
    beds: { ...(audio?.beds ?? {}) },
    sfx: Object.fromEntries(Object.entries(audio?.sfx ?? {}).map(([k, v]) => [k, isObj(v) ? { ...v } : v])),
    credits: [...(audio?.credits ?? [])].filter((line) => line !== ''),
  };
}

function checkOrder(raw, i, count, errors) {
  if (raw.type === 'cover' && i !== 0) errors.push(`[story.json] ${raw.id}: cover must be the first beat`);
  if (raw.type === 'end' && i !== count - 1) errors.push(`[story.json] ${raw.id}: end must be the last beat`);
}

/**
 * Validate a parsed story. Fatal problems throw; a bad beat is skipped (console.error).
 * @param {unknown} story
 * @returns {{ title: object, beats: object[], audio: object }}
 */
export function buildModel(story) {
  const fatal = [];
  if (!checkTop(story, fatal)) throw new Error(fatal.join('\n'));
  if (story.beats[0]?.type !== 'cover') throw new Error('[story.json] beats[0] must be the cover');
  const audio = normalizeAudio(story.audio);
  const beats = [];
  const seen = new Set();
  let sceneNo = 0;
  story.beats.forEach((raw, i) => {
    const errors = [];
    const owner = isObj(raw) && isStr(raw.id) ? raw.id : `beats[${i}]`;
    if (checkBeat(raw, owner, errors)) checkOrder(raw, i, story.beats.length, errors);
    if (seen.has(owner)) errors.push(`[story.json] ${owner}: duplicate id`);
    if (errors.length) {
      errors.forEach((e) => console.error(e));
      console.error(`[story.json] ${owner}: skipped`);
      return;
    }
    seen.add(owner);
    if (raw.type === 'scene') sceneNo += 1;
    beats.push(normalizeBeat(raw, beats.length, sceneNo, audio.credits.length > 0));
  });
  if (beats.length < 2) throw new Error('[story.json] no valid beats after the cover');
  const title = { fadeMs: 1800, ...story.title, position: { ...story.title.position } };
  return deepFreeze({ title, beats, audio });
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
