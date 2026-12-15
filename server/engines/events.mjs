// T002 (P-02): the unified learning event store (blueprint 10.2).
// One row per learner action, written next to the existing evidence tables (dual-write).
// Rules: the verb and object type come from fixed lists; every other field is a reference, a number or
// a short identifier. No free text from a child is accepted or stored, so a message, a title or an
// answer can never end up here. Callers must pass ids the server made or checked against a catalogue.

import {applyMasteryForEvent} from './mastery-store.mjs';
import {applyEloForEvent} from './elo-store.mjs';

// T010: anti-gaming flags an event may carry (codes from this list only; no text).
export const EVENT_FLAGS = Object.freeze(['too_fast', 'tried_every_option', 'repeat_same_day']);

export const VERBS = Object.freeze(['started', 'answered', 'hinted', 'completed', 'reviewed', 'created', 'reflected', 'abandoned', 'asked_companion', 'unlocked']);
// The object types live here, not in a database CHECK, so a new type needs no table rebuild.
export const OBJECT_TYPES = Object.freeze(['mission', 'session', 'activity', 'hint', 'project', 'project_update', 'project_note', 'companion', 'placement']);
// Only these verbs describe an item the child worked on, so only they can be "independent".
const WORK_VERBS = new Set(['answered', 'completed']);

const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/;
const SKILL = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$/;
const BANDS = new Set(['explorer', 'maker', 'inventor', 'pioneer']);

export class EventError extends Error {
  constructor(code) { super(code); this.name = 'EventError'; this.code = code; }
}

const int = (value, code, { min = 0, max = 1e9 } = {}) => {
  if (value === undefined || value === null) return null;
  if (!Number.isInteger(value) || value < min || value > max) throw new EventError(code);
  return value;
};
const num = (value, code) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1e6) throw new EventError(code);
  return value;
};

/** One rule for "success" on a scored item: the full score, and a total above zero. */
export const fullScore = (score, total) => (Number.isFinite(total) && total > 0 && score === total ? 1 : 0);

/** Validate one event. Returns the clean row values or throws EventError. Never returns free text. */
export function cleanEvent(evt) {
  if (!evt || typeof evt !== 'object') throw new EventError('event_required');
  if (!VERBS.includes(evt.verb)) throw new EventError('invalid_verb');
  if (!OBJECT_TYPES.includes(evt.objectType)) throw new EventError('invalid_object_type');
  if (typeof evt.learnerId !== 'string' || !ID.test(evt.learnerId)) throw new EventError('invalid_learner');
  if (typeof evt.objectId !== 'string' || !ID.test(evt.objectId)) throw new EventError('invalid_object_id');
  if (typeof evt.dedupeKey !== 'string' || !ID.test(evt.dedupeKey)) throw new EventError('invalid_dedupe_key');
  for (const key of ['sessionId', 'source', 'contentVersion']) {
    if (evt[key] !== undefined && evt[key] !== null && !(typeof evt[key] === 'string' && ID.test(evt[key]))) throw new EventError('invalid_' + key);
  }
  const skills = evt.skillIds ?? [];
  if (!Array.isArray(skills) || skills.length > 8 || skills.some((s) => typeof s !== 'string' || !SKILL.test(s))) throw new EventError('invalid_skill_ids');
  if (evt.band !== undefined && evt.band !== null && !BANDS.has(evt.band)) throw new EventError('invalid_band');
  if (evt.success !== undefined && evt.success !== null && evt.success !== 0 && evt.success !== 1) throw new EventError('invalid_success');
  const hints = int(evt.hintsUsed, 'invalid_hints_used', { max: 1000 }) ?? 0;
  // Independent means: the child finished this item with no hint (blueprint 10.2). It defaults to 1 only for
  // answered and completed events with no hint. A claim of independence together with a hint is refused.
  let independent;
  if (evt.independent === undefined || evt.independent === null) independent = WORK_VERBS.has(evt.verb) && hints === 0 ? 1 : 0;
  else if (evt.independent === true || evt.independent === 1) independent = 1;
  else if (evt.independent === false || evt.independent === 0) independent = 0;
  else throw new EventError('invalid_independent');
  if (independent === 1 && hints > 0) throw new EventError('independent_with_hint');
  const flags = evt.flags ?? [];
  if (!Array.isArray(flags) || flags.length > EVENT_FLAGS.length || flags.some(f => !EVENT_FLAGS.includes(f)) || new Set(flags).size !== flags.length) throw new EventError('invalid_flags');
  return {
    verb: evt.verb, objectType: evt.objectType, objectId: evt.objectId, learnerId: evt.learnerId,
    skillIds: skills.length ? JSON.stringify(skills) : null,
    score: num(evt.score, 'invalid_score'), total: num(evt.total, 'invalid_total'),
    success: evt.success ?? null, hints, durationMs: int(evt.durationMs, 'invalid_duration', { max: 864e5 }),
    attemptNo: int(evt.attemptNo, 'invalid_attempt_no', { min: 1, max: 1e6 }),
    step: int(evt.step, 'invalid_step', { max: 1e4 }), independent,
    band: evt.band ?? null, contentVersion: evt.contentVersion ?? null, sessionId: evt.sessionId ?? null,
    source: evt.source ?? null, dedupeKey: evt.dedupeKey,
    flags: flags.length ? JSON.stringify([...flags].sort()) : null,
  };
}

/**
 * Record one event. Safe to call twice for the same action: the second call finds the same
 * (learner, dedupe key) and changes nothing. Returns { id, duplicate }. A bad event throws; a
 * database check failure also throws (nothing is hidden by an "ignore").
 */
export function recordEvent(db, evt, { id = () => crypto.randomUUID(), now = () => new Date().toISOString() } = {}) {
  const row = cleanEvent(evt);
  const find = () => db.prepare('SELECT id FROM learning_events WHERE learner_id=? AND dedupe_key=?').get(row.learnerId, row.dedupeKey);
  const before = find();
  if (before) return { id: before.id, duplicate: true };
  const eventId = id();
  const at = now();
  // T006: the event and the skill mastery it changes are one transaction (a savepoint, so this also works when the
  // caller already holds a transaction). A duplicate event changes neither.
  const sp = 'le_' + eventId.replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
  db.exec('SAVEPOINT ' + sp);
  try {
    db.prepare(`INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,skill_ids,score,total,success,hints_used,duration_ms,attempt_no,step,independent,band,content_version,session_id,source,dedupe_key,flags)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      eventId, row.learnerId, at, row.verb, row.objectType, row.objectId, row.skillIds, row.score, row.total, row.success,
      row.hints, row.durationMs, row.attemptNo, row.step, row.independent, row.band, row.contentVersion, row.sessionId, row.source, row.dedupeKey, row.flags);
    applyMasteryForEvent(db, row, at);
    applyEloForEvent(db, row, eventId); // T011: Elo ratings move in the same savepoint
    db.exec('RELEASE ' + sp);
  } catch (err) {
    try { db.exec('ROLLBACK TO ' + sp); db.exec('RELEASE ' + sp); } catch { /* keep the original error below */ }
    const raced = /UNIQUE constraint failed/.test(String(err?.message)) ? find() : null;
    if (raced) return { id: raced.id, duplicate: true };
    throw err;
  }
  return { id: eventId, duplicate: false };
}

/** The learner's events for the guardian export. Reference fields only. */
export function exportEvents(db, learnerId) {
  return db.prepare('SELECT at,verb,object_type AS objectType,object_id AS objectId,skill_ids AS skillIds,score,total,success,hints_used AS hintsUsed,duration_ms AS durationMs,attempt_no AS attemptNo,step,independent,band,content_version AS contentVersion,session_id AS sessionId,source,flags FROM learning_events WHERE learner_id=? ORDER BY at,id').all(learnerId)
    .map((r) => ({ ...r, skillIds: r.skillIds ? JSON.parse(r.skillIds) : [], flags: r.flags ? JSON.parse(r.flags) : [] }));
}

/**
 * The shape of kit/14_CONTRACTS/contracts.d.ts LearningEvent, built from a stored row, so the engines of
 * later tasks (mastery, review, difficulty) can read the store through the binding contract.
 * The contract's `type` is derived from the verb and object type; `payload_hash` is not stored (null).
 * Rows with no matching contract type (a session start, a companion ask, a placement) return null.
 */
export function toContractEvent(row) {
  let type = null;
  if (row.verb === 'hinted') type = 'hint';
  else if (row.verb === 'reflected') type = 'reflect';
  else if (row.verb === 'answered') type = 'attempt';
  else if (row.verb === 'completed' && row.object_type === 'activity') type = 'attempt';
  else if (row.verb === 'completed' && row.object_type === 'mission') type = 'complete';
  else if (row.verb === 'created' && (row.object_type === 'project' || row.object_type === 'project_update')) type = 'submit';
  if (!type) return null; // started, asked_companion, placement and the like have no contract type; callers skip them
  return {
    id: row.id, child_id: row.learner_id, ts: row.at, type,
    mission_id: row.object_type === 'mission' ? row.object_id : undefined,
    step: row.step ?? undefined,
    activity_type: row.object_type === 'activity' ? row.source ?? undefined : undefined,
    skill_ids: row.skill_ids ? JSON.parse(row.skill_ids) : [],
    correct: row.success === null || row.success === undefined ? undefined : row.success === 1,
    independent: row.independent === 1, hints_used: row.hints_used,
    duration_ms: row.duration_ms ?? undefined, payload_hash: undefined,
  };
}

/**
 * Aggregate counts for the admin summary. A row is shown only when at least `minimumLearners` different
 * children are behind it (the same privacy threshold as the retention cohorts). No totals are returned:
 * a total minus the shown groups would give the size of a hidden group. `suppressed` only says that
 * something was hidden. No learner id, object id or text is returned.
 */
export function eventsSummary(db, minimumLearners) {
  const groups = db.prepare("SELECT verb,object_type AS objectType,count(*) AS events,count(DISTINCT learner_id) AS learners,sum(CASE WHEN independent=1 THEN 1 ELSE 0 END) AS independentEvents FROM learning_events GROUP BY verb,object_type ORDER BY verb,object_type").all();
  return {
    minimumLearners,
    groups: groups.filter((g) => g.learners >= minimumLearners).map((g) => ({ verb: g.verb, objectType: g.objectType, events: g.events, learners: g.learners, independentEvents: g.independentEvents })),
    suppressed: groups.some((g) => g.learners < minimumLearners),
  };
}
