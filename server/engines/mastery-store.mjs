// T006 (P-04): reads and writes skill_mastery. The pure rules are in mastery-skill.mjs.
// applyMasteryForEvent() is called by recordEvent() inside the same transaction as the event insert,
// so an event and its mastery change are written together or not at all.
import {applyEvent, emptyRecord, isEvidence, confidenceBand, stateOf} from './mastery-skill.mjs';

const parse = (text, fallback) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v : fallback; } catch { return fallback; } };

function rowToRecord(row) {
  if (!row) return emptyRecord();
  return {pKnown: row.p_known, evidenceCount: row.evidence_count, evidenceWeight: row.evidence_weight, independentDays: parse(row.independent_days, []), kinds: parse(row.kinds, []), everMastered: !!row.ever_mastered, lastAt: row.last_at, state: row.state};
}

/** Apply one stored event (clean row values from cleanEvent plus its time) to every skill it names. Returns the skills changed. */
export function applyMasteryForEvent(db, row, at) {
  const evt = {verb: row.verb, objectType: row.objectType, success: row.success, hintsUsed: row.hints, independent: row.independent, source: row.source, at, skillIds: row.skillIds ? JSON.parse(row.skillIds) : []};
  if (!isEvidence(evt)) return [];
  const read = db.prepare('SELECT * FROM skill_mastery WHERE learner_id=? AND skill_id=?');
  const write = db.prepare(`INSERT INTO skill_mastery(learner_id,skill_id,p_known,evidence_count,evidence_weight,independent_days,kinds,state,ever_mastered,last_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(learner_id,skill_id) DO UPDATE SET p_known=excluded.p_known,evidence_count=excluded.evidence_count,evidence_weight=excluded.evidence_weight,
      independent_days=excluded.independent_days,kinds=excluded.kinds,state=excluded.state,ever_mastered=excluded.ever_mastered,last_at=excluded.last_at,updated_at=excluded.updated_at`);
  const changed = [];
  for (const skillId of new Set(evt.skillIds)) {
    const next = applyEvent(rowToRecord(read.get(row.learnerId, skillId)), evt);
    write.run(row.learnerId, skillId, next.pKnown, next.evidenceCount, next.evidenceWeight, JSON.stringify(next.independentDays), JSON.stringify(next.kinds), next.state, next.everMastered ? 1 : 0, next.lastAt, at);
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
