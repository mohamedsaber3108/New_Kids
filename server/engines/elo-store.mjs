// T011 (P-41): Elo ratings in the database. Updated inside the learning event's savepoint (server/engines/events.mjs).
// Items today are authored mission steps ('mission:<id>:<step>'); generator families use the same table later.
import {update, START, chooseNext} from './elo.mjs';

const hasTables = db => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='elo_items'").get();

export function itemIdOf(missionId, step) { return 'mission:' + missionId + ':' + step; }

/** One answered mission step (clean event row from cleanEvent). Returns true when ratings moved. */
export function applyEloForEvent(db, row) {
  if (!hasTables(db) || row.verb !== 'answered' || row.objectType !== 'mission' || !Number.isInteger(row.step) || (row.success !== 0 && row.success !== 1)) return false;
  const skills = row.skillIds ? [...new Set(JSON.parse(row.skillIds))] : [];
  if (!skills.length) return false;
  const itemId = itemIdOf(row.objectId, row.step);
  const item = db.prepare('SELECT rating, n FROM elo_items WHERE item_id=?').get(itemId) || {rating: START, n: 0};
  const learners = skills.map(id => db.prepare('SELECT rating, n FROM elo_learner_skills WHERE learner_id=? AND skill_id=?').get(row.learnerId, id) || {rating: START, n: 0});
  // the item is compared with the learner's mean rating over the item's skills; each skill rating moves on its own
  const mean = {rating: learners.reduce((s, l) => s + l.rating, 0) / learners.length, n: Math.round(learners.reduce((s, l) => s + l.n, 0) / learners.length)};
  const hinted = (row.hints || 0) > 0;
  const nextItem = update(mean, item, row.success === 1, {hinted}).item;
  db.prepare('INSERT INTO elo_items(item_id,rating,n) VALUES(?,?,?) ON CONFLICT(item_id) DO UPDATE SET rating=excluded.rating,n=excluded.n').run(itemId, nextItem.rating, nextItem.n);
  skills.forEach((id, i) => {
    const next = update(learners[i], item, row.success === 1, {hinted}).learner;
    db.prepare('INSERT INTO elo_learner_skills(learner_id,skill_id,rating,n) VALUES(?,?,?,?) ON CONFLICT(learner_id,skill_id) DO UPDATE SET rating=excluded.rating,n=excluded.n').run(row.learnerId, id, next.rating, next.n);
  });
  return true;
}

/** A learner's rating for a skill (START when there is none). Server side only; never sent to a child. */
export function learnerRating(db, learnerId, skillId) {
  if (!hasTables(db)) return START;
  return db.prepare('SELECT rating FROM elo_learner_skills WHERE learner_id=? AND skill_id=?').get(learnerId, skillId)?.rating ?? START;
}

/** The next item for a learner and skill among candidate item ids, by the ZPD target. */
export function nextItemFor(db, learnerId, skillId, itemIds) {
  const r = learnerRating(db, learnerId, skillId);
  const cands = itemIds.map(id => ({id, rating: hasTables(db) ? db.prepare('SELECT rating FROM elo_items WHERE item_id=?').get(id)?.rating ?? START : START}));
  return chooseNext(r, cands);
}

/** For the guardian export (the data rights of the child): the ratings per skill, rounded. */
export function exportElo(db, learnerId) {
  return hasTables(db) ? db.prepare('SELECT skill_id AS skillId, ROUND(rating) AS rating, n AS answers FROM elo_learner_skills WHERE learner_id=? ORDER BY skill_id').all(learnerId) : [];
}
