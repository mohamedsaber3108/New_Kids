// T008 (P-05): spaced review with FSRS (blueprint 10.4), using ts-fsrs (MIT, FSRS-6).
// Cards are created when a skill reaches NEARLY_MASTERED and for each English word a child meets in a vocabulary
// activity. The rating comes from the scored answer: wrong = Again, right with a hint = Hard, right = Good,
// right and fast (under the band's time) = Easy. Deterministic: fuzz is off and the clock is passed in.
import {fsrs, generatorParameters, createEmptyCard, Rating} from 'ts-fsrs';

// Short-term (minute) learning steps are off: a child's first meeting is followed by a review days later, not
// minutes later, and a card is in the review state after its first rating.
const scheduler = fsrs(generatorParameters({enable_fuzz: false, enable_short_term: false}));

/** Reviews a child may get in one day, per band (blueprint 10.4: A 5, B 8, C 12, D 20). */
export const DAILY_CAP = Object.freeze({A: 5, B: 8, C: 12, D: 20});
/** "Fast" per band, in milliseconds (an agent decision, see the T008 plan): younger children get more time. */
export const FAST_MS = Object.freeze({A: 8000, B: 6000, C: 5000, D: 4000});
/** T001 stores the band as a word; the kit uses letters. */
export const BAND_LETTER = Object.freeze({explorer: 'A', maker: 'B', inventor: 'C', pioneer: 'D'});
export const ITEM_TYPES = Object.freeze(['skill', 'word']);

/** The FSRS rating for one scored review. */
/** Shorter than this is not a real answer time (a forged or broken value): it is ignored and the rating stays Good. */
export const MIN_ANSWER_MS = 1000;

/**
 * The FSRS rating for one scored review. Easy is a scheduling hint only: it is never shown to the child and no copy
 * praises speed (copy_lexicon rule). Without a believable time the rating is Good.
 */
export function ratingFor({correct, hintsUsed = 0, durationMs = null, band = 'D'}) {
  if (!correct) return Rating.Again;
  if (hintsUsed > 0) return Rating.Hard;
  if (Number.isFinite(durationMs) && durationMs >= MIN_ANSWER_MS && durationMs < (FAST_MS[band] ?? FAST_MS.D)) return Rating.Easy;
  return Rating.Good;
}

const toRow = card => ({due: card.due.toISOString(), stability: card.stability, difficulty: card.difficulty, elapsed_days: card.elapsed_days, scheduled_days: card.scheduled_days, reps: card.reps, lapses: card.lapses, learning_steps: card.learning_steps ?? 0, state: card.state, last_review: card.last_review ? card.last_review.toISOString() : null});
const fromRow = row => ({due: new Date(row.due), stability: row.stability, difficulty: row.difficulty, elapsed_days: row.elapsed_days, scheduled_days: row.scheduled_days, reps: row.reps, lapses: row.lapses, learning_steps: row.learning_steps, state: row.state, last_review: row.last_review ? new Date(row.last_review) : undefined});

/** A new card, reviewed once at `now` with `rating` (its first meeting). Returns the stored fields. */
export function firstCard(now, rating) {
  return toRow(scheduler.next(createEmptyCard(now), now, rating).card);
}

/** The next card after one review. `row` is the stored card. Pure. */
export function reviewCard(row, now, rating) {
  return toRow(scheduler.next(fromRow(row), now, rating).card);
}

/** Due cards first by due date, then by type and id (stable), at most the band's cap. */
export function dueList(rows, now, band) {
  const cap = DAILY_CAP[band] ?? DAILY_CAP.D;
  const due = rows.filter(r => new Date(r.due) <= now).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : (a.item_type + a.item_id).localeCompare(b.item_type + b.item_id)));
  return {cap, total: due.length, items: due.slice(0, cap)};
}

export {Rating};
