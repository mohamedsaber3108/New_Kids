// T008 (P-05): review_items reads and writes. The scheduler is server/engines/review.mjs.
import {firstCard, reviewCard, dueList, Rating, BAND_LETTER} from './review.mjs';

const hasTable = db => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='review_items'").get();

function insertCard(db, learnerId, type, itemId, card, now) {
  db.prepare(`INSERT OR IGNORE INTO review_items(learner_id,item_type,item_id,due,stability,difficulty,elapsed_days,scheduled_days,reps,lapses,learning_steps,state,last_review,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(learnerId, type, itemId, card.due, card.stability, card.difficulty, card.elapsed_days, card.scheduled_days, card.reps, card.lapses, card.learning_steps, card.state, card.last_review, now.toISOString());
}

/** Creates a skill card the first time a skill reaches NEARLY_MASTERED (or MASTERED). Returns true when one was made. */
export function ensureSkillCard(db, learnerId, skillId, state, now) {
  if (!hasTable(db) || !['NEARLY_MASTERED', 'MASTERED'].includes(state)) return false;
  if (db.prepare("SELECT 1 FROM review_items WHERE learner_id=? AND item_type='skill' AND item_id=?").get(learnerId, skillId)) return false;
  insertCard(db, learnerId, 'skill', skillId, firstCard(now, Rating.Good), now);
  return true;
}

/** Creates a word card for each word met for the first time; the first answer is the first rating. */
export function ensureWordCards(db, learnerId, words, now) {
  if (!hasTable(db)) return 0;
  let made = 0;
  for (const {word, correct} of words) {
    if (db.prepare("SELECT 1 FROM review_items WHERE learner_id=? AND item_type='word' AND item_id=?").get(learnerId, word)) continue;
    insertCard(db, learnerId, 'word', word, firstCard(now, correct ? Rating.Good : Rating.Again), now);
    made++;
  }
  return made;
}

/** One card of a child, or null. */
export function getCard(db, learnerId, type, itemId) {
  return hasTable(db) ? db.prepare('SELECT * FROM review_items WHERE learner_id=? AND item_type=? AND item_id=?').get(learnerId, type, itemId) || null : null;
}

/** Records one review on a card and returns the new due date. */
export function recordReview(db, learnerId, type, itemId, rating, now) {
  const row = getCard(db, learnerId, type, itemId);
  if (!row) return null;
  const next = reviewCard(row, now, rating);
  db.prepare('UPDATE review_items SET due=?,stability=?,difficulty=?,elapsed_days=?,scheduled_days=?,reps=?,lapses=?,learning_steps=?,state=?,last_review=? WHERE learner_id=? AND item_type=? AND item_id=?')
    .run(next.due, next.stability, next.difficulty, next.elapsed_days, next.scheduled_days, next.reps, next.lapses, next.learning_steps, next.state, next.last_review, learnerId, type, itemId);
  return next;
}

/**
 * What a child should review now: due cards by due date, capped by the band's daily cap minus the reviews already
 * done today (UTC). Learner-facing fields only (type, id, due); no stability or difficulty numbers.
 */
export function dueForLearner(db, learnerId, now) {
  if (!hasTable(db)) return {band: 'D', cap: 0, doneToday: 0, total: 0, items: []};
  const band = BAND_LETTER[db.prepare('SELECT experience_band FROM learners WHERE id=?').get(learnerId)?.experience_band] || 'D';
  const rows = db.prepare('SELECT item_type,item_id,due,last_review FROM review_items WHERE learner_id=?').all(learnerId);
  const today = now.toISOString().slice(0, 10);
  const doneToday = rows.filter(r => r.last_review && r.last_review.slice(0, 10) === today && r.last_review.slice(0, 10) !== null).length;
  const list = dueList(rows, now, band);
  const room = Math.max(0, list.cap - doneToday);
  return {band, cap: list.cap, doneToday, total: list.total, items: list.items.slice(0, room).map(r => ({type: r.item_type, id: r.item_id, due: r.due}))};
}

/** Skill ids whose review is due now (for NEEDS_REVIEW in the mastery view). */
export function dueSkillIds(db, learnerId, now) {
  if (!hasTable(db)) return new Set();
  return new Set(db.prepare("SELECT item_id FROM review_items WHERE learner_id=? AND item_type='skill' AND due<=?").all(learnerId, now.toISOString()).map(r => r.item_id));
}

/** For the guardian export: the cards as item, due date and counts. */
export function exportReviews(db, learnerId) {
  return hasTable(db) ? db.prepare('SELECT item_type AS type,item_id AS id,due,reps,lapses,last_review AS lastReview FROM review_items WHERE learner_id=? ORDER BY item_type,item_id').all(learnerId) : [];
}
