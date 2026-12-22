// VP-2: the free trial without an account. Three real missions per world, played in the same mission player.
// Nothing is stored: no row, no cookie, no event. The browser keeps its own progress. Answers are still scored here (keys never leave the server).
//   GET  /api/trial/worlds                              the three trial missions of every world
//   GET  /api/trial/missions/:id                        the public view of one trial mission
//   POST /api/trial/missions/:id/steps/:n/answer        {response} -> {correct, feedback, next_hint_available, resume}
//   POST /api/trial/hint                                {mission_id, step, used} -> the next hint
import {loadedMissions, getMission, isV2, missionPublic, scoreStep, hintFor, stepOf} from '../engines/activities/runtime.mjs';

export const TRIAL_PER_WORLD = 3;
const DOMAIN_ORDER = ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life'];

const FEEDBACK = {
  correct: {ar: 'أحسنت، إجابتك صحيحة.', en: 'Well done, that is correct.'},
  near_miss: {ar: 'قريب. جرّب مرة أخرى.', en: 'Close. Try once more.'},
  incorrect: {ar: 'لننظر في طريقة أخرى.', en: 'Let’s look at another way.'},
  incomplete: {ar: 'أكمل كل الحقول ثم اضغط تحقق.', en: 'Fill in every field, then press Check.'},
};

/** The trial missions: the first three "learn" missions of level 1 of each world that the runtime can play. */
export function trialWorlds() {
  const out = [];
  for (const domain of DOMAIN_ORDER) {
    const missions = loadedMissions()
      .filter(m => isV2(m) && m.domain === domain && m.level === 1 && m.kind === 'learn')
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .slice(0, TRIAL_PER_WORLD);
    if (missions.length) out.push({domain, missions});
  }
  return out;
}

export function isTrialMission(id) {
  return trialWorlds().some(w => w.missions.some(m => m.id === id));
}

/** h: method, p, req, res, json, fail, body, limited, clientIp */
export async function handleTrialRoutes(h) {
  const {method, p, req, res, json, fail, body, limited, clientIp} = h;
  if (!p.startsWith('/api/trial/')) return false;
  if (limited('trial:' + clientIp(req), 240)) return fail(res, 429, 'rate_limited'), true;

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
    try { result = scoreStep(mission, stepN, b.response, Math.min(4, Math.max(0, Number(b.hintsUsed) || 0))); } catch (e) {
      return fail(res, e.message === 'missing_key' ? 422 : 400, e.message === 'missing_key' ? 'mission_key_missing' : 'invalid_step'), true;
    }
    const numbers = mission.steps.map(s => s.n);
    const after = numbers.filter(n => n > stepN);
    return json(res, 200, {
      correct: result.correct,
      feedback_state: result.feedback_state,
      feedback: FEEDBACK[result.feedback_state],
      next_hint_available: !!hintFor(mission, stepN, Math.min(4, Math.max(0, Number(b.hintsUsed) || 0))),
      resume: result.correct ? (after.length ? after[0] : null) : stepN,
    }), true;
  }

  return fail(res, 405, 'method_not_allowed'), true;
}
