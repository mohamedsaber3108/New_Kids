// E30 pedagogy mode engine (T012, P-42). Pure functions, no database, no randomness, no clock.
// Table source: kit/02_RESEARCH/01_critical_review.md section 2.3.
// The caller (the mission runtime, P-34) asks for a mode and adapts step order. Nothing here starts a mission.

export const MODES = Object.freeze(['worked_example', 'productive_failure', 'guided_explore', 'practice', 'interleaved', 'project']);

/** One feature flag per mode so the owner can turn any method off. `practice` is the baseline and cannot be off. */
export const MODE_FLAGS = Object.freeze({
  worked_example: 'PEDAGOGY_WORKED_EXAMPLE',
  productive_failure: 'PEDAGOGY_PRODUCTIVE_FAILURE',
  guided_explore: 'PEDAGOGY_GUIDED_EXPLORE',
  interleaved: 'PEDAGOGY_INTERLEAVED',
  project: 'PEDAGOGY_PROJECT',
});

/** What a switched-off mode falls back to, in order. `practice` is always the last stop. */
const FALLBACK = Object.freeze({
  productive_failure: ['worked_example', 'practice'],
  worked_example: ['practice'],
  guided_explore: ['practice'],
  interleaved: ['practice'],
  project: ['interleaved', 'practice'],
  practice: [],
});

const BANDS = new Set(['A', 'B', 'C', 'D']);
const BEGINNER_BANDS = new Set(['A', 'B']);

/**
 * The mode the table asks for, ignoring flags.
 * Band C/D with a non-conceptual skill has no row in the table: guided exploration is used (Alfieri 2011).
 * PRACTISING, STRENGTHENING and NEARLY_MASTERED continue generated practice. NEEDS_REVIEW also uses practice,
 * because the spaced review card (T008) is what schedules its timing.
 */
export function wantedMode(state, band, skillMeta = {}) {
  if (!BANDS.has(band)) band = 'A'; // unknown band: the lower-load beginner path
  switch (state) {
    case 'NOT_STARTED':
      if (BEGINNER_BANDS.has(band)) return skillMeta.priorKnowledge === true ? 'practice' : 'worked_example';
      return skillMeta.conceptual === true ? 'productive_failure' : 'guided_explore';
    case 'MASTERED':
      return skillMeta.projectDue === true ? 'project' : 'interleaved';
    default:
      return 'practice';
  }
}

/** Fail closed: no flags argument, or a flag that is not explicitly true, means the mode is off. */
const modeOn = (flags, mode) => mode === 'practice' || (!!flags && flags[MODE_FLAGS[mode]] === true);

/**
 * chooseMode(learnerSkillState, band, skillMeta, flags) -> one of MODES.
 * flags: object of flag name -> boolean. Missing flags means every optional mode is off.
 * In production the caller passes the stored flags, which default to OFF, so `practice` is the result until the owner opens a mode.
 */
export function chooseMode(learnerSkillState, band, skillMeta = {}, flags = undefined) {
  const want = wantedMode(learnerSkillState, band, skillMeta);
  if (modeOn(flags, want)) return want;
  for (const next of FALLBACK[want]) if (modeOn(flags, next)) return next;
  return 'practice';
}

/**
 * Faded example: full example, then a completion task, then solo.
 * Input: number of finished steps, or {done, lastCorrect, hintsUsed} to move by performance.
 * A hinted or failed step holds the stage (a hinted step is not independent, section 2.2). Clear success moves on.
 */
export function fadedExampleStage(input = 0) {
  const {done, lastCorrect, hintsUsed} = typeof input === 'number' ? {done: input} : (input || {});
  if (!Number.isInteger(done) || done < 0) return 'full_example';
  const held = lastCorrect === false || (hintsUsed || 0) > 0;
  if (held) return done <= 1 ? 'full_example' : 'completion';
  if (done === 0) return 'full_example';
  if (done === 1) return 'completion';
  return 'independent';
}

export const RESCUE_AFTER = 2;

/**
 * Productive failure rescue: after two failed attempts, show the learner's attempt next to the canonical solution.
 * Pass the stored flags; without them the mode is off and nothing fires. `framing: 'compare'` tells the caller
 * to present it as two attempts to compare, never as "you failed".
 */
export function productiveFailureRescue({ failedAttempts = 0, attempt = null, canonical = null } = {}, flags = undefined) {
  if (!modeOn(flags, 'productive_failure')) return { rescue: false, reason: 'mode_off' };
  if (!(failedAttempts >= RESCUE_AFTER)) return { rescue: false };
  if (canonical == null) return { rescue: false, reason: 'no_canonical' };
  return { rescue: true, framing: 'compare', comparison: { attempt, canonical } };
}

export const INTERLEAVE_SIZE = 3;

/**
 * interleaveSet(learner, domain): three mastered skills of one domain, mixed (oldest practice first).
 * learner.skills: array of {skillId, domain, state, lastAt}. Only state MASTERED qualifies, never NEEDS_REVIEW or lower.
 * Returns [] when fewer than three qualify.
 */
export function interleaveSet(learner, domain, flags = undefined) {
  if (!modeOn(flags, 'interleaved')) return [];
  const seen = new Set();
  const mastered = (learner?.skills || [])
    .filter(s => s && typeof s.skillId === 'string' && s.domain === domain && s.state === 'MASTERED' && !seen.has(s.skillId) && seen.add(s.skillId))
    .sort((a, b) => String(a.lastAt || '').localeCompare(String(b.lastAt || '')) || a.skillId.localeCompare(b.skillId));
  return mastered.length < INTERLEAVE_SIZE ? [] : mastered.slice(0, INTERLEAVE_SIZE).map(s => s.skillId);
}

export const FREE_CHOICE_SIZE = 3;

/**
 * freeChoiceSet(learner, missions): three suitable missions for the home screen (a choice, never an autostart).
 * missions: array of {id, world, skillIds, locked, retired}. Suitable = open, current, and not every skill mastered.
 * One mission per world first so the three differ, then fill by id order.
 */
export function freeChoiceSet(learner, missions) {
  const state = new Map((learner?.skills || []).map(s => [s.skillId, s.state]));
  const open = (missions || [])
    .filter(m => m && typeof m.id === 'string' && !m.locked && !m.retired)
    .filter(m => (m.skillIds || []).length > 0 && (m.skillIds || []).some(id => state.get(id) !== 'MASTERED'))
    .sort((a, b) => a.id.localeCompare(b.id));
  const picked = [];
  const worlds = new Set();
  for (const m of open) if (picked.length < FREE_CHOICE_SIZE && !worlds.has(m.world)) { picked.push(m); worlds.add(m.world); }
  for (const m of open) if (picked.length < FREE_CHOICE_SIZE && !picked.includes(m)) picked.push(m);
  return picked.map(m => m.id);
}

/** Three companion viewpoints from authored content (mission.viewpoints). Never generated. Fewer than three authored means none. */
export function inquiryCircleViews(mission) {
  const v = Array.isArray(mission?.viewpoints) ? mission.viewpoints : [];
  return v.length >= 3 ? v.slice(0, 3).map(x => ({ companion: x.companion, text: x.text })) : [];
}

/**
 * Step order for a mode (the mission grammar steps are hook, predict, explore, try, hint, apply, explain, make, reflect).
 * Only productive_failure changes the order: the learner's attempts (try) come before the explanation (explore), Sinha & Kapur 2021.
 * Every other mode keeps the grammar order. Nothing is added or dropped; steps keep their numbers. Pure.
 * steps: [{n, step}]. Returns the step numbers in the order to play them.
 */
export function stepOrder(mode, steps) {
  const list = [...(steps || [])].sort((a, b) => a.n - b.n);
  if (mode !== 'productive_failure') return list.map(s => s.n);
  const rest = list.filter(s => s.step !== 'try');
  const at = rest.findIndex(s => s.step === 'explore');
  const tries = list.filter(s => s.step === 'try');
  if (at < 0 || !tries.length) return list.map(s => s.n);
  return [...rest.slice(0, at), ...tries, ...rest.slice(at)].map(s => s.n);
}
