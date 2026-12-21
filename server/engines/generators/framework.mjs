// T019 (P-37): the generator framework. One interface for every constructive generator:
//   meta     {id, version, skills, difficulty: {min, max}, activity}
//   generate({seed, targetDifficulty, band, skillId}) -> {public, key, distractors, difficulty}
//   check(key, answer)  -> {correct, misconception_id?}            (the server scores; the child never sees the key)
//   validate(item)      -> {solvable, unique_or_all_accepted, within_band_limits}   (used by the property tests and the recorded run)
// Seeds are a pure hash of (learnerId, skillId, dayIndex, counter); the same seed always gives the same item. Math.random is never used.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import seedrandom from 'seedrandom';
import {activityType, scoreActivityV2, assertNoKeys} from '../activities/registry.mjs';
import {CATALOG_TYPES} from './catalog-types.mjs';
import {ALL_SKILLS} from './generator-registry.mjs';

const readJson = name => JSON.parse(readFileSync(new URL('../../content/' + name, import.meta.url), 'utf8'));
export const MISCONCEPTIONS = Object.freeze(readJson('misconceptions.json').items);
export const MISCONCEPTION_BY_ID = new Map(MISCONCEPTIONS.map(m => [m.id, m]));
export const CONTEXTS = readJson('contexts.json');

const problem = (code, detail) => Object.assign(new Error(code + (detail ? ': ' + detail : '')), {code, detail});

/** Limits by band (catalog U05): the biggest number a child sees, and how many options. A is 3, B and C are 4, D is 5 at most. */
export const BAND_LIMITS = Object.freeze({
  A: {maxNumber: 100, minOptions: 3, maxOptions: 3},
  B: {maxNumber: 10_000_000, minOptions: 3, maxOptions: 4},
  C: {maxNumber: 10_000_000, minOptions: 3, maxOptions: 4},
  D: {maxNumber: 1_000_000_000, minOptions: 3, maxOptions: 5},
});
export const DIFFICULTY_RANGE = Object.freeze({min: 400, max: 2000});
export const RECENT_WINDOW = 200;
const MAX_TRIES = 60;

const SKILL_BAND = new Map(ALL_SKILLS.map(s => [s.id, s.band]));
export const bandOfSkill = skillId => SKILL_BAND.get(skillId) || null;

// ---------------------------------------------------------------- seeds and random numbers

/** The seed of one item: a hash of the four parts, so a learner never shares a seed with another and an attempt can be made again. */
export function seedOf({learnerId, skillId, dayIndex, counter}) {
  if (typeof learnerId !== 'string' || !learnerId || typeof skillId !== 'string' || !skillId) throw problem('invalid_seed');
  if (!Number.isInteger(dayIndex) || dayIndex < 0 || !Number.isInteger(counter) || counter < 0) throw problem('invalid_seed');
  return createHash('sha256').update([learnerId, skillId, dayIndex, counter].join('|')).digest('hex');
}

/** Seeded helpers over seedrandom. Every draw order is fixed by the generator code, so a seed gives one item. */
export function rngOf(seed) {
  if (typeof seed !== 'string' || !/^[0-9a-f]{16,}$/.test(seed)) throw problem('invalid_seed');
  const r = seedrandom(seed);
  const rng = {
    next: () => r(),
    int: (min, max) => min + Math.floor(r() * (max - min + 1)),
    pick: list => list[Math.floor(r() * list.length)],
    chance: p => r() < p,
    shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  };
  return rng;
}

export const clamp01 = x => Math.min(1, Math.max(0, x));
/** 0..1 position of a target difficulty inside a generator's range, with a little seeded noise so one target still gives variety. */
export function levelOf(meta, targetDifficulty, rng) {
  const span = meta.difficulty.max - meta.difficulty.min;
  const t = Number.isFinite(targetDifficulty) ? (targetDifficulty - meta.difficulty.min) / span : 0.5;
  return clamp01(clamp01(t) + (rng.next() - 0.5) * 0.2);
}
/**
 * Picks one of several forms, leaning to the form whose `center` is closest to the level, but every form keeps a chance.
 * (Every form stays possible, so the supply of different items at the lowest difficulty is never only the easiest form.)
 */
export function pickByLevel(rng, level, forms) {
  const weights = forms.map(f => 1 + 4 * Math.max(0, 1 - Math.abs(level - f.center) * 2));
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < forms.length; i++) { roll -= weights[i]; if (roll < 0) return forms[i]; }
  return forms[forms.length - 1];
}
export const difficultyAt = (meta, level) => Math.round(meta.difficulty.min + clamp01(level) * (meta.difficulty.max - meta.difficulty.min));

// ---------------------------------------------------------------- the interface check

const META_ID = /^gen\.[a-z]+\.[a-z0-9_]+$/;
/** Returns the generator, frozen, or throws invalid_generator_module with the problem named. */
export function defineGenerator(mod) {
  const bad = why => { throw problem('invalid_generator_module', (mod?.meta?.id || '?') + ' ' + why); };
  const m = mod?.meta;
  if (!m || typeof m !== 'object') bad('meta');
  if (typeof m.id !== 'string' || !META_ID.test(m.id)) bad('meta.id');
  if (!Number.isInteger(m.version) || m.version < 1) bad('meta.version');
  if (!Array.isArray(m.skills) || !m.skills.length || !m.skills.every(s => SKILL_BAND.has(s))) bad('meta.skills');
  const d = m.difficulty;
  if (!d || !Number.isInteger(d.min) || !Number.isInteger(d.max) || d.min < DIFFICULTY_RANGE.min || d.max > DIFFICULTY_RANGE.max || d.min >= d.max) bad('meta.difficulty');
  // `playable: false` is for a catalog type the runtime has no player for yet (maze_program waits for Blockly, T045): the generator exists, the practice route does not serve it.
  const playable = m.playable !== false;
  if (!CATALOG_TYPES.has(m.activity) || (playable && !activityType(m.activity))) bad('meta.activity');
  if (m.playable !== undefined && typeof m.playable !== 'boolean') bad('meta.playable');
  for (const fn of ['generate', 'check', 'validate']) if (typeof mod[fn] !== 'function') bad(fn + ' is missing');
  // A draw that cannot make enough different wrong options returns null; the wrapper draws again from a seed derived from the first one
  // (still a pure function of the seed), so a seed gives one item and null is rare.
  const raw = mod.generate;
  const generate = args => {
    for (let i = 0; i < 8; i++) {
      const seed = i === 0 ? args.seed : createHash('sha256').update(args.seed + ':' + i).digest('hex');
      const item = raw({...args, seed});
      if (item) return item;
    }
    return null;
  };
  for (const fn of ['parseAnswer', 'probe']) if (mod[fn] !== undefined && typeof mod[fn] !== 'function') bad(fn + ' is not a function');
  // Only a pick-one item has a letter for an answer. Any other type must say what an answer looks like and how the property run checks it.
  if (m.activity !== 'choose_one' && !(typeof mod.parseAnswer === 'function' && typeof mod.probe === 'function')) bad('parseAnswer and probe are needed for ' + m.activity);
  // parseAnswer(body) -> the response the scorer takes, or null for a body that is not an answer (the route says 400). The default is the letter of an option.
  // probe(item) -> a list of failure names (the property run's extra checks for a generator whose answer is not a letter).
  const parseAnswer = mod.parseAnswer || (body => (body && typeof body === 'object' && Object.keys(body).length === 1 && typeof body.optionId === 'string' && /^[a-e]$/.test(body.optionId) ? body.optionId : null));
  return Object.freeze({meta: Object.freeze({...m, playable, skills: [...m.skills], difficulty: {...d}}), generate, check: mod.check, validate: mod.validate, parseAnswer, probe: mod.probe || null});
}

// ---------------------------------------------------------------- items

/**
 * Builds one choose_one item from the right answer and a list of wrong candidates.
 * correct: {canon, text:{ar,en}}   candidate: {canon, text:{ar,en}, misconception}
 * Returns null when there are not enough different wrong options: the generator then draws again (the draw order is fixed, so this stays deterministic).
 * `params` is kept in the key, on the server; `public` holds nothing but the question.
 */
export function buildItem({rng, generatorId, band, stem, correct, candidates, difficulty, params, visual = null, options = null}) {
  const limits = BAND_LIMITS[band];
  if (!limits) throw problem('invalid_band');
  const count = Math.min(limits.maxOptions, Math.max(limits.minOptions, options ?? limits.maxOptions));
  const inLimit = o => (o.numbers || []).every(n => Number.isFinite(n) && Math.abs(n) <= limits.maxNumber);
  if (!inLimit(correct)) return null;
  const taken = new Set([correct.canon]), wrong = [];
  // The generator lists the specific misconception first and the generic slip last: when two wrong options show the same value, the first listed keeps it.
  const firstByValue = new Map();
  for (const c of candidates) if (!firstByValue.has(c.canon)) firstByValue.set(c.canon, c);
  for (const c of rng.shuffle([...firstByValue.values()])) {
    // A wrong option that is the right value, repeats another option, or shows a number the band may not show is not used.
    if (taken.has(c.canon) || !inLimit(c)) continue;
    const m = MISCONCEPTION_BY_ID.get(c.misconception);
    if (!m || m.generator !== generatorId) throw problem('unknown_misconception', generatorId + ' ' + c.misconception);
    taken.add(c.canon); wrong.push(c);
    if (wrong.length === count - 1) break;
  }
  if (wrong.length < count - 1) return null;
  params = {...params, numbers: [...(params.numbers || []), ...(correct.numbers || []), ...wrong.flatMap(w => w.numbers || [])]};
  const ordered = rng.shuffle([{...correct, right: true}, ...wrong]).map((o, i) => ({...o, id: 'abcde'[i]}));
  const right = ordered.find(o => o.right);
  const publicItem = {type: 'choose_one', multi: false, stem, options: ordered.map(o => ({id: o.id, text: o.text})), ...(visual ? {visual} : {})};
  return {
    public: publicItem,
    key: {correct_ids: [right.id], distractor_misconceptions: Object.fromEntries(ordered.filter(o => !o.right).map(o => [o.id, o.misconception])),
      params: {...params, band, canon: Object.fromEntries(ordered.map(o => [o.id, o.canon]))}},
    distractors: ordered.filter(o => !o.right).map(o => ({option_id: o.id, misconception_id: o.misconception})),
    difficulty,
  };
}

/** The scorer is the one the missions use (activity registry), so a practice answer and a mission answer are scored the same way. */
export function scoreChoice(key, answer) {
  const response = typeof answer === 'string' ? {optionId: answer} : answer;
  const r = scoreActivityV2('choose_one', key, response);
  return {correct: !!r.correct, ...(r.misconception_id ? {misconception_id: r.misconception_id} : {})};
}

/**
 * The checks every generator shares. `solve(params)` is the generator's own independent solver (mathjs or fraction.js) and returns the canonical
 * value of the right answer; it must not reuse the code that built the item.
 */
export function validateItem(item, {generatorId, solve, visualNumbers = defaultVisualNumbers}) {
  const out = {solvable: false, unique_or_all_accepted: false, within_band_limits: false};
  try {
    const {params} = item.key, canon = params.canon, options = item.public.options;
    const right = item.key.correct_ids[0];
    out.solvable = item.key.correct_ids.length === 1 && options.some(o => o.id === right) && String(solve(params)) === canon[right];
    // exactly one option holds the solved value, and no two options hold the same value
    const solved = String(solve(params));
    out.unique_or_all_accepted = options.filter(o => canon[o.id] === solved).length === 1 && new Set(options.map(o => canon[o.id])).size === options.length;
    const limits = BAND_LIMITS[params.band];
    const wrongIds = options.map(o => o.id).filter(id => id !== right);
    out.within_band_limits = !!limits && options.length >= limits.minOptions && options.length <= limits.maxOptions && (params.numbers || []).every(n => Number.isFinite(n) && Math.abs(n) <= limits.maxNumber)
      && wrongIds.every(id => MISCONCEPTION_BY_ID.get(item.key.distractor_misconceptions[id])?.generator === generatorId)
      && item.distractors.length === wrongIds.length
      && activityType('choose_one').validatePayload(item.public);
    // What the child reads must agree with what the key was made from: every number in the English stem, and every number in the picture,
    // is one of the numbers the item was built from (the sign is ignored: "-4" is written as a minus and a 4).
    const built = new Set((params.numbers || []).map(n => Math.abs(Number(n))));
    const shown = [...numbersIn(item.public.stem?.en), ...numbersIn(item.public.stem?.ar), ...visualNumbers(item.public.visual)];
    if (!shown.every(n => built.has(Math.abs(n)))) out.within_band_limits = false;
    try { assertNoKeys(item.public); } catch { out.within_band_limits = false; }
    if (/misconception|\banswer\b|correct|canon|seed|params/i.test(JSON.stringify(item.public))) out.within_band_limits = false;
  } catch { /* any exception means the item is not valid */ }
  return out;
}

/** What the child sees INCLUDING the letters (id and text in letter order). The route stores it and checks it when the answer comes, so a letter always means the same option. */
export function layoutHash(item) {
  if (!item.public.options) return createHash('sha256').update('layout:' + JSON.stringify(item.public)).digest('hex').slice(0, 32);
  return createHash('sha256').update(JSON.stringify([item.public.stem, item.public.options.map(o => [o.id, o.text])])).digest('hex').slice(0, 32);
}

// ---------------------------------------------------------------- no duplicates for the child

/** The numbers written in a text ("1,234" and "0.64" are one number each; "3/4" is two). */
export const numbersIn = text => (String(text ?? '').replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(Number);
/** The numbers a picture shows: every number inside it. A generator whose picture shows a sum of parts passes its own reader to validateItem. */
export function defaultVisualNumbers(visual, out = []) {
  if (typeof visual === 'number') out.push(visual);
  else if (visual && typeof visual === 'object') for (const v of Object.values(visual)) defaultVisualNumbers(v, out);
  return out;
}

/** A fingerprint of what the child sees (the question and the option texts, not their letters). */
export function publicHash(item) {
  if (!item.public.options) return createHash('sha256').update(JSON.stringify(item.public)).digest('hex').slice(0, 32);
  return createHash('sha256').update(JSON.stringify([item.public.stem, item.public.options.map(o => o.text).sort((a, b) => (a.en < b.en ? -1 : a.en > b.en ? 1 : 0))])).digest('hex').slice(0, 32);
}

/**
 * The next item for a learner: counters are tried in order from `counter` until the item is not in `recent`
 * (the fingerprints of the child's last 200 items of this generator). Deterministic for the same inputs.
 */
export function nextDistinct(generator, {learnerId, skillId, dayIndex, counter, targetDifficulty, recent = new Set()}) {
  const band = bandOfSkill(skillId);
  if (!band || !generator.meta.skills.includes(skillId)) throw problem('unknown_skill');
  for (let i = 0; i < MAX_TRIES; i++) {
    const seed = seedOf({learnerId, skillId, dayIndex, counter: counter + i});
    const item = generator.generate({seed, targetDifficulty, band, skillId});
    if (!item) continue;
    const hash = publicHash(item);
    if (!recent.has(hash)) return {item, seed, counter: counter + i, hash};
  }
  throw problem('no_distinct_item');
}

// ---------------------------------------------------------------- Arabic count forms (approved contexts only)

/** "1 كتاب", "كتابان", "5 كتب", "12 كتابًا": the four forms are part of each approved object. */
export function arCount(n, forms) {
  if (n === 2) return forms.two;
  return n === 1 ? '1 ' + forms.one : n <= 10 ? n + ' ' + forms.few : n + ' ' + forms.many;
}
/** The forms for a count that follows a verb or a preposition: the dual is كتابين, not كتابان. */
export const obliqueForms = forms => ({...forms, two: forms.two_obl});
export const enCount = (n, forms) => n + ' ' + (n === 1 ? forms.one : forms.many);
