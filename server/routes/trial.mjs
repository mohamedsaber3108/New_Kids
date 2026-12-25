// VP-2: the free trial without an account. Three real missions per world, played in the same mission player.
// Nothing is stored: no row, no cookie, no event. The browser keeps its own progress. Answers are still scored here (keys never leave the server).
//   GET  /api/trial/worlds                              the three trial missions of every world
//   GET  /api/trial/missions/:id                        the public view of one trial mission
//   POST /api/trial/missions/:id/steps/:n/answer        {response} -> {correct, feedback, next_hint_available, resume}
//   POST /api/trial/hint                                {mission_id, step, used} -> the next hint
import {getMission, isV2, missionPublic, scoreStep, hintFor, stepOf} from '../engines/activities/runtime.mjs';
import {reasonFor} from '../engines/activities/reason.mjs';

export const TRIAL_PER_WORLD = 3;
const DOMAIN_ORDER = ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life'];

export const FEEDBACK = {
  correct: {ar: 'أحسنت، إجابتك صحيحة.', en: 'Well done, that is correct.'},
  near_miss: {ar: 'قريب. جرّب مرة أخرى.', en: 'Close. Try once more.'},
  incorrect: {ar: 'لننظر في طريقة أخرى.', en: 'Let’s look at another way.'},
  incomplete: {ar: 'أكمل كل الحقول ثم اضغط تحقق.', en: 'Fill in every field, then press Check.'},
};

/** The trial missions: an explicit list, never derived. A mission added to the catalog later does not become free unless it is added here (and to src/catalog.jsx, checked by tests/trial.test.mjs). */
export const TRIAL_IDS = Object.freeze(DOMAIN_ORDER.flatMap(d => [1, 2, 3].map(n => `${d}.L01.s${n}-learn-1`)));
const TRIAL_SET = new Set(TRIAL_IDS);

/** The trial missions the runtime can play now, grouped by world (a mission that failed the catalog checks is simply not offered). */
export function trialWorlds() {
  return DOMAIN_ORDER
    .map(domain => ({domain, missions: TRIAL_IDS.filter(id => id.startsWith(domain + '.')).map(getMission).filter(m => m && isV2(m))}))
    .filter(w => w.missions.length);
}

export function isTrialMission(id) {
  return typeof id === 'string' && TRIAL_SET.has(id);
}

const wholeNumber = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : 0);

/** h: method, p, req, res, json, fail, body, limited, clientIp */
export async function handleTrialRoutes(h) {
  const {method, p, req, res, json, fail, body, limited, clientIp, playerV3} = h;
  if (!p.startsWith('/api/trial/')) return false;
  // reads and writes have their own bucket per address, so a burst of page loads never blocks the answers of a class behind one address
  if (limited((method === 'GET' ? 'trial-read:' : 'trial-write:') + clientIp(req), 240)) return fail(res, 429, 'rate_limited'), true;

  if (method !== 'GET' && method !== 'POST') return fail(res, 405, 'method_not_allowed'), true;
  if (method === 'GET' && p === '/api/trial/worlds') {
    return json(res, 200, {
      perWorld: TRIAL_PER_WORLD,
      worlds: trialWorlds().map(w => ({domain: w.domain, missions: w.missions.map(m => ({id: m.id, title: m.title, minutes: m.estimated_minutes || null, steps: m.steps.length}))})),
    }), true;
  }

  if (method === 'POST' && p === '/api/trial/hint') {
    const b = await body(req);
    const mission = getMission(b?.mission_id);
    if (!mission || !isTrialMission(mission.id)) return fail(res, 404, 'mission_not_found'), true;
    const stepN = Number(b.step), used = Number(b.used);
    if (!Number.isInteger(stepN) || !stepOf(mission, stepN)) return fail(res, 400, 'invalid_step'), true;
    if (!Number.isInteger(used) || used < 0 || used > 4) return fail(res, 400, 'invalid_hint_count'), true;
    return json(res, 200, hintFor(mission, stepN, used) || {rung: null, text: null}), true;
  }

  const match = p.match(/^\/api\/trial\/missions\/([^/]+)(?:\/steps\/(\d+)\/(answer))?$/);
  if (!match) return fail(res, 404, 'not_found'), true;
  const mission = getMission(match[1]);
  if (!mission || !isV2(mission) || !isTrialMission(mission.id)) return fail(res, 404, 'mission_not_found'), true;

  if (method === 'GET' && !match[2]) {
    let pub;
    try { pub = missionPublic(mission); } catch { return fail(res, 422, 'mission_not_supported'), true; }
    return json(res, 200, {mission: pub, title: mission.title}), true;
  }

  if (method === 'POST' && match[2]) {
    const stepN = Number(match[2]);
    if (!stepOf(mission, stepN)) return fail(res, 400, 'invalid_step'), true;
    const b = await body(req);
    if (!b || typeof b !== 'object' || !('response' in b)) return fail(res, 400, 'invalid_response'), true;
    let result;
    const hintsUsed = wholeNumber(b.hintsUsed, 4);
    try { result = scoreStep(mission, stepN, b.response, hintsUsed); } catch (e) {
      if (e.message === 'missing_key') return fail(res, 422, 'mission_key_missing'), true;
      if (e.message === 'invalid_response') return fail(res, 400, 'invalid_response'), true;
      return fail(res, 400, 'invalid_step'), true;
    }
    const numbers = mission.steps.map(s => s.n);
    const after = numbers.filter(n => n > stepN);
    return json(res, 200, {
      correct: result.correct,
      feedback_state: result.feedback_state,
      feedback: FEEDBACK[result.feedback_state],
      next_hint_available: !!hintFor(mission, stepN, hintsUsed),
      resume: result.correct ? (after.length ? after[0] : null) : stepN,
      ...(playerV3 ? {reason: reasonFor(mission, stepN, {correct: result.correct, attempts: wholeNumber(b.attempts, 9) || 1, response: b.response})} : {}),
    }), true;
  }

  return fail(res, 405, 'method_not_allowed'), true;
}
