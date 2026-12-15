// T007 (P-57): stores observables and feeds them to the mastery engine (E04); the calibration report.
import {computeObservables, pearson} from './evidence.mjs';
import {applyObservation, applyEvent, emptyRecord, isEvidence} from './mastery-skill.mjs';
import {readRecord, writeRecord} from './mastery-store.mjs';

/**
 * Computes and stores the observables of one attempt of an item with a model, and applies them to skill mastery,
 * all in one savepoint. `sceneEvents` are this attempt's per-scene rows ({step, success}); the previous attempt's
 * rows come from the store. Safe to call twice for the same attempt: the second call stores and applies nothing.
 */
export function recordObservations(db, {learnerId, attemptRef, itemId, model, sceneEvents, at}) {
  if (db.prepare('SELECT 1 FROM evidence_attempts WHERE learner_id=? AND attempt_ref=?').get(learnerId, attemptRef)) return [];
  const attemptNo = db.prepare('SELECT COUNT(DISTINCT attempt_ref) n FROM evidence_attempts WHERE learner_id=? AND item_id=?').get(learnerId, itemId).n + 1;
  const prevRef = db.prepare('SELECT attempt_ref FROM evidence_attempts WHERE learner_id=? AND item_id=? ORDER BY attempt_no DESC LIMIT 1').get(learnerId, itemId)?.attempt_ref;
  const previous = prevRef ? db.prepare('SELECT step, success FROM learning_events WHERE learner_id=? AND object_id=? AND verb=\'answered\' ORDER BY step').all(learnerId, prevRef) : null;
  const fired = computeObservables(sceneEvents, model, {attemptNo, previous});
  db.exec('SAVEPOINT ev_obs');
  try {
    db.prepare('INSERT INTO evidence_attempts(learner_id,attempt_ref,item_id,attempt_no,at) VALUES(?,?,?,?,?)').run(learnerId, attemptRef, itemId, attemptNo, at);
    const ins = db.prepare('INSERT INTO evidence_observations(learner_id,attempt_ref,item_id,observable,skill_id,direction,weight,attempt_no,at) VALUES(?,?,?,?,?,?,?,?,?)');
    for (const o of fired) {
      ins.run(learnerId, attemptRef, itemId, o.observable, o.skill, o.direction, o.weight, attemptNo, at);
      writeRecord(db, learnerId, o.skill, applyObservation(readRecord(db, learnerId, o.skill), {positive: o.direction === '+', weight: o.weight, at}), at);
    }
    db.exec('RELEASE ev_obs');
  } catch (err) {
    try { db.exec('ROLLBACK TO ev_obs'); db.exec('RELEASE ev_obs'); } catch { /* keep the original error */ }
    throw err;
  }
  return fired;
}

/** The observations of a child, for the replay of mastery and the guardian export (names and directions only). */
export function observationsOf(db, learnerId) {
  return db.prepare('SELECT item_id AS itemId, observable, skill_id AS skillId, direction, weight, attempt_no AS attemptNo, at FROM evidence_observations WHERE learner_id=? ORDER BY at, rowid').all(learnerId);
}

/**
 * Calibration (convergent validity): for each observable, across learners who met it, the correlation between how
 * often it fired for a learner and the learner's DIRECT mastery estimate of the same skill (graded events only,
 * replayed in memory, so the observables do not leak into the comparison). Aggregate only: no learner id, no
 * per-learner value; a group under `minCohort` learners reports no correlation and is marked suppressed.
 */
export function calibrationReport(db, minCohort) {
  const rows = db.prepare('SELECT learner_id, item_id, observable, skill_id, direction, COUNT(*) fired FROM evidence_observations GROUP BY learner_id, item_id, observable').all();
  const attempts = new Map(db.prepare('SELECT learner_id, item_id, COUNT(*) n FROM evidence_attempts GROUP BY learner_id, item_id').all().map(r => [r.learner_id + '|' + r.item_id, r.n]));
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
  const fired = new Map(rows.map(r => [r.learner_id + '|' + r.item_id + '|' + r.observable, r.fired]));
  const learnersOf = new Map();
  for (const key of attempts.keys()) { const [learner, item] = key.split('|'); if (!learnersOf.has(item)) learnersOf.set(item, []); learnersOf.get(item).push(learner); }
  const groups = new Map();
  for (const r of rows) {
    const key = r.item_id + '|' + r.observable;
    if (groups.has(key)) continue;
    const g = {itemId: r.item_id, observable: r.observable, skillId: r.skill_id, direction: r.direction, xs: [], ys: []};
    for (const learner of learnersOf.get(r.item_id) || []) {
      const p = directP(learner, r.skill_id);
      if (p === null) continue; // no direct evidence for this skill: nothing to compare with
      g.xs.push((fired.get(learner + '|' + r.item_id + '|' + r.observable) || 0) / attempts.get(learner + '|' + r.item_id));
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
