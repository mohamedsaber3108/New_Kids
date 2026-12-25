// VP-16 (step 17, flag MISTAKE_CARDS): "my mistake" cards. A child keeps a mistake with its fix; the card comes back on its review day; the child may delete it.
//   GET    /api/learner/mistakes               the cards of this child, the due ones first
//   POST   /api/learner/mistakes               {missionId, step, response}: response is the wrong answer; a right one is refused
//   POST   /api/learner/mistakes/:id/review    {response}: scored on the server. It moves the review day and gives no learning evidence
//   DELETE /api/learner/mistakes/:id
// A card belongs to one learner: a brother or a sister has a different session and gets not_found.
import {getMission, isV2, missionPublic, scoreStep, stepOf} from '../engines/activities/runtime.mjs';
import {reasonFor} from '../engines/activities/reason.mjs';
import {firstCard, reviewCard, Rating} from '../engines/review.mjs';

export const MAX_CARDS = 60;
// no typed words are kept on a card
const TYPES = new Set(['choose_one', 'odd_one_out', 'true_false_why', 'choose_many', 'choose_with_reason', 'sort', 'categorize_table', 'match', 'order', 'timeline', 'rank', 'parsons', 'sentence_puzzle', 'pattern_build', 'argument_puzzle', 'equation_build', 'estimate']);

function givenText(step, response) {
  const p = step.activity.payload, option = (p.options || []).find(o => o.id === response?.optionId);
  if (option) return option.text;
  if (step.activity.type === 'true_false_why' && typeof response?.answer === 'boolean') return response.answer ? {ar: 'صحيح', en: 'True'} : {ar: 'خطأ', en: 'False'};
  return null;
}

export function dueMistakes(db, learnerId, at) {
  return db.prepare('SELECT mission_id,step FROM mistake_cards WHERE learner_id=? AND due<=?').all(learnerId, at).filter(r => stepOf(getMission(r.mission_id), r.step)).length;
}
/** For the guardian export. */
export function exportMistakes(db, learnerId) {
  return db.prepare('SELECT mission_id AS missionId, step, due, created_at AS createdAt FROM mistake_cards WHERE learner_id=? ORDER BY created_at').all(learnerId);
}

/** h: db, s, method, p, req, res, json, fail, body, requireRole, limited, flagOn, now, id, timeAllowed, planGate */
export async function handleMistakeRoutes(h) {
  const {db, s, method, p, req, res, json, fail, body, requireRole, limited, flagOn, now, id, timeAllowed, planGate} = h;
  const match = p.match(/^\/api\/learner\/mistakes(?:\/([\w-]+)(\/review)?)?$/);
  if (!match) return false;
  res.setHeader('Cache-Control', 'no-store');
  if (!flagOn('MISTAKE_CARDS')) return fail(res, 404, 'not_found'), true;
  if (!requireRole(res, s, ['LEARNER'])) return true;
  if (limited('mistakes:' + s.learner_id, 60)) return fail(res, 429, 'rate_limited'), true;
  const at = now(), [, cardId, review] = match;

  if (method === 'GET' && !cardId) {
    const cards = [];
    for (const r of db.prepare('SELECT * FROM mistake_cards WHERE learner_id=? ORDER BY due, created_at').all(s.learner_id)) {
      const mission = getMission(r.mission_id);
      if (!mission || !isV2(mission) || (planGate && !planGate(mission.level).ok)) continue; // it comes back when the mission does
      const step = missionPublic(mission).steps.find(x => x.n === r.step);
      if (!step) continue;
      cards.push({id: r.id, domain: mission.domain, band: mission.band, due: r.due, isDue: r.due <= at, given: r.given_json ? JSON.parse(r.given_json) : null, fix: stepOf(mission, r.step).explain || null, activity: {...step.activity, hints_count: 0}, ...(step.visual ? {visual: step.visual} : {})});
    }
    return json(res, 200, {cards}), true;
  }
  if (method === 'DELETE' && cardId && !review) {
    const gone = db.prepare('DELETE FROM mistake_cards WHERE id=? AND learner_id=?').run(cardId, s.learner_id).changes;
    return gone ? json(res, 200, {deleted: true}) : fail(res, 404, 'not_found'), true;
  }
  if (method !== 'POST' || (cardId && !review)) return false;
  if (!timeAllowed(s.learner_id)) return fail(res, 403, 'learning_time_paused'), true;
  const b = await body(req);
  if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(res, 400, 'invalid_response'), true;
  const row = cardId ? db.prepare('SELECT * FROM mistake_cards WHERE id=? AND learner_id=?').get(cardId, s.learner_id) : null;
  if (cardId && !row) return fail(res, 404, 'not_found'), true;
  const mission = getMission(row ? row.mission_id : b.missionId), n = row ? row.step : Number(b.step), step = mission && isV2(mission) ? stepOf(mission, n) : null;
  if (!step || !TYPES.has(step.activity.type)) return fail(res, 404, 'mission_not_found'), true;
  if (planGate && !planGate(mission.level).ok) return fail(res, 403, 'plan_required'), true;
  let result;
  try { result = scoreStep(mission, n, b.response); } catch { return fail(res, 400, 'invalid_response'), true; }

  if (!row) {
    if (result.correct) return fail(res, 400, 'not_a_mistake'), true;
    if (!db.prepare('SELECT 1 FROM mission_step_progress WHERE learner_id=? AND mission_id=? AND step=? AND attempts>0').get(s.learner_id, mission.id, n)) return fail(res, 400, 'not_tried'), true;
    const old = db.prepare('SELECT id,due FROM mistake_cards WHERE learner_id=? AND mission_id=? AND step=?').get(s.learner_id, mission.id, n);
    if (old) return json(res, 200, {id: old.id, due: old.due}), true;
    if (db.prepare('SELECT COUNT(*) n FROM mistake_cards WHERE learner_id=?').get(s.learner_id).n >= MAX_CARDS) return fail(res, 409, 'too_many_cards'), true;
    const card = firstCard(new Date(at), Rating.Good), made = id(), given = givenText(step, b.response);
    db.prepare('INSERT INTO mistake_cards(id,learner_id,mission_id,step,given_json,card_json,due,created_at) VALUES(?,?,?,?,?,?,?,?)').run(made, s.learner_id, mission.id, n, given && JSON.stringify(given), JSON.stringify(card), card.due, at);
    return json(res, 201, {id: made, due: card.due}), true;
  }
  let due = row.due;
  if (row.due <= at) { // an early try is practice; the review day stays
    const next = reviewCard(JSON.parse(row.card_json), new Date(at), result.correct ? Rating.Good : Rating.Again);
    due = next.due;
    db.prepare('UPDATE mistake_cards SET card_json=?,due=? WHERE id=?').run(JSON.stringify(next), due, row.id);
  }
  return json(res, 200, {correct: result.correct, due, reason: reasonFor(mission, n, {correct: result.correct, attempts: 2, response: b.response})}), true;
}
