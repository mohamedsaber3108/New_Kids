// T014 (P-34): schema_version >= 2 mission runtime routes. Keys never leave this module's callers.
import {ladderFor, nearExample, STAGES} from '../engines/activities/help.mjs';
import {getMission, isV2, missionPublic, scoreStep, resumeStep, hintFor, stepOf} from '../engines/activities/runtime.mjs';
import {RESTARTED} from '../engines/finished-missions.mjs';
import {reasonFor, similarPublic, similarTo} from '../engines/activities/reason.mjs';
import {chooseMode, stepOrder, RESCUE_AFTER} from '../engines/pedagogy.mjs';
import {readPedagogyFlags} from '../engines/pedagogy-store.mjs';
import {readRecord} from '../engines/mastery-store.mjs';
import {stateOf} from '../engines/mastery-skill.mjs';
import {BAND_LETTER} from '../engines/review.mjs';
import {getPresentation} from './band.mjs';

const FEEDBACK = {
  correct: {ar: 'أحسنت، إجابتك صحيحة.', en: 'Well done, that is correct.'},
  near_miss: {ar: 'قريب. جرّب مرة أخرى.', en: 'Close. Try once more.'},
  incorrect: {ar: 'لننظر في طريقة أخرى.', en: 'Let’s look at another way.'},
  incomplete: {ar: 'أكمل كل الحقول ثم اضغط تحقق.', en: 'Fill in every field, then press Check.'},
  // After two tries on an attempt step: the move to the explanation must not read as failure.
  rescued: {ar: 'كانت صعبة. لنرَ معًا كيف تعمل.', en: 'That was a hard one. Let’s see how it works together.'},
};

/**
 * T012 gap: the runtime asks the pedagogy engine for the mode of this child and mission, and plays the steps in that order.
 * The mode comes from the child's state in the mission's first skill and the child's band; the owner's mode flags apply
 * (all OFF by default, so the result is `practice` and the grammar order until the owner turns a mode on).
 * Nothing is stored. `conceptual` and `prior_knowledge` are read from the authored mission when it sets them; absent means false.
 * Safety: productive failure puts the attempts first, so a mission whose `try` steps have no authored hint is never played that
 * way (a child must not meet a hint-less dead end). Any failure here falls back to practice and the grammar order.
 */
export function pedagogyFor(db, learnerId, mission) {
  const grammar = Array.isArray(mission.steps) ? mission.steps.map((x, i) => x?.n || i + 1) : [];
  const fallback = {mode: 'practice', order: grammar};
  try {
    const flags = readPedagogyFlags(db);
    if (!Object.values(flags).some(Boolean)) return fallback; // every mode is OFF: nothing to ask, no extra reads
    const skillId = Array.isArray(mission.skill_ids) ? mission.skill_ids[0] : null;
    let state = skillId ? stateOf(readRecord(db, learnerId, skillId)) : 'NOT_STARTED';
    // The mode must not flip while the child plays. If no evidence for this skill comes from anything but this mission,
    // the skill was new when the mission began, whatever this mission has done to the state since.
    if (skillId && state !== 'NOT_STARTED' && !db.prepare("SELECT 1 FROM learning_events WHERE learner_id=? AND skill_ids LIKE ? ESCAPE '\\' AND NOT (object_type='mission' AND object_id=?) LIMIT 1").get(learnerId, '%"' + skillId.replace(/[\\%_]/g, '\\$&') + '"%', mission.id)) state = 'NOT_STARTED';
    const band = BAND_LETTER[getPresentation(db, learnerId)?.band] || 'A';
    const meta = {conceptual: mission.conceptual === true, priorKnowledge: mission.prior_knowledge === true};
    let mode = chooseMode(state, band, meta, flags);
    const steps = (mission.steps || []).map((x, i) => ({n: x.n || i + 1, step: x.step}));
    if (mode === 'productive_failure' && (mission.steps || []).some(x => x.step === 'try' && !(Array.isArray(x.activity?.hints) && x.activity.hints.length))) mode = 'practice';
    return {mode, order: stepOrder(mode, steps)};
  } catch { return fallback; }
}

/**
 * Productive failure never traps a child: after RESCUE_AFTER wrong tries on a `try` step the step is passed over for navigation,
 * so the explanation comes next. Nothing is stored, the step stays wrong (no mastery credit), and the mission does not count as completed.
 */
function navigationRows(mission, rows, mode) {
  if (mode !== 'productive_failure') return rows;
  return rows.map(r => (!r.correct && r.attempts >= RESCUE_AFTER && stepOf(mission, r.step)?.step === 'try') ? {...r, correct: 1} : r);
}

// Free text is also refused when it holds a link, a social handle or a long run of digits (an address or phone number written another way).
const EXTRA_PRIVATE = /https?:|www\.|[A-Za-z0-9._-]@[A-Za-z0-9]|(^|[\s"'])@\w{3,}|\d[\d\s().-]{6,}\d/i;

function progressRows(db, learnerId, missionId) {
  return db.prepare('SELECT step,correct,hints_used,attempts FROM mission_step_progress WHERE learner_id=? AND mission_id=? ORDER BY step').all(learnerId, missionId);
}

function stepRow(db, learnerId, missionId, step) {
  return db.prepare('SELECT correct,hints_used,attempts FROM mission_step_progress WHERE learner_id=? AND mission_id=? AND step=?').get(learnerId, missionId, step);
}

/** h: db, s, method, p, req, res, json, fail, body, requireRole, now, emit, id, privateInfo, limited */
export async function handleMissionV2Routes(h) {
  const {db, s, method, p, req, res, json, fail, body, requireRole, now, emit, id, privateInfo, limited, planGate, playerV3, hintLadder} = h;
  // VP-3: with payments open, a free family plays level 1 only. The answer names the plan that opens the mission; nothing else changes.
  const locked = (res, mission) => { const g = planGate ? planGate(mission.level) : {ok: true}; if (g.ok) return false; json(res, 403, {error: 'plan_required', needs: g.needs}); return true; };
  if (method === 'POST' && p === '/api/hints') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const b = await body(req);
    const mission = getMission(b?.mission_id);
    if (!mission || !isV2(mission)) return false; // the legacy hint route keeps its own shape
    if (locked(res, mission)) return true;
    if (limited('mv2-hint:' + s.learner_id, 30)) return fail(res, 429, 'rate_limited'), true;
    const stepN = Number(b.step);
    if (!Number.isInteger(stepN) || stepN < 1 || !mission.steps.some(x => x.n === stepN)) return fail(res, 400, 'invalid_step'), true;
    const row = stepRow(db, s.learner_id, mission.id, stepN);
    const used = row?.hints_used || 0;
    // VP-16: "explain it another way" shows a second example. It is free: it takes no stage of help.
    if (hintLadder && b.another === true) return json(res, 200, used ? nearExample(mission, stepN, 1) || {text: null} : {text: null}), true;
    const hint = hintLadder ? ladderFor(mission, stepN, used, row?.attempts || 0) : hintFor(mission, stepN, used);
    if (hint?.tryFirst) return json(res, 200, {rung: null, text: null, tryFirst: true}), true;
    if (!hint || hint.rung == null) return json(res, 200, {rung: null, text: null}), true;
    db.prepare(`INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,updated_at) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(learner_id,mission_id,step) DO UPDATE SET hints_used=excluded.hints_used,updated_at=excluded.updated_at`)
      .run(s.learner_id, mission.id, stepN, '{}', 0, Math.min(4, used + 1), now());
    const skills = Array.isArray(mission.skill_ids) ? mission.skill_ids : [];
    if (skills.length) emit(s.learner_id, {verb: 'hinted', objectType: 'mission', objectId: mission.id, step: stepN, success: null, hintsUsed: hint.rung, independent: false, skillIds: skills, source: 'mission_v2', dedupeKey: 'mission-v2:' + mission.id + ':' + stepN + ':hint:' + hint.rung});
    db.prepare('INSERT OR IGNORE INTO hint_events(id,learner_id,source,world,item_id,step,session_id,dedupe_key,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(id(), s.learner_id, 'MISSION', mission.domain || 'mission', mission.id, stepN, null, 'mission-v2:' + mission.id + ':' + stepN + ':hint:' + hint.rung, now());
    return json(res, 200, hint), true;
  }
  const match = p.match(/^\/api\/learner\/missions\/([^/]+)(?:\/(steps)\/(\d+)\/(answer|similar)|\/(progress))?$/);
  if (!match) return false;
  const missionId = match[1];
  const action = match[2] ? match[4] : match[5] || 'mission';

  if (method === 'GET' && action === 'mission') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const mission = getMission(missionId);
    if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;
    if (locked(res, mission)) return true;
    let pub;
    try { pub = missionPublic(mission); } catch { return fail(res, 422, 'mission_not_supported'), true; }
    return json(res, 200, {mission: pub, pedagogy: {order: pedagogyFor(db, s.learner_id, mission).order}}), true;
  }

  if (method === 'GET' && action === 'progress') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const mission = getMission(missionId);
    if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;
    if (locked(res, mission)) return true;
    const all = progressRows(db, s.learner_id, missionId), rows = all.filter(r => r.step !== RESTARTED);
    return json(res, 200, {missionId, ...(all.length === 1 && !rows.length ? {restarted: true} : {}), steps: rows.map(r => ({step: r.step, correct: !!r.correct, hintsUsed: r.hints_used, attempts: r.attempts, hint: r.hints_used > 0 ? (hintLadder ? ladderFor(mission, r.step, Math.min(r.hints_used, STAGES) - 1, r.attempts) : hintFor(mission, r.step, r.hints_used - 1)) : null})), resume: (() => { const ped = pedagogyFor(db, s.learner_id, mission); return resumeStep(mission, navigationRows(mission, rows, ped.mode), ped.order); })()}), true;
  }

  // VP-22: one more item like the one missed twice. It is practice: nothing is stored and it gives no evidence.
  if (method === 'POST' && action === 'similar') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    if (!playerV3) return fail(res, 404, 'not_found'), true;
    if (limited('mv2-answer:' + s.learner_id, 60)) return fail(res, 429, 'rate_limited'), true;
    const mission = getMission(missionId);
    if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;
    if (locked(res, mission)) return true;
    const other = similarTo(mission, Number(match[3])), b = await body(req);
    if (!other) return fail(res, 404, 'no_similar_item'), true;
    try {
      const result = scoreStep(other.mission, other.n, b?.response);
      return json(res, 200, {correct: result.correct, reason: reasonFor(other.mission, other.n, {correct: result.correct, attempts: 2, response: b.response})}), true;
    } catch { return fail(res, 400, 'invalid_response'), true; }
  }

  if (method === 'POST' && action === 'answer') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    if (limited('mv2-answer:' + s.learner_id, 60)) return fail(res, 429, 'rate_limited'), true;
    const mission = getMission(missionId);
    if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;
    if (locked(res, mission)) return true;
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
    if (step.activity.type !== 'reflect' && (privateInfo?.test(JSON.stringify(b.response)) || (result.completion_only && EXTRA_PRIVATE.test(JSON.stringify(b.response))))) return fail(res, 400, 'private_information'), true;
    const attemptNo = (prior?.attempts || 0) + 1;
    const stored = step.activity.type === 'reflect' ? '{}' : JSON.stringify(b.response);
    const rowsBefore = progressRows(db, s.learner_id, missionId);
    const wasComplete = resumeStep(mission, rowsBefore) === null;
    db.prepare(`INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,attempts,updated_at) VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT(learner_id,mission_id,step) DO UPDATE SET response_json=excluded.response_json,correct=MAX(mission_step_progress.correct,excluded.correct),hints_used=MAX(mission_step_progress.hints_used,excluded.hints_used),attempts=excluded.attempts,updated_at=excluded.updated_at`)
      .run(s.learner_id, missionId, stepN, stored, result.correct ? 1 : 0, hintsUsed, attemptNo, now());
    const skills = Array.isArray(mission.skill_ids) ? mission.skill_ids : [];
    const wasCorrect = !!prior?.correct;
    // Free text steps (completion only) give no mastery evidence: a child cannot earn mastery by typing.
    if (skills.length && step.activity.type !== 'reflect' && !result.completion_only) {
      if (result.correct && !wasCorrect) {
        emit(s.learner_id, {verb: 'answered', objectType: 'mission', objectId: missionId, step: stepN, success: 1, hintsUsed, independent: hintsUsed === 0 && result.evidence_weight >= 0.75, skillIds: skills, source: 'mission_v2', dedupeKey: 'mission-v2:' + missionId + ':' + stepN + ':correct'});
      } else if (!result.correct && !wasCorrect) {
        emit(s.learner_id, {verb: 'answered', objectType: 'mission', objectId: missionId, step: stepN, success: 0, hintsUsed, independent: false, skillIds: skills, source: 'mission_v2', dedupeKey: 'mission-v2:' + missionId + ':' + stepN + ':wrong:' + attemptNo});
      }
    }
    const rows = progressRows(db, s.learner_id, missionId);
    // Same rule as GET progress (state after this answer's events), so a reload never disagrees with the answer's next step.
    const ped = pedagogyFor(db, s.learner_id, mission);
    const resume = resumeStep(mission, navigationRows(mission, rows, ped.mode), ped.order);
    const rescued = ped.mode === 'productive_failure' && step.step === 'try' && !result.correct && !wasCorrect && attemptNo >= RESCUE_AFTER;
    // Completion credit needs every step really correct; a rescued step ends the mission for the child but earns no completion.
    if (resumeStep(mission, rows) === null && !wasComplete && skills.length) {
      const totalHints = rows.reduce((sum, r) => sum + (r.hints_used || 0), 0);
      emit(s.learner_id, {verb: 'completed', objectType: 'mission', objectId: missionId, success: 1, hintsUsed: totalHints, independent: totalHints === 0, skillIds: skills, source: 'mission_v2', dedupeKey: 'mission-v2:' + missionId + ':complete:' + s.learner_id});
    }
    return json(res, 200, {
      correct: result.correct,
      feedback_state: result.feedback_state,
      feedback: rescued ? FEEDBACK.rescued : FEEDBACK[result.feedback_state],
      next_hint_available: !!(hintLadder ? ladderFor(mission, stepN, hintsUsed, attemptNo) : hintFor(mission, stepN, hintsUsed)),
      rescued,
      resume,
      ...(playerV3 ? {reason: reasonFor(mission, stepN, {correct: result.correct, attempts: attemptNo, response: b.response}), similar: !result.correct && attemptNo >= 2 ? similarPublic(mission, stepN) : null} : {}),
    }), true;
  }

  return false;
}
