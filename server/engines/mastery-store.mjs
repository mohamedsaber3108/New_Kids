// T006 (P-04): reads and writes skill_mastery. The pure rules are in mastery-skill.mjs.
// applyMasteryForEvent() is called by recordEvent() inside the same transaction as the event insert,
// so an event and its mastery change are written together or not at all.
import {applyEvent, applyObservation, emptyRecord, isEvidence, confidenceBand, stateOf, toContract} from './mastery-skill.mjs';
import {ensureSkillCard} from './review-store.mjs';

const parse = (text, fallback) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v : fallback; } catch { return fallback; } };

function rowToRecord(row) {
  if (!row) return emptyRecord();
  return {pKnown: row.p_known, evidenceCount: row.evidence_count, evidenceWeight: row.evidence_weight, independentDays: parse(row.independent_days, []), kinds: parse(row.kinds, []), successKinds: parse(row.success_kinds, []), everMastered: !!row.ever_mastered, lastAt: row.last_at, state: row.state};
}

/** One skill record of a child (an empty record when there is none). */
export function readRecord(db, learnerId, skillId) {
  return rowToRecord(db.prepare('SELECT * FROM skill_mastery WHERE learner_id=? AND skill_id=?').get(learnerId, skillId));
}

/** Writes one skill record (insert or update). */
export function writeRecord(db, learnerId, skillId, r, at) {
  db.prepare(`INSERT INTO skill_mastery(learner_id,skill_id,p_known,evidence_count,evidence_weight,independent_days,kinds,success_kinds,state,ever_mastered,last_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(learner_id,skill_id) DO UPDATE SET p_known=excluded.p_known,evidence_count=excluded.evidence_count,evidence_weight=excluded.evidence_weight,
      independent_days=excluded.independent_days,kinds=excluded.kinds,success_kinds=excluded.success_kinds,state=excluded.state,ever_mastered=excluded.ever_mastered,last_at=excluded.last_at,updated_at=excluded.updated_at`)
    .run(learnerId, skillId, r.pKnown, r.evidenceCount, r.evidenceWeight, JSON.stringify(r.independentDays), JSON.stringify(r.kinds), JSON.stringify(r.successKinds), r.state, r.everMastered ? 1 : 0, r.lastAt, at);
}

/** Apply one stored event (clean row values from cleanEvent plus its time) to every skill it names. Returns the skills changed. */
export function applyMasteryForEvent(db, row, at) {
  const evt = {verb: row.verb, objectType: row.objectType, success: row.success, hintsUsed: row.hints, independent: row.independent, source: row.source, sessionId: row.sessionId, at, skillIds: row.skillIds ? JSON.parse(row.skillIds) : []};
  if (!isEvidence(evt)) return [];
  const read = db.prepare('SELECT * FROM skill_mastery WHERE learner_id=? AND skill_id=?');
  const write = db.prepare(`INSERT INTO skill_mastery(learner_id,skill_id,p_known,evidence_count,evidence_weight,independent_days,kinds,success_kinds,state,ever_mastered,last_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(learner_id,skill_id) DO UPDATE SET p_known=excluded.p_known,evidence_count=excluded.evidence_count,evidence_weight=excluded.evidence_weight,
      independent_days=excluded.independent_days,kinds=excluded.kinds,success_kinds=excluded.success_kinds,state=excluded.state,ever_mastered=excluded.ever_mastered,last_at=excluded.last_at,updated_at=excluded.updated_at`);
  const changed = [];
  for (const skillId of new Set(evt.skillIds)) {
    const next = applyEvent(rowToRecord(read.get(row.learnerId, skillId)), evt);
    write.run(row.learnerId, skillId, next.pKnown, next.evidenceCount, next.evidenceWeight, JSON.stringify(next.independentDays), JSON.stringify(next.kinds), JSON.stringify(next.successKinds), next.state, next.everMastered ? 1 : 0, next.lastAt, at);
    // T008: a skill that reaches NEARLY_MASTERED gets a review card (graded evidence only; a hint never gets here)
    ensureSkillCard(db, row.learnerId, skillId, next.state, new Date(at));
    changed.push(skillId);
  }
  return changed;
}

/** All mastery records of a child, keyed by skill id. Server side only. */
export function masteryRecords(db, learnerId) {
  const out = {};
  for (const row of db.prepare('SELECT * FROM skill_mastery WHERE learner_id=?').all(learnerId)) out[row.skill_id] = rowToRecord(row);
  return out;
}

/** What a learner may see: the state word. No number. */
export function learnerView(record) {
  return record ? {state: record.state || stateOf(record)} : {state: 'NOT_STARTED'};
}

/** What a guardian may see: the state word and a rounded confidence band (low, medium, high). No number. */
export function guardianView(record) {
  return record ? {state: record.state || stateOf(record), confidence: confidenceBand(record)} : {state: 'NOT_STARTED', confidence: null};
}

/** For the guardian export: what the server holds about the child's skills, as words and counts. The probability is
 * kept server side (a guardian is shown a band everywhere else too). */
export function exportMastery(db, learnerId) {
  return db.prepare('SELECT * FROM skill_mastery WHERE learner_id=? ORDER BY skill_id').all(learnerId).map(row => {
    const r = rowToRecord(row);
    return {skillId: row.skill_id, state: row.state, confidence: confidenceBand(r), evidenceCount: row.evidence_count, independentDays: r.independentDays.length, evidenceKinds: r.kinds, lastAt: row.last_at};
  });
}

/**
 * Replays a child's stored events in order (at, then id) into skill_mastery. Used by migration 12 so children who
 * already have events get their mastery, and usable later if the rules change. Deterministic: same events, same rows.
 */
export function rebuildMastery(db, learnerId = null) {
  const learners = learnerId ? [learnerId] : db.prepare('SELECT DISTINCT learner_id AS id FROM learning_events').all().map(r => r.id);
  let applied = 0;
  // T007: stealth-assessment observables are replayed with the events, in time order (an event before an
  // observation at the same time, because the observation is computed from that attempt's events).
  const hasObservations = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='evidence_observations'").get();
  for (const id of learners) {
    db.prepare('DELETE FROM skill_mastery WHERE learner_id=?').run(id);
    const rows = db.prepare("SELECT * FROM learning_events WHERE learner_id=? AND verb IN ('answered','completed') ORDER BY at, id").all(id).map(e => ({at: e.at, order: 0, e}));
    const obs = hasObservations ? db.prepare('SELECT * FROM evidence_observations WHERE learner_id=? ORDER BY at, rowid').all(id).map(o => ({at: o.at, order: 1, o})) : [];
    const timeline = [...rows, ...obs].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.order - b.order));
    for (const item of timeline) {
      if (item.e) {
        const e = item.e;
        applied += applyMasteryForEvent(db, {learnerId: e.learner_id, verb: e.verb, objectType: e.object_type, success: e.success, hints: e.hints_used, independent: e.independent, source: e.source, sessionId: e.session_id, skillIds: e.skill_ids}, e.at).length ? 1 : 0;
      } else {
        const o = item.o;
        const current = masteryRecords(db, id)[o.skill_id] || emptyRecord();
        writeRecord(db, id, o.skill_id, applyObservation(current, {positive: o.direction === '+', weight: o.weight, at: o.at, pGuess: o.p_guess}), o.at);
        applied += 1;
      }
    }
  }
  return {learners: learners.length, events: applied};
}

/** The binding contract MasteryEngine (kit/14_CONTRACTS/contracts.d.ts) over this store. Server side only. */
export function masteryEngine(db) {
  return {
    update(childId, e) {
      const row = {learnerId: childId, verb: e.type === 'complete' ? 'completed' : 'answered', objectType: e.mission_id ? 'mission' : 'activity', success: e.correct === true ? 1 : e.correct === false ? 0 : null, hints: e.hints_used || 0, independent: e.independent ? 1 : 0, source: e.activity_type || null, sessionId: null, skillIds: JSON.stringify(e.skill_ids || [])};
      const changed = applyMasteryForEvent(db, row, e.ts);
      const records = masteryRecords(db, childId);
      return changed.map(id => toContract(id, records[id]));
    },
    get(childId, skillId) { return toContract(skillId, masteryRecords(db, childId)[skillId] || emptyRecord()); },
  };
}
