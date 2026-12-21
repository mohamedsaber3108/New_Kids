// T011 (P-41): Elo ratings in the database. Updated inside the learning event's savepoint (server/engines/events.mjs).
// Items today are authored mission steps ('mission:<id>:<step>'); generator families use the same table later.
// Rules (review round 1):
// - an answer flagged by anti-gaming (T010: too_fast, tried_every_option, repeat_same_day) moves nothing;
// - the item rating moves only on the learner's first answer to that step, the same population as the p-value in
//   item-analysis.mjs (a gamed answer is not a try); a later answer (a retry) moves the learner's ratings with half weight and leaves the item;
// - one shared surprise for all the item's skills (updateShared in elo.mjs).
import {START, chooseNext, updateShared, update} from './elo.mjs';

const tablesSeen = new WeakMap();
const hasTables = db => {
  if (!tablesSeen.has(db)) tablesSeen.set(db, !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='elo_items'").get());
  return tablesSeen.get(db);
};
/** For tests that drop and recreate the tables on the same handle. */
export const forgetTables = db => tablesSeen.delete(db);

/** Half weight for a learner's answer after the first one to the same step. */
export const RETRY_WEIGHT = 0.5;

export function itemIdOf(missionId, step) { return 'mission:' + missionId + ':' + step; }

/** One answered mission step (clean event row from cleanEvent, already inserted). Returns true when ratings moved. */
export function applyEloForEvent(db, row, eventId = null) {
  if (!hasTables(db) || row.verb !== 'answered' || row.objectType !== 'mission' || !Number.isInteger(row.step) || (row.success !== 0 && row.success !== 1)) return false;
  if (row.flags) return false; // a gamed answer says nothing about ability or difficulty
  const skills = row.skillIds ? [...new Set(JSON.parse(row.skillIds))].sort() : [];
  if (!skills.length) return false;
  const earlier = (row.attemptNo || 1) > 1 || !!db.prepare("SELECT 1 FROM learning_events WHERE learner_id=? AND verb='answered' AND object_type='mission' AND object_id=? AND step=? AND flags IS NULL AND id IS NOT ? LIMIT 1").get(row.learnerId, row.objectId, row.step, eventId);
  const itemId = itemIdOf(row.objectId, row.step);
  const item = db.prepare('SELECT rating, n FROM elo_items WHERE item_id=?').get(itemId) || {rating: START, n: 0};
  const have = new Map(db.prepare('SELECT skill_id, rating, n FROM elo_learner_skills WHERE learner_id=? AND skill_id IN (' + skills.map(() => '?').join(',') + ')').all(row.learnerId, ...skills).map(r => [r.skill_id, r]));
  const learners = skills.map(id => have.get(id) || {rating: START, n: 0});
  const next = updateShared(learners, item, row.success === 1, {hinted: (row.hints || 0) > 0, learnerWeight: earlier ? RETRY_WEIGHT : 1, itemWeight: earlier ? 0 : 1});
  if (!earlier) db.prepare('INSERT INTO elo_items(item_id,rating,n) VALUES(?,?,?) ON CONFLICT(item_id) DO UPDATE SET rating=excluded.rating,n=excluded.n').run(itemId, next.item.rating, next.item.n);
  const put = db.prepare('INSERT INTO elo_learner_skills(learner_id,skill_id,rating,n) VALUES(?,?,?,?) ON CONFLICT(learner_id,skill_id) DO UPDATE SET rating=excluded.rating,n=excluded.n');
  skills.forEach((id, i) => put.run(row.learnerId, id, next.learners[i].rating, next.learners[i].n));
  return true;
}

/** A learner's rating for a skill (START when there is none). Server side only; never sent to a child. */
export function learnerRating(db, learnerId, skillId) {
  if (!hasTables(db)) return START;
  return db.prepare('SELECT rating FROM elo_learner_skills WHERE learner_id=? AND skill_id=?').get(learnerId, skillId)?.rating ?? START;
}

/**
 * T019 (P-37): one answer to a GENERATED item. Its difficulty is a number fixed by the generator, so only the learner's rating for that skill moves
 * (no row is written for the item). A hinted answer moves it half as much; a gamed answer (flags) does not move it. Returns the new rating or null.
 */
export function applyGeneratedItemElo(db, {learnerId, skillId, itemRating, correct, hinted = false}) {
  if (!hasTables(db) || !Number.isFinite(itemRating)) return null;
  const have = db.prepare('SELECT rating, n FROM elo_learner_skills WHERE learner_id=? AND skill_id=?').get(learnerId, skillId) || {rating: START, n: 0};
  const next = update(have, {rating: itemRating, n: 50}, !!correct, {hinted}).learner;
  db.prepare('INSERT INTO elo_learner_skills(learner_id,skill_id,rating,n) VALUES(?,?,?,?) ON CONFLICT(learner_id,skill_id) DO UPDATE SET rating=excluded.rating,n=excluded.n').run(learnerId, skillId, next.rating, next.n);
  return next.rating;
}

/** The next item for a learner and skill among candidate item ids, by the ZPD target. Reads only; starts nothing. */
export function nextItemFor(db, learnerId, skillId, itemIds) {
  const r = learnerRating(db, learnerId, skillId);
  const get = hasTables(db) ? db.prepare('SELECT rating FROM elo_items WHERE item_id=?') : null;
  const cands = itemIds.map(id => ({id, rating: get?.get(id)?.rating ?? START}));
  return chooseNext(r, cands);
}

/** For the guardian export (the data rights of the child): the ratings per skill, rounded. */
export function exportElo(db, learnerId) {
  return hasTables(db) ? db.prepare('SELECT skill_id AS skillId, ROUND(rating) AS rating, n AS answers FROM elo_learner_skills WHERE learner_id=? ORDER BY skill_id').all(learnerId) : [];
}
