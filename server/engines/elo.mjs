// T011 (P-41), engine E07: adaptive difficulty with Elo. A learner has a rating per skill; an item (an authored
// mission step, or later a generator family) has a rating. After each answer both move toward the result.
// The K-factor decays with the number of answers, so new ratings move fast and settled ones slowly. An answer after
// a hint moves both with half weight. Pure functions: no clock, no randomness.

export const START = 1000;
export const SCALE = 400;
/** Ratings stay inside this range, so a long run of one result cannot drift without end. */
export const RANGE = Object.freeze({min: 400, max: 2000});
const clamp = r => Math.min(RANGE.max, Math.max(RANGE.min, r));
/** K for a rating with n earlier answers: 40 at the start, falling toward 10. */
export const K = Object.freeze({start: 40, floor: 10, halfLife: 10});
/** The success rate the next item should give (ZPD). */
export const TARGET = Object.freeze({low: 0.7, high: 0.85});

export const kFactor = n => K.floor + (K.start - K.floor) / (1 + Math.max(0, n) / K.halfLife);

/** Chance that a learner of rating `learner` answers an item of rating `item` right. */
export const expected = (learner, item) => 1 / (1 + 10 ** ((item - learner) / SCALE));

/**
 * One answer. learner and item are {rating, n}; correct is the result; hinted halves the step for both.
 * Returns the two new {rating, n}.
 */
export function update(learner, item, correct, {hinted = false} = {}) {
  const l = {rating: Number.isFinite(learner?.rating) ? learner.rating : START, n: learner?.n || 0};
  const it = {rating: Number.isFinite(item?.rating) ? item.rating : START, n: item?.n || 0};
  const e = expected(l.rating, it.rating);
  const s = correct ? 1 : 0;
  const w = hinted ? 0.5 : 1;
  return {
    learner: {rating: clamp(l.rating + w * kFactor(l.n) * (s - e)), n: l.n + 1},
    item: {rating: clamp(it.rating - w * kFactor(it.n) * (s - e)), n: it.n + 1},
  };
}

/**
 * One answer to an item that teaches several skills. The item meets the learner's mean rating over those skills;
 * one shared surprise (result minus the expected score at the mean) moves the item once and every skill once, each
 * by its own K. With one skill this equals update(). `itemWeight` 0 leaves the item as it is (a retry).
 */
export function updateShared(learners, item, correct, {hinted = false, learnerWeight = 1, itemWeight = 1} = {}) {
  const ls = learners.map(x => ({rating: Number.isFinite(x?.rating) ? x.rating : START, n: x?.n || 0}));
  const it = {rating: Number.isFinite(item?.rating) ? item.rating : START, n: item?.n || 0};
  const mean = ls.reduce((s, x) => s + x.rating, 0) / ls.length;
  const surprise = (correct ? 1 : 0) - expected(mean, it.rating);
  const w = hinted ? 0.5 : 1;
  return {
    learners: ls.map(x => ({rating: clamp(x.rating + learnerWeight * w * kFactor(x.n) * surprise), n: x.n + 1})),
    item: itemWeight ? {rating: clamp(it.rating - itemWeight * w * kFactor(it.n) * surprise), n: it.n + 1} : it,
  };
}

/** The item rating that gives the learner the middle of the target band (77.5 %). */
export const targetItemRating = learner => learner + SCALE * Math.log10(1 / ((TARGET.low + TARGET.high) / 2) - 1);

/**
 * The next difficulty: among candidates [{id, rating}], those whose expected success is inside the target band,
 * nearest to its middle first; when none is inside, the nearest overall. Ties by id. Returns null for no candidates.
 */
export function chooseNext(learnerRating, candidates) {
  if (!candidates?.length) return null;
  const mid = (TARGET.low + TARGET.high) / 2;
  return [...candidates]
    .map(c => ({...c, p: expected(learnerRating, c.rating)}))
    .sort((a, b) => {
      const ia = a.p >= TARGET.low && a.p <= TARGET.high, ib = b.p >= TARGET.low && b.p <= TARGET.high;
      return (ib - ia) || (Math.abs(a.p - mid) - Math.abs(b.p - mid)) || String(a.id).localeCompare(String(b.id));
    })[0];
}
