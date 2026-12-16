// T014 (P-34): schema_version >= 2 mission runtime routes. Keys never leave this module's callers.
import {getMission, isV2, missionPublic, scoreStep, resumeStep, hintFor} from '../engines/activities/runtime.mjs';

const FEEDBACK = {
  correct: {ar: 'أحسنت، إجابتك صحيحة.', en: 'Well done, that is correct.'},
  near_miss: {ar: 'قريب. جرّب مرة أخرى.', en: 'Close. Try once more.'},
  incorrect: {ar: 'لننظر في طريقة أخرى.', en: 'Let’s look at another way.'},
};

function progressRows(db, learnerId, missionId) {
  return db.prepare('SELECT step,correct,hints_used,attempts FROM mission_step_progress WHERE learner_id=? AND mission_id=? ORDER BY step').all(learnerId, missionId);
}

function stepRow(db, learnerId, missionId, step) {
  return db.prepare('SELECT correct,hints_used,attempts FROM mission_step_progress WHERE learner_id=? AND mission_id=? AND step=?').get(learnerId, missionId, step);
}

/** h: db, s, method, p, req, res, json, fail, body, requireRole, now, emit, id, privateInfo, limited */
export async function handleMissionV2Routes(h) {
  const {db, s, method, p, req, res, json, fail, body, requireRole, now, emit, id, privateInfo, limited} = h;
  if (method === 'POST' && p === '/api/hints') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const b = await body(req);
    const mission = getMission(b?.mission_id);
    if (!mission || !isV2(mission)) return false; // the legacy hint route keeps its own shape
    if (limited('mv2-hint:' + s.learner_id, 30)) return fail(res, 429, 'rate_limited'), true;
    const stepN = Number(b.step);
    if (!Number.isInteger(stepN) || stepN < 1 || !mission.steps.some(x => x.n === stepN)) return fail(res, 400, 'invalid_step'), true;
    const row = stepRow(db, s.learner_id, mission.id, stepN);
    const used = row?.hints_used || 0;
    const hint = hintFor(mission, stepN, used);
    if (!hint) return json(res, 200, {rung: null, text: null}), true;
    db.prepare(`INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,updated_at) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(learner_id,mission_id,step) DO UPDATE SET hints_used=excluded.hints_used,updated_at=excluded.updated_at`)
      .run(s.learner_id, mission.id, stepN, '{}', 0, Math.min(4, used + 1), now());
    const skills = Array.isArray(mission.skill_ids) ? mission.skill_ids : [];
    if (skills.length) emit(s.learner_id, {verb: 'hinted', objectType: 'mission', objectId: mission.id, step: stepN, success: null, hintsUsed: hint.rung, independent: false, skillIds: skills, source: 'mission_v2', dedupeKey: 'mission-v2:' + mission.id + ':' + stepN + ':hint:' + hint.rung});
    db.prepare('INSERT OR IGNORE INTO hint_events(id,learner_id,source,world,item_id,step,session_id,dedupe_key,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(id(), s.learner_id, 'MISSION', mission.domain || 'mission', mission.id, stepN, null, 'mission-v2:' + mission.id + ':' + stepN + ':hint:' + hint.rung, now());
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
    return json(res, 200, {missionId, steps: rows.map(r => ({step: r.step, correct: !!r.correct, hintsUsed: r.hints_used, attempts: r.attempts, hint: r.hints_used > 0 ? hintFor(mission, r.step, r.hints_used - 1) : null})), resume: resumeStep(mission, rows)}), true;
  }

  if (method === 'POST' && action === 'answer') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    if (limited('mv2-answer:' + s.learner_id, 60)) return fail(res, 429, 'rate_limited'), true;
    const mission = getMission(missionId);
    if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;
    const stepN = Number(match[3]);
    const step = mission.steps.find(x => x.n === stepN);
    if (!step) return fail(res, 400, 'invalid_step'), true;
    const b = await body(req);
    if (!b || typeof b !== 'object' || !('response' in b)) return fail(res, 400, 'invalid_response'), true;
    const prior = stepRow(db, s.learner_id, missionId, stepN);
    const hintsUsed = prior?.hints_used || 0;
    let result;
    try { result = scoreStep(mission, stepN, b.response, hintsUsed); } catch (e) {
      return fail(res, e.message === 'missing_key' ? 422 : 400, e.message === 'missing_key' ? 'mission_key_missing' : 'invalid_step'), true;
    }
    if (step.activity.type !== 'reflect' && privateInfo?.test(JSON.stringify(b.response))) return fail(res, 400, 'private_information'), true;
    const attemptNo = (prior?.attempts || 0) + 1;
    const stored = step.activity.type === 'reflect' ? '{}' : JSON.stringify(b.response);
    const rowsBefore = progressRows(db, s.learner_id, missionId);
    const wasComplete = resumeStep(mission, rowsBefore) === null;
    db.prepare(`INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,attempts,updated_at) VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT(learner_id,mission_id,step) DO UPDATE SET response_json=excluded.response_json,correct=MAX(mission_step_progress.correct,excluded.correct),hints_used=MAX(mission_step_progress.hints_used,excluded.hints_used),attempts=excluded.attempts,updated_at=excluded.updated_at`)
      .run(s.learner_id, missionId, stepN, stored, result.correct ? 1 : 0, hintsUsed, attemptNo, now());
    const skills = Array.isArray(mission.skill_ids) ? mission.skill_ids : [];
    const wasCorrect = !!prior?.correct;
    if (skills.length && step.activity.type !== 'reflect') {
      if (result.correct && !wasCorrect) {
        emit(s.learner_id, {verb: 'answered', objectType: 'mission', objectId: missionId, step: stepN, success: 1, hintsUsed, independent: hintsUsed === 0 && result.evidence_weight >= 0.75, skillIds: skills, source: 'mission_v2', dedupeKey: 'mission-v2:' + missionId + ':' + stepN + ':correct'});
      } else if (!result.correct && !wasCorrect) {
        emit(s.learner_id, {verb: 'answered', objectType: 'mission', objectId: missionId, step: stepN, success: 0, hintsUsed, independent: false, skillIds: skills, source: 'mission_v2', dedupeKey: 'mission-v2:' + missionId + ':' + stepN + ':wrong:' + attemptNo});
      }
    }
    const rows = progressRows(db, s.learner_id, missionId);
    const resume = resumeStep(mission, rows);
    if (resume === null && !wasComplete && skills.length) {
      const totalHints = rows.reduce((sum, r) => sum + (r.hints_used || 0), 0);
      emit(s.learner_id, {verb: 'completed', objectType: 'mission', objectId: missionId, success: 1, hintsUsed: totalHints, independent: totalHints === 0, skillIds: skills, source: 'mission_v2', dedupeKey: 'mission-v2:' + missionId + ':complete:' + s.learner_id});
    }
    return json(res, 200, {
      correct: result.correct,
      feedback_state: result.feedback_state,
      feedback: FEEDBACK[result.feedback_state],
      next_hint_available: !!hintFor(mission, stepN, hintsUsed),
      resume,
    }), true;
  }

  return false;
}
