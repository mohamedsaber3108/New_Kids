// T010 (P-07): the activity type registry (blueprint 6.2) and anti-gaming rules (blueprint 10.6).
// Every existing kind of scoreActivity() is registered here WITHOUT a change in behaviour: score() calls the same
// scorer, so the results are identical (parity tests). The registry adds what the anti-gaming rules need per kind:
// the evidence kind, the bands, a minimum plausible answer time, and for single-choice kinds the item and option count.
import {scoreActivity, activityItemKey, hasItem, SAME_DAY_XP} from '../../src/engine.js';
import {evidenceKind} from './mastery-skill.mjs';

export {SAME_DAY_XP};

const registry = new Map();
const ALL_BANDS = Object.freeze(['A', 'B', 'C', 'D']);

/** Registers a kind. validate(payload) -> boolean; score(payload) -> {score, total, world}. */
export function register(kind, {validate, score, evidenceKind: kindOfEvidence, bands = ALL_BANDS, readMs = 1500, choice = null}) {
  if (registry.has(kind)) throw new Error('kind_already_registered:' + kind);
  if (typeof validate !== 'function' || typeof score !== 'function') throw new Error('kind_needs_validate_and_score:' + kind);
  registry.set(kind, Object.freeze({kind, validate, score, evidenceKind: kindOfEvidence, bands: Object.freeze([...bands]), readMs, choice}));
}

export const kinds = () => [...registry.keys()];
export const describe = kind => registry.get(kind) || null;

/** Scores through the registry. Throws 'invalid_activity' for an unknown kind, like scoreActivity(). */
export function scoreRegistered(kind, payload) {
  const entry = registry.get(kind);
  if (!entry) throw new Error('invalid_activity');
  return entry.score(payload);
}

// The existing kinds. readMs is the shortest believable time to read and answer one item of the kind for an adult
// reader (band D); younger bands get more (BAND_READ_FACTOR). choice: for single-choice kinds, the chosen index and
// the number of options, so "tried every option" can be seen.
const EXISTING = [
  ['AGE_CHALLENGE', {readMs: 1500, choice: {of: p => p?.choice, options: 3}}],
  ['AI_TOPIC', {readMs: 1500, choice: {of: p => p?.choice, options: 2}}],
  ['THINKING_CASE', {readMs: 1500, choice: {of: p => p?.choice, options: 2}}],
  ['AI_TRUTH', {readMs: 4500}],
  ['ENGLISH_SKILL', {readMs: 4500}],
  ['CODE_CHALLENGE', {readMs: 3000}],
  ['CODE_LAB', {readMs: 3000}],
  ['STORY', {readMs: 4500}],
  ['STORY_PATH', {readMs: 4500}],
  ['SIMULATION', {readMs: 4500}],
  ['SIMULATION_CASE', {readMs: 4500}],
];
for (const [kind, extra] of EXISTING) {
  register(kind, {
    validate: p => { try { scoreActivity(kind, p); return true; } catch { return false; } },
    score: p => scoreActivity(kind, p),
    evidenceKind: evidenceKind({objectType: 'activity', source: 'activity_' + kind.toLowerCase()}),
    ...extra,
  });
}

/** Younger children read more slowly: the minimum time is multiplied per band. */
export const BAND_READ_FACTOR = Object.freeze({A: 2, B: 1.5, C: 1.2, D: 1});
/** Coins a child can earn in one day, per band (1 coin = 25 XP; a full activity is 15 XP, so these are about
 * 10 to 20 full activities a day). */
export const DAILY_COIN_CAP = Object.freeze({A: 6, B: 8, C: 10, D: 12});
/** "Tried every option": only for items with at least this many options, all picked within this window. With two
 * options a wrong answer and a retry after feedback would look the same, so two-option items are never flagged. */
export const EVERY_OPTION = Object.freeze({minOptions: 3, windowMs: 2 * 60 * 1000});
/** The only anti-gaming flags a learning event may carry (no text). */
export const FLAGS = Object.freeze(['too_fast', 'tried_every_option', 'repeat_same_day']);

export function minAnswerMs(kind, band = 'D') {
  const entry = registry.get(kind);
  return entry ? Math.round(entry.readMs * (BAND_READ_FACTOR[band] ?? 1)) : 0;
}

/**
 * The anti-gaming flags for one new activity. `today` are this child's earlier activities of the same UTC day,
 * as {kind, detail, at} rows. Pure. A child never sees these codes.
 */
export function gamingFlags({kind, payload, durationMs = null, band = 'D', today = [], now = new Date()}) {
  const flags = [];
  const item = hasItem(kind, payload) ? activityItemKey(kind, payload) : null;
  const same = item ? today.filter(a => a.kind === kind && a.detail && activityItemKey(a.kind, a.detail) === item) : [];
  if (same.length) flags.push('repeat_same_day');
  if (Number.isFinite(durationMs) && durationMs > 0 && durationMs < minAnswerMs(kind, band)) flags.push('too_fast');
  const choice = registry.get(kind)?.choice;
  if (choice && choice.options >= EVERY_OPTION.minOptions && same.length + 1 >= choice.options) {
    const recent = same.filter(a => a.at && now - new Date(a.at) <= EVERY_OPTION.windowMs);
    const tried = new Set([...recent.map(a => choice.of(a.detail)), choice.of(payload)].filter(Number.isInteger));
    if (tried.size >= choice.options) flags.push('tried_every_option');
  }
  return flags;
}
