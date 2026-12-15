// T008 (P-05): review_items reads and writes. The scheduler is server/engines/review.mjs.
import {firstCard, reviewCard, dueList, Rating, BAND_LETTER, DAILY_CAP} from './review.mjs';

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

/** Reviews a child actually did today (UTC), from the review log. A first meeting is not a review. */
export function reviewsToday(db, learnerId, now) {
  return db.prepare('SELECT COUNT(*) n FROM review_log WHERE learner_id=? AND substr(at,1,10)=?').get(learnerId, now.toISOString().slice(0, 10)).n;
}

/**
 * Records one review on a card. A review only moves the schedule when the card is due and the band's daily cap has
 * room; otherwise the activity still counts as practice but the card stays as it was ({scheduled: false, reason}).
 */
export function recordReview(db, learnerId, type, itemId, rating, now) {
  const row = getCard(db, learnerId, type, itemId);
  if (!row) return null;
  if (new Date(row.due) > now) return {scheduled: false, reason: 'not_due', due: row.due};
  const band = BAND_LETTER[db.prepare('SELECT experience_band FROM learners WHERE id=?').get(learnerId)?.experience_band] || 'D';
  if (reviewsToday(db, learnerId, now) >= (DAILY_CAP[band] ?? DAILY_CAP.D)) return {scheduled: false, reason: 'daily_cap', due: row.due};
  const next = reviewCard(row, now, rating);
  db.prepare('UPDATE review_items SET due=?,stability=?,difficulty=?,elapsed_days=?,scheduled_days=?,reps=?,lapses=?,learning_steps=?,state=?,last_review=? WHERE learner_id=? AND item_type=? AND item_id=?')
    .run(next.due, next.stability, next.difficulty, next.elapsed_days, next.scheduled_days, next.reps, next.lapses, next.learning_steps, next.state, next.last_review, learnerId, type, itemId);
  db.prepare('INSERT INTO review_log(learner_id,item_type,item_id,rating,at) VALUES(?,?,?,?,?)').run(learnerId, type, itemId, rating, now.toISOString());
  return {scheduled: true, ...next};
}

/** The binding contract ReviewScheduler (kit/14_CONTRACTS/contracts.d.ts) for skills. Server side only. */
export function reviewScheduler(db, {now = () => new Date()} = {}) {
  return {
    due(childId, at) {
      if (!hasTable(db)) return [];
      return db.prepare("SELECT item_id AS skill_id, due FROM review_items WHERE learner_id=? AND item_type='skill' AND due<=? ORDER BY due, item_id").all(childId, at.toISOString());
    },
    review(childId, skillId, grade) {
      if (![1, 2, 3, 4].includes(grade)) throw new Error('invalid_grade');
      recordReview(db, childId, 'skill', skillId, grade, now());
    },
  };
}

/**
 * What a child should review now: due cards by due date, capped by the band's daily cap minus the reviews already
 * done today (UTC). Learner-facing fields only (type, id, due); no stability or difficulty numbers.
 */
export function dueForLearner(db, learnerId, now) {
  if (!hasTable(db)) return {band: 'D', cap: 0, doneToday: 0, total: 0, items: []};
  const band = BAND_LETTER[db.prepare('SELECT experience_band FROM learners WHERE id=?').get(learnerId)?.experience_band] || 'D';
  const rows = db.prepare('SELECT item_type,item_id,due FROM review_items WHERE learner_id=?').all(learnerId);
  const doneToday = reviewsToday(db, learnerId, now);
  const list = dueList(rows, now, band);
  const room = Math.max(0, list.cap - doneToday);
  return {band, cap: list.cap, doneToday, total: list.total, items: list.items.slice(0, room).map(r => ({type: r.item_type, id: r.item_id, due: r.due}))};
}

/** Skill ids whose review is due now (for NEEDS_REVIEW in the mastery view). */
export function dueSkillIds(db, learnerId, now) {
  if (!hasTable(db)) return new Set();
  // only cards in the FSRS review state (state 2): a card is there after its first rating, so this never fires
  // minutes after a card is made
  return new Set(db.prepare("SELECT item_id FROM review_items WHERE learner_id=? AND item_type='skill' AND state=2 AND due<=?").all(learnerId, now.toISOString()).map(r => r.item_id));
}

/** For the guardian export: the cards as item, due date and counts. */
export function exportReviews(db, learnerId) {
  if (!hasTable(db)) return [];
  return db.prepare(`SELECT r.item_type AS type, r.item_id AS id, r.due, r.reps, r.lapses, r.last_review AS lastReview,
    (SELECT COUNT(*) FROM review_log l WHERE l.learner_id=r.learner_id AND l.item_type=r.item_type AND l.item_id=r.item_id) AS reviews
    FROM review_items r WHERE r.learner_id=? ORDER BY r.item_type, r.item_id`).all(learnerId);
}

/** Migration 14: cards for skills that were already NEARLY_MASTERED or MASTERED before the table existed. */
export function backfillSkillCards(db, now = new Date()) {
  let made = 0;
  for (const r of db.prepare("SELECT learner_id, skill_id, state, last_at FROM skill_mastery WHERE state IN ('NEARLY_MASTERED','MASTERED','NEEDS_REVIEW')").all()) {
    if (ensureSkillCard(db, r.learner_id, r.skill_id, r.state === 'NEEDS_REVIEW' ? 'MASTERED' : r.state, r.last_at ? new Date(r.last_at) : now)) made++;
  }
  return made;
}
