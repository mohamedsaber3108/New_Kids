// T007 (P-57): stores observables and feeds them to the mastery engine (E04); the calibration report.
import {computeObservables, pearson} from './evidence.mjs';
import {applyObservation, applyEvent, emptyRecord, isEvidence} from './mastery-skill.mjs';
import {readRecord, writeRecord} from './mastery-store.mjs';

/**
 * Computes and stores the observables of one attempt of an item with a model, and applies them to skill mastery,
 * all in one savepoint (the check, the attempt number and the writes). `sceneEvents` are this attempt's per-scene rows
 * ({step, success}); `pGuess` is the chance of a lucky right pick in one scene (1 / number of choices).
 * Safe to call twice for the same attempt: the second call stores and applies nothing.
 */
export function recordObservations(db, {learnerId, attemptRef, itemId, model, sceneEvents, at, pGuess = 0.5}) {
  const guess = pGuess;
  db.exec('SAVEPOINT ev_obs');
  try {
    if (db.prepare('SELECT 1 FROM evidence_attempts WHERE learner_id=? AND attempt_ref=?').get(learnerId, attemptRef)) { db.exec('RELEASE ev_obs'); return []; }
    const attemptNo = (db.prepare('SELECT MAX(attempt_no) n FROM evidence_attempts WHERE learner_id=? AND item_id=?').get(learnerId, itemId).n || 0) + 1;
    const fired = computeObservables(sceneEvents, model, {attemptNo});
    db.prepare('INSERT INTO evidence_attempts(learner_id,attempt_ref,item_id,attempt_no,at) VALUES(?,?,?,?,?)').run(learnerId, attemptRef, itemId, attemptNo, at);
    const ins = db.prepare('INSERT INTO evidence_observations(learner_id,attempt_ref,item_id,observable,skill_id,direction,weight,p_guess,attempt_no,at) VALUES(?,?,?,?,?,?,?,?,?,?)');
    for (const o of fired) {
      ins.run(learnerId, attemptRef, itemId, o.observable, o.skill, o.direction, o.weight, guess, attemptNo, at);
      writeRecord(db, learnerId, o.skill, applyObservation(readRecord(db, learnerId, o.skill), {positive: o.direction === '+', weight: o.weight, at, pGuess: guess}), at);
    }
    db.exec('RELEASE ev_obs');
    return fired;
  } catch (err) {
    try { db.exec('ROLLBACK TO ev_obs'); db.exec('RELEASE ev_obs'); } catch { /* keep the original error */ }
    throw err;
  }
}

/** The observations of a child, for the replay of mastery and the guardian export (names and directions only). */
export function observationsOf(db, learnerId) {
  return db.prepare('SELECT item_id AS itemId, observable, skill_id AS skillId, direction, weight, attempt_no AS attemptNo, at FROM evidence_observations WHERE learner_id=? ORDER BY at, rowid').all(learnerId);
}

/**
 * Calibration (convergent validity): for each observable, across learners who attempted its item, the correlation
 * between how often it fired for a learner and the learner's DIRECT mastery estimate of the same skill. Direct means
 * graded evidence from OTHER items (missions and activities), replayed in memory: simulations with a model are not
 * graded evidence (isEvidence), so the two measures share no input. Cost: one replay per learner per request; the
 * route is admin only. Aggregate only: no learner id, no
 * per-learner value; a group under `minCohort` learners reports no correlation and is marked suppressed.
 */
export function calibrationReport(db, minCohort) {
  const rows = db.prepare('SELECT learner_id, item_id, observable, skill_id, direction, COUNT(*) fired FROM evidence_observations GROUP BY learner_id, item_id, observable').all();
  const k = (...parts) => JSON.stringify(parts);
  const attempts = new Map(db.prepare('SELECT learner_id, item_id, COUNT(*) n FROM evidence_attempts GROUP BY learner_id, item_id').all().map(r => [k(r.learner_id, r.item_id), r.n]));
  const direct = new Map();
  const directP = (learnerId, skillId) => {
    if (!direct.has(learnerId)) {
      const recs = {};
      for (const e of db.prepare("SELECT * FROM learning_events WHERE learner_id=? AND verb IN ('answered','completed') ORDER BY at, id").all(learnerId)) {
        const evt = {verb: e.verb, objectType: e.object_type, success: e.success, hintsUsed: e.hints_used, independent: e.independent, source: e.source, sessionId: e.session_id, at: e.at, skillIds: e.skill_ids ? JSON.parse(e.skill_ids) : []};
        if (!isEvidence(evt)) continue;
        for (const id of new Set(evt.skillIds)) recs[id] = applyEvent(recs[id] || emptyRecord(), evt);
      }
      direct.set(learnerId, recs);
    }
    const r = direct.get(learnerId)[skillId];
    return r ? r.pKnown : null;
  };
  // every observable that fired at least once, and every learner who attempted its item (0 when it never fired for them)
  const fired = new Map(rows.map(r => [k(r.learner_id, r.item_id, r.observable), r.fired]));
  const learnersOf = new Map();
  for (const key of attempts.keys()) { const [learner, item] = JSON.parse(key); if (!learnersOf.has(item)) learnersOf.set(item, []); learnersOf.get(item).push(learner); }
  const groups = new Map();
  for (const r of rows) {
    const key = k(r.item_id, r.observable);
    if (groups.has(key)) continue;
    const g = {itemId: r.item_id, observable: r.observable, skillId: r.skill_id, direction: r.direction, xs: [], ys: []};
    for (const learner of learnersOf.get(r.item_id) || []) {
      const p = directP(learner, r.skill_id);
      if (p === null) continue; // no direct evidence for this skill: nothing to compare with
      g.xs.push((fired.get(k(learner, r.item_id, r.observable)) || 0) / attempts.get(k(learner, r.item_id)));
      g.ys.push(p);
    }
    groups.set(key, g);
  }
  const out = [...groups.values()].map(g => {
    const n = g.xs.length;
    const suppressed = n < minCohort;
    const r = suppressed ? null : pearson(g.xs, g.ys);
    return {itemId: g.itemId, observable: g.observable, skillId: g.skillId, direction: g.direction, learners: suppressed ? null : n, correlation: r === null ? null : Math.round(r * 100) / 100, suppressed};
  }).sort((a, b) => (a.itemId + a.observable).localeCompare(b.itemId + b.observable));
  return {minCohort, observables: out, note: 'Correlation between how often an observable fired and the direct (graded) mastery estimate of the same skill, across learners. Aggregate only; groups under the minimum cohort are suppressed.'};
}
