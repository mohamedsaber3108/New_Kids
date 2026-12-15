// T014 (P-34): schema_version >= 2 mission runtime routes. Keys never leave this module's callers.
import {getMission, isV2, missionPublic, scoreStep, resumeStep, hintFor} from '../engines/activities/runtime.mjs';

const FEEDBACK = {
  correct: {ar: 'أحسنت، إجابتك صحيحة.', en: 'Well done, that is correct.'},
  near_miss: {ar: 'قريب. جرّب مرة أخرى.', en: 'Close. Try once more.'},
  incorrect: {ar: 'لننظر في طريقة أخرى.', en: 'Let’s look at another way.'},
};

function progressRows(db, learnerId, missionId) {
  return db.prepare('SELECT step,correct,hints_used FROM mission_step_progress WHERE learner_id=? AND mission_id=? ORDER BY step').all(learnerId, missionId);
}

/** h: db, s, method, p, req, res, json, fail, body, requireRole, now, emit, id */
export async function handleMissionV2Routes(h) {
  const {db, s, method, p, req, res, json, fail, body, requireRole, now, emit, id} = h;
  if (method === 'POST' && p === '/api/hints') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const b = await body(req);
    const mission = getMission(b?.mission_id);
    if (!mission || !isV2(mission)) return false;
    const stepN = Number(b.step);
    if (!Number.isInteger(stepN) || stepN < 1) return fail(res, 400, 'invalid_step'), true;
    const row = db.prepare('SELECT hints_used FROM mission_step_progress WHERE learner_id=? AND mission_id=? AND step=?').get(s.learner_id, mission.id, stepN);
    const used = row?.hints_used || 0;
    const hint = hintFor(mission, stepN, used);
    if (!hint) return json(res, 200, {rung: null, text: null}), true;
    db.prepare(`INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,updated_at) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(learner_id,mission_id,step) DO UPDATE SET hints_used=excluded.hints_used,updated_at=excluded.updated_at`)
      .run(s.learner_id, mission.id, stepN, '{}', 0, Math.min(4, used + 1), now());
    return json(res, 200, hint), true;
  }
  const match = p.match(/^\/api\/learner\/missions\/([^/]+)(?:\/(steps)\/(\d+)\/(answer)|\/(progress))?$/);
  if (!match) return false;
  const missionId = match[1];
  const action = match[2] ? 'answer' : match[5] || 'mission';

  if (method === 'GET' && action === 'mission') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const mission = getMission(missionId);
    if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;
    let pub;
    try { pub = missionPublic(mission); } catch { return fail(res, 422, 'mission_not_supported'), true; }
    return json(res, 200, {mission: pub}), true;
  }

  if (method === 'GET' && action === 'progress') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const mission = getMission(missionId);
    if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;
    const rows = progressRows(db, s.learner_id, missionId);
    return json(res, 200, {missionId, steps: rows.map(r => ({step: r.step, correct: !!r.correct, hintsUsed: r.hints_used})), resume: resumeStep(mission, rows)}), true;
  }

  if (method === 'POST' && action === 'answer') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const mission = getMission(missionId);
    if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;
    const stepN = Number(match[3]);
    const b = await body(req);
    if (!b || typeof b !== 'object' || !('response' in b)) return fail(res, 400, 'invalid_response'), true;
    let result;
    try { result = scoreStep(mission, stepN, b.response); } catch { return fail(res, 400, 'invalid_step'), true;
    }
    db.prepare(`INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,updated_at) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(learner_id,mission_id,step) DO UPDATE SET response_json=excluded.response_json,correct=excluded.correct,updated_at=excluded.updated_at`)
      .run(s.learner_id, missionId, stepN, JSON.stringify(b.response), result.correct ? 1 : 0, 0, now());
    const skills = Array.isArray(mission.skill_ids) ? mission.skill_ids : [];
    if (skills.length) emit(s.learner_id, {verb: 'answered', objectType: 'mission', objectId: missionId, step: stepN, success: result.correct, independent: result.correct && result.evidence_weight >= 0.75, source: 'mission_v2', dedupeKey: 'mission-v2:' + missionId + ':' + stepN + ':' + id()});
    const rows = progressRows(db, s.learner_id, missionId);
    const resume = resumeStep(mission, rows);
    if (resume === null && skills.length) emit(s.learner_id, {verb: 'completed', objectType: 'mission', objectId: missionId, success: true, independent: true, source: 'mission_v2', dedupeKey: 'mission-v2:' + missionId + ':complete:' + s.learner_id});
    return json(res, 200, {
      correct: result.correct,
      feedback_state: result.feedback_state,
      feedback: FEEDBACK[result.feedback_state],
      ...(result.misconception_id ? {misconception_id: result.misconception_id} : {}),
      next_hint_available: !!hintFor(mission, stepN, rows.find(r => r.step === stepN)?.hints_used || 0),
      resume,
    }), true;
  }

  return false;
}
