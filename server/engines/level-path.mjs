// T013 (P-33): level path rules (E04/E30.13). Pure functions, no database, no clock.
// A level is complete with 2 of its 3 skills MASTERED, or a passed level project.
// Placement moves the child -3..+3 levels from the first level of their experience band, never below 1 or above 24.

export const MAX_LEVEL = 24;
export const PLACEMENT_SPAN = 3;
export const PLACEMENT_ITEMS = 8;
export const MASTERY_FOR_LEVEL = 2;

export const NODE_STATES = Object.freeze(['locked', 'available', 'in_progress', 'complete']);

export const clampLevel = n => Math.min(MAX_LEVEL, Math.max(1, n));

/** First level of a domain in the learner's band (A: 1, B: 7, C: 13, D: 19 in the current matrix). */
export function entryLevelFor(levels, domain, band) {
  const found = (levels || []).filter(l => l.domain === domain && l.band === band).sort((a, b) => a.level - b.level)[0];
  return found ? found.level : null;
}

/**
 * Where a child starts in a world (step 04). wanted: the placed level, else the first level of their band. published: the published levels.
 * lastTouched: the level of the mission they worked on last in this world; a child who began lower keeps their place.
 * A wanted level that is not published yet gives two levels below the highest published one, so an older child is not sent to level 1.
 */
export function startLevel({wanted, published = [], lastTouched = null}) {
  const levels = [...published].sort((a, b) => a - b);
  if (!levels.length) return clampLevel(wanted || 1);
  const goal = clampLevel(wanted || 1);
  const start = levels.includes(goal) ? goal : goal > levels.at(-1) ? Math.max(levels[0], levels.at(-1) - 2) : levels.find(l => l >= goal);
  return Number.isInteger(lastTouched) ? Math.min(start, lastTouched) : start;
}

/** 2 of 3 skills MASTERED, or a passed project. `skillStates` is the level's skill state words. */
export function levelComplete(skillStates = [], projectPassed = false) {
  if (projectPassed === true) return true;
  return (skillStates || []).filter(s => s === 'MASTERED').length >= MASTERY_FOR_LEVEL;
}

/**
 * Build the 24 nodes of a domain for one child.
 * levels: the domain's rows from LEVELS. position: {current_level} or null. entryLevel: fallback without placement.
 * skillStates: {skillId: stateWord}. projectPassed: {levelId: bool} (no level-project link exists yet, so the route sends {}).
 */
export function levelPath({levels, position = null, entryLevel, skillStates = {}, projectPassed = {}}) {
  if (!Number.isInteger(entryLevel)) throw new Error('invalid_entry_level');
  const sorted = [...(levels || [])].sort((a, b) => a.level - b.level);
  const placed = position && Number.isInteger(position.current_level) ? clampLevel(position.current_level) : clampLevel(entryLevel);
  // Index based unlock: a retired level in the middle cannot block the levels after it.
  let unlockedIndex = sorted.findIndex(l => l.level >= placed);
  if (unlockedIndex < 0) unlockedIndex = sorted.length - 1;
  const nodes = [];
  for (const [i, l] of sorted.entries()) {
    const states = (l.skillIds || []).map(id => skillStates[id] || 'NOT_STARTED');
    const complete = levelComplete(states, projectPassed[l.id] === true);
    const unlocked = i <= unlockedIndex;
    const state = !unlocked ? 'locked' : complete ? 'complete' : states.some(s => s !== 'NOT_STARTED') ? 'in_progress' : 'available';
    if (complete && i === unlockedIndex && unlockedIndex < sorted.length - 1) unlockedIndex += 1;
    nodes.push({
      id: l.id, domain: l.domain, level: l.level, band: l.band, titleAr: l.titleAr, titleEn: l.titleEn,
      state, skills: (l.skillIds || []).map(id => ({id, state: skillStates[id] || 'NOT_STARTED'})),
    });
  }
  return {nodes, position: position ? {currentLevel: placed} : {currentLevel: placed, source: 'entry'}};
}

/** Adaptive placement check: start at the band entry; each correct answer +1, each wrong -1, clamped to entry ±3 and 1..24. */
export function startPlacement({domain, entryLevel, maxItems = PLACEMENT_ITEMS}) {
  if (!domain || typeof domain !== 'string') throw new Error('invalid_domain');
  const entry = clampLevel(entryLevel);
  return {domain, entryLevel: entry, level: entry, asked: 0, correct: 0, maxItems: Math.min(PLACEMENT_ITEMS, Math.max(1, maxItems)), done: false};
}

export function answerPlacement(state, correct) {
  if (!state || state.done) throw new Error('placement_done');
  if (typeof correct !== 'boolean') throw new Error('invalid_answer');
  const low = Math.max(1, state.entryLevel - PLACEMENT_SPAN);
  const high = Math.min(MAX_LEVEL, state.entryLevel + PLACEMENT_SPAN);
  const asked = state.asked + 1;
  return {
    ...state,
    asked,
    correct: state.correct + (correct ? 1 : 0),
    level: Math.min(high, Math.max(low, state.level + (correct ? 1 : -1))),
    done: asked >= state.maxItems,
  };
}

/** Run a whole answer list (true = correct) through the check and return the finished state. Used by the API and tests. */
export function runPlacement(state, answers) {
  if (!Array.isArray(answers) || answers.length > PLACEMENT_ITEMS || answers.some(a => typeof a !== 'boolean')) throw new Error('invalid_answers');
  let out = state;
  for (const a of answers) { if (out.done) break; out = answerPlacement(out, a); }
  return out;
}
