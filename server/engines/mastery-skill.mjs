// T006 (P-04): skill-level mastery (blueprint 10.3). Two layers:
//   1. a probability per skill, updated by Bayesian Knowledge Tracing (Corbett and Anderson 1995), and
//   2. deterministic state rules on top of it. Only the rules decide what a child sees.
// Pure functions: no clock, no randomness, no database. The same events in the same order give the same result.
// Children never receive p values. Guardians may receive a rounded confidence band.

/** Default parameters per skill (P-04). pGuess depends on the item: 0.2 for a 3-option choice, 0.1 for an open item. */
export const DEFAULT_PARAMS = Object.freeze({pInit: 0.2, pLearn: 0.15, pSlip: 0.1, pGuessChoice: 0.2, pGuessOpen: 0.1});

/** Weight of one piece of evidence: 1 with no hint, 0.5 after a hint, 0.25 after a worked example. */
export function evidenceWeight({hintsUsed = 0, workedExample = false} = {}) {
  if (workedExample) return 0.25;
  return hintsUsed > 0 ? 0.5 : 1;
}

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * One BKT step. pKnown is the current probability that the skill is known; correct is the observation.
 * The evidence weight moves the estimate only part of the way to the full Bayesian posterior (a hinted answer
 * counts half, a worked example a quarter). The learning transition is not weighted: a hint is instruction and
 * does not make learning slower. Callers weight wrong answers 1 (see applyEvent), so a miss after help still counts.
 */
export function update(pKnown, correct, params = {}, weight = 1) {
  const {pLearn, pSlip, pGuess} = {...DEFAULT_PARAMS, pGuess: DEFAULT_PARAMS.pGuessChoice, ...params};
  const p = clamp01(Number.isFinite(pKnown) ? pKnown : DEFAULT_PARAMS.pInit);
  const w = clamp01(Number.isFinite(weight) ? weight : 1);
  const posterior = correct
    ? (p * (1 - pSlip)) / (p * (1 - pSlip) + (1 - p) * pGuess)
    : (p * pSlip) / (p * pSlip + (1 - p) * (1 - pGuess));
  const observed = p + w * (posterior - p);
  return clamp01(observed + (1 - observed) * pLearn);
}

/** State words the child may see (blueprint 10.3 table). */
export const STATES = Object.freeze(['NOT_STARTED', 'LEARNING', 'PRACTISING', 'STRENGTHENING', 'NEARLY_MASTERED', 'MASTERED', 'NEEDS_REVIEW']);

/**
 * The deterministic rules, in the order of the table:
 *   LEARNING        fewer than two pieces of evidence
 *   PRACTISING      p < 0.6
 *   STRENGTHENING   p >= 0.6
 *   NEARLY_MASTERED p >= 0.85 and at least one independent success (no hint)
 *   MASTERED        p >= 0.95 and independent successes on two different UTC days and at least two evidence kinds
 *   NEEDS_REVIEW    mastered before and a review is due (the review scheduler of T008 sets reviewDue)
 */
export function stateOf({pKnown, evidenceCount, evidenceWeight, independentDays = [], successKinds = [], everMastered = false, reviewDue = false}) {
  if (!evidenceCount) return 'NOT_STARTED';
  if (everMastered && reviewDue) return 'NEEDS_REVIEW';
  // "fewer than two pieces of evidence", counted with the evidence weights (a hinted answer is half a piece)
  if ((evidenceWeight ?? evidenceCount) < 2) return 'LEARNING';
  const days = new Set(independentDays).size;
  // the two kinds must be independent successes of specific kinds (for example a choice and a made thing)
  const kindCount = new Set(successKinds.filter(k => !GENERIC_KINDS.has(k))).size;
  if (pKnown >= 0.95 && days >= 2 && kindCount >= 2) return 'MASTERED';
  if (pKnown >= 0.85 && days >= 1) return 'NEARLY_MASTERED';
  if (pKnown >= 0.6) return 'STRENGTHENING';
  return 'PRACTISING';
}

/** Kinds too general to count as a second kind of evidence on their own. */
export const GENERIC_KINDS = new Set(['activity', 'other']);

/** The kind of evidence an event is (for the "two kinds" rule): a choice, a made thing, a code run, a reflection. */
export function evidenceKind(evt) {
  if (evt.objectType === 'mission') return 'choice';
  if (evt.objectType === 'project' || evt.objectType === 'project_update') return 'make';
  if (evt.objectType === 'project_note') return 'reflect';
  if (evt.objectType === 'activity') {
    // the server writes the source as 'activity_' + the activity kind in lower case (server/app.mjs)
    const src = String(evt.source || '').replace(/^activity_/, '');
    if (/^(code|coding)(_|$)/.test(src)) return 'code';
    if (/^(story|narrative)(_|$)/.test(src)) return 'story';
    if (/^(sim|simulation)(_|$)/.test(src)) return 'simulation';
    if (/^(english|speak|voice)(_|$)/.test(src)) return 'language';
    if (/^(ai_truth|ai_topic|thinking_case)$/.test(src)) return 'reasoning';
    return 'activity';
  }
  return 'other';
}

/** True when an event is scored evidence for mastery: an answer or a completed scored item with skills. */
export function isEvidence(evt) {
  if (!((evt.verb === 'answered' || evt.verb === 'completed') && (evt.success === 0 || evt.success === 1))) return false;
  if (!Array.isArray(evt.skillIds) || !evt.skillIds.length || evt.objectType === 'placement') return false;
  // T007: a simulation with an evidence model is assessed through its observables only (server/engines/evidence.mjs).
  // Keyed on the source because every SIMULATION_CASE item must have a model: loadModels() stops the boot otherwise.
  if (evt.source === 'activity_simulation_case') return false;
  // A mission played in a session already sent one answered event per question: its completed event would count twice.
  if (evt.verb === 'completed' && evt.objectType === 'mission' && evt.sessionId) return false;
  return true;
}

/** Hints on one item from which the help counts as a worked example (hint_3 of feedback_states.json is a worked step). */
export const WORKED_EXAMPLE_HINTS = 3;

/** A fresh record for a skill the child has not worked on yet. */
export const emptyRecord = () => ({pKnown: DEFAULT_PARAMS.pInit, evidenceCount: 0, evidenceWeight: 0, independentDays: [], kinds: [], successKinds: [], everMastered: false, lastAt: null});

/**
 * Apply one event to one skill record. Returns a new record (the input is not changed) with its state.
 * A worked example is assumed after three or more hints: the hint ladder's third step is a worked step
 * (feedback_states.json hint_3), and events store only the hint count.
 */
export function applyEvent(record, evt) {
  const r = {...emptyRecord(), ...record, independentDays: [...(record?.independentDays || [])], kinds: [...(record?.kinds || [])], successKinds: [...(record?.successKinds || [])]};
  const hints = evt.hintsUsed || 0;
  // help lowers the weight of a success; a miss counts in full, help or not
  const weight = evt.success === 1 ? evidenceWeight({hintsUsed: hints, workedExample: hints >= WORKED_EXAMPLE_HINTS}) : 1;
  const pGuess = evt.objectType === 'mission' ? DEFAULT_PARAMS.pGuessChoice : DEFAULT_PARAMS.pGuessOpen;
  r.pKnown = update(r.pKnown, evt.success === 1, {pGuess}, weight);
  r.evidenceCount += 1;
  r.evidenceWeight = Math.round((r.evidenceWeight + weight) * 100) / 100;
  const kind = evidenceKind(evt);
  if (!r.kinds.includes(kind)) r.kinds.push(kind);
  if (evt.success === 1 && evt.independent === 1 && hints === 0) {
    const day = String(evt.at).slice(0, 10);
    if (!r.independentDays.includes(day)) r.independentDays.push(day);
    if (!r.successKinds.includes(kind)) r.successKinds.push(kind);
  }
  r.lastAt = evt.at;
  r.state = stateOf(r);
  if (r.state === 'MASTERED') r.everMastered = true;
  return r;
}

/**
 * T007: apply one stealth-assessment observable (server/engines/evidence.mjs). It moves p with its low weight (0.25 or
 * 0.5) and adds to the evidence weight, but it is never an independent success and never a second evidence kind, so it
 * cannot make a skill MASTERED on its own. Returns a new record.
 */
export function applyObservation(record, {positive, weight, at, pGuess = DEFAULT_PARAMS.pGuessChoice}) {
  const r = {...emptyRecord(), ...record, independentDays: [...(record?.independentDays || [])], kinds: [...(record?.kinds || [])], successKinds: [...(record?.successKinds || [])]};
  r.pKnown = update(r.pKnown, positive, {pGuess}, weight);
  r.evidenceCount += 1;
  r.evidenceWeight = Math.round((r.evidenceWeight + weight) * 100) / 100;
  if (!r.kinds.includes('observable')) r.kinds.push('observable');
  r.lastAt = at;
  r.state = stateOf(r);
  if (r.state === 'MASTERED') r.everMastered = true;
  return r;
}

/** Guardians see a band, never the number: low below 0.6, medium below 0.85, high from 0.85. Null with no evidence. */
export function confidenceBand(record) {
  if (!record || !record.evidenceCount) return null;
  const state = record.state || stateOf(record);
  // "high" only once the child has also succeeded alone; otherwise a guardian could read "high" next to "getting stronger"
  if (record.pKnown >= 0.85 && ['NEARLY_MASTERED', 'MASTERED', 'NEEDS_REVIEW'].includes(state)) return 'high';
  return record.pKnown >= 0.6 ? 'medium' : 'low';
}

/** The binding contract shape (kit/14_CONTRACTS/contracts.d.ts Mastery). For server use only, never sent to a child. */
export function toContract(skillId, record) {
  return {skill_id: skillId, p_known: record.pKnown, evidence_count: record.evidenceCount, independent_days: new Set(record.independentDays).size, mastered: record.state === 'MASTERED'};
}

/**
 * A world built from its skills: MASTERED when every skill the world's content touches is MASTERED, NEEDS_REVIEW when
 * any mastered skill needs review, LEARNING otherwise. engine.js masteryStatus() stays the authority for the world;
 * this is compared with it in tests and the differences are documented there.
 */
export function worldFromSkills(records, skillIds) {
  const list = skillIds.map(id => records[id]).filter(Boolean);
  if (!list.length) return 'LEARNING';
  if (list.some(r => r.state === 'NEEDS_REVIEW')) return 'REVIEW_NEEDED';
  if (list.length === skillIds.length && list.every(r => r.state === 'MASTERED')) return 'MASTERED';
  return 'LEARNING';
}
