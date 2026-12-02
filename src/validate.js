// story.json validation (beat model). Pure: collects messages, never mutates input.

const TYPES = ['cover', 'narration', 'scene', 'end'];
const SECTIONS = ['heaven', 'earth', 'flashback'];
const EDGES = ['feather', 'hard'];
const TEXT_TYPES = ['bubble', 'caption'];
const TAILS = ['bl', 'br', 'tl', 'tr'];
const LAYOUTS = ['row', 'column', 'auto'];
const DRIVES = ['scroll', 'loop'];
const SIDES = ['right', 'left'];
const TREATMENTS = ['default', 'none'];
const EFFECTS = ['pop', 'shine'];
const REMOVED_KEYS = ['bg', 'cat', 'spot', 'frames', 'text', 'audio'];
const REMOVED_TOP = ['scenes', 'cover'];

export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isStr = (v) => typeof v === 'string' && v.length > 0;
const isPct = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Collects validation problems for one owner (beat id / "title" / ...). */
export function checker(owner, errors) {
  const fail = (field, msg) => {
    errors.push(`[story.json] ${owner}: "${field}" ${msg}`);
    return false;
  };
  return {
    fail,
    str: (v, field, optional = false) => (v === undefined && optional) || isStr(v) || fail(field, 'must be a non-empty string'),
    pct: (v, field, optional = false) => (v === undefined && optional) || isPct(v)
      || fail(field, `must be a number 0–100 (got ${JSON.stringify(v)})`),
    oneOf: (v, list, field, optional = false) => (v === undefined && optional) || list.includes(v)
      || fail(field, `must be one of ${list.join('|')} (got ${JSON.stringify(v)})`),
    strList: (v, field) => (Array.isArray(v) && v.every((s) => typeof s === 'string'))
      || fail(field, 'must be an array of strings'),
  };
}

export function checkBox(box, field, c, needH = false) {
  if (!isObj(box)) return c.fail(field, 'must be an object {x,y,w}');
  return [c.pct(box.x, `${field}.x`), c.pct(box.y, `${field}.y`), c.pct(box.w, `${field}.w`),
    c.pct(box.h, `${field}.h`, !needH)].every(Boolean);
}

function checkCrop(crop, c) {
  if (crop === undefined) return true;
  if (!isObj(crop)) return c.fail('crop', 'must be an object');
  const ok = ['top', 'right', 'bottom', 'left'].map((k) => c.pct(crop[k] ?? 0, `crop.${k}`)).every(Boolean);
  if (!ok) return false;
  const h = (crop.left ?? 0) + (crop.right ?? 0);
  const v = (crop.top ?? 0) + (crop.bottom ?? 0);
  return (h < 100 && v < 100) || c.fail('crop', 'insets leave no visible area');
}

function checkText(text, f, c) {
  if (!Array.isArray(text)) return c.fail(f, 'must be an array');
  return text.map((slot, i) => {
    const g = `${f}[${i}]`;
    if (!isObj(slot)) return c.fail(g, 'must be an object');
    return [
      c.oneOf(slot.type, TEXT_TYPES, `${g}.type`),
      c.pct(slot.x, `${g}.x`), c.pct(slot.y, `${g}.y`), c.pct(slot.w, `${g}.w`),
      c.oneOf(slot.tail, TAILS, `${g}.tail`, true),
      typeof slot.content === 'string' || c.fail(`${g}.content`, 'must be a string'),
    ].every(Boolean);
  }).every(Boolean);
}

function checkStep(step, i, c) {
  const f = `steps[${i}]`;
  if (!isObj(step)) return c.fail(f, 'must be an object');
  if (step.overlay === undefined && step.text === undefined && step.sfx === undefined) {
    return c.fail(f, 'needs one of overlay | text | sfx');
  }
  if (step.overlay !== undefined && step.text !== undefined) return c.fail(f, 'holds overlay and text; split into two steps');
  return [
    c.str(step.overlay, `${f}.overlay`, true),
    c.oneOf(step.effect, EFFECTS, `${f}.effect`, true),
    step.effect === undefined || step.overlay !== undefined || c.fail(`${f}.effect`, 'needs an overlay'),
    step.text === undefined || checkText(step.text, `${f}.text`, c),
    c.str(step.sfx, `${f}.sfx`, true),
  ].every(Boolean);
}

function checkCells(cells, c) {
  if (cells === undefined) return true;
  if (!Array.isArray(cells)) return c.fail('sprite.cells', 'must be an array of {x,y,w,h} (px)');
  return cells.every((r, i) => (isObj(r) && ['x', 'y', 'w', 'h'].every((k) => isNum(r[k])))
    || c.fail(`sprite.cells[${i}]`, 'must be {x,y,w,h} with numbers ≥ 0 (px)'));
}

function checkSprite(s, c) {
  if (s === undefined) return true;
  if (!isObj(s)) return c.fail('sprite', 'must be an object');
  const cutout = s.layout === 'auto';
  return [
    c.str(s.sheet, 'sprite.sheet'),
    (Number.isInteger(s.frames) && s.frames >= 1) || c.fail('sprite.frames', 'must be an integer ≥ 1'),
    c.oneOf(s.layout, LAYOUTS, 'sprite.layout', true),
    checkCells(s.cells, c),
    c.str(s.finalImage, 'sprite.finalImage', true),
    c.oneOf(s.drive, DRIVES, 'sprite.drive', true),
    s.fps === undefined || (isNum(s.fps) && s.fps > 0) || c.fail('sprite.fps', 'must be a number > 0'),
    cutout || checkBox(s.box, 'sprite.box', c),
    !cutout || (Array.isArray(s.facing) && s.facing.length === s.frames && s.facing.every((f) => SIDES.includes(f)))
      || c.fail('sprite.facing', 'layout "auto" needs one "left"|"right" per frame (which way each pose faces)'),
    !('inPlace' in s) || c.fail('sprite.inPlace', 'was replaced by the cutout walk (layout "auto" + path + facing); delete it'),
    (Array.isArray(s.path) && s.path.length >= 1
      && s.path.every((pt, i) => isObj(pt) && c.pct(pt.x, `sprite.path[${i}].x`) && c.pct(pt.y, `sprite.path[${i}].y`)))
      || c.fail('sprite.path', 'must be an array of {x,y} points'),
  ].every(Boolean);
}

function checkScene(raw, c) {
  return [
    c.str(raw.image, 'image'),
    c.oneOf(raw.edge, EDGES, 'edge', true),
    c.oneOf(raw.treatment, TREATMENTS, 'treatment', true),
    checkCrop(raw.crop, c),
    raw.steps === undefined || (Array.isArray(raw.steps) ? raw.steps.map((s, i) => checkStep(s, i, c)).every(Boolean)
      : c.fail('steps', 'must be an array')),
    checkSprite(raw.sprite, c),
  ].every(Boolean);
}

function checkNarration(raw, c) {
  const hasLines = raw.lines !== undefined;
  return [
    hasLines || raw.image !== undefined || c.fail('lines', 'narration needs lines, image, or both'),
    !hasLines || c.strList(raw.lines, 'lines'),
    c.str(raw.image, 'image', true),
    raw.label === undefined || (isObj(raw.label) && c.str(raw.label.image, 'label.image')),
    raw.side === undefined || (isObj(raw.side) && c.str(raw.side.image, 'side.image')
      && c.oneOf(raw.side.position, SIDES, 'side.position', true)),
    raw.side === undefined || raw.image !== undefined || c.fail('side', 'needs a text image'),
    c.str(raw.sfx, 'sfx', true),
  ].every(Boolean);
}

function checkEnd(raw, c) {
  return [
    raw.lines === undefined || c.strList(raw.lines, 'lines'),
    raw.names === undefined || c.strList(raw.names, 'names'),
    c.str(raw.creditsTitle, 'creditsTitle', true),
    raw.credits === undefined || typeof raw.credits === 'boolean' || c.fail('credits', 'must be true|false'),
  ].every(Boolean);
}

const BY_TYPE = { cover: (raw, c) => c.str(raw.image, 'image'), scene: checkScene, narration: checkNarration, end: checkEnd };

/** Validate one beat; returns true when usable. */
export function checkBeat(raw, owner, errors) {
  const c = checker(owner, errors);
  if (!isObj(raw)) return c.fail(owner, 'must be an object');
  const removed = REMOVED_KEYS.filter((k) => k in raw);
  removed.forEach((k) => c.fail(k, 'was removed in the scope change (no cat jump / beat model); delete it'));
  if (removed.length) return false;
  if (!c.str(raw.id, 'id') || !c.oneOf(raw.type, TYPES, 'type') || !c.oneOf(raw.section, SECTIONS, 'section')) return false;
  if (!c.oneOf(raw.backdrop, SECTIONS, 'backdrop', true) || !c.str(raw.enterSfx, 'enterSfx', true)) return false;
  return BY_TYPE[raw.type](raw, c);
}

/** audio.sfx: name → path, or {src, maxMs} to play only the start of a long file. */
function checkSfx(sfx, c) {
  if (!isObj(sfx)) return c.fail('audio.sfx', 'must be an object');
  return Object.entries(sfx).every(([name, v]) => isStr(v)
    || (isObj(v) && isStr(v.src) && isNum(v.maxMs) && v.maxMs > 0)
    || c.fail(`audio.sfx.${name}`, 'must be a path or {src, maxMs}'));
}

/** Validate top-level shape; returns true when the story can be built. */
export function checkTop(story, errors) {
  const c = checker('story', errors);
  if (!isObj(story)) return c.fail('root', 'must be an object');
  REMOVED_TOP.forEach((k) => (k in story) && c.fail(k, 'top-level key was removed in the beat model; use "beats"'));
  const t = checker('title', errors);
  const okTitle = isObj(story.title)
    ? [t.str(story.title.image, 'image'), checkBox(story.title.position, 'position', t),
      story.title.fadeMs === undefined || isNum(story.title.fadeMs) || t.fail('fadeMs', 'must be a number ≥ 0')].every(Boolean)
    : c.fail('title', 'is required');
  const okBeats = Array.isArray(story.beats) || c.fail('beats', 'must be an array');
  const a = story.audio;
  const okAudio = a === undefined || (isObj(a)
    && (a.credits === undefined || c.strList(a.credits, 'audio.credits'))
    && (a.sfx === undefined || checkSfx(a.sfx, c))) || c.fail('audio', 'must be an object');
  return okTitle && okBeats && okAudio && !REMOVED_TOP.some((k) => k in story);
}
