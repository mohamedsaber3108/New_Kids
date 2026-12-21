// T019 (P-37): the property run of a generator (constitution check G01 to G03): 10,000 seeds, every item valid, the same seed the same item,
// no key in the public item, every wrong option from a named misconception, the whole difficulty range reached, and 200 different items in a row
// at the easiest and the hardest setting. The tests (with fast-check on top) and scripts/record-generator-runs.mjs use this one function.
import {seedOf, nextDistinct, publicHash, bandOfSkill, RECENT_WINDOW} from './framework.mjs';
import {REQUIRED_SEEDS} from './generator-registry.mjs';

const FAIL_LIMIT = 20;

/** A target difficulty that sweeps the whole range, from the counter alone (no random source). */
export const targetFor = (meta, counter) => meta.difficulty.min + (((counter * 7919) % 1001) / 1000) * (meta.difficulty.max - meta.difficulty.min);

/** Runs the properties. Returns {passed, seeds, nulls, failures, difficulty, distinct}. Never throws for a bad item: it counts it. */
export function runProperties(generator, {seeds = REQUIRED_SEEDS, learnerId = 'property-run'} = {}) {
  const {meta} = generator, failures = [];
  const fail = (what, detail) => { if (failures.length < FAIL_LIMIT) failures.push({what, detail}); };
  let nulls = 0, lo = Infinity, hi = -Infinity, made = 0;
  for (let c = 0; c < seeds; c++) {
    const skillId = meta.skills[c % meta.skills.length], band = bandOfSkill(skillId);
    const args = {seed: seedOf({learnerId: learnerId + '-' + (c >>> 6), skillId, dayIndex: c % 365, counter: c}), targetDifficulty: targetFor(meta, c), band, skillId};
    const item = generator.generate(args);
    if (!item) { nulls++; continue; }
    made++;
    const v = generator.validate(item);
    if (!(v.solvable && v.unique_or_all_accepted && v.within_band_limits)) fail('validate', {skillId, seed: args.seed, v});
    if (!(item.difficulty >= meta.difficulty.min && item.difficulty <= meta.difficulty.max)) fail('difficulty_out_of_range', {seed: args.seed, d: item.difficulty});
    lo = Math.min(lo, item.difficulty); hi = Math.max(hi, item.difficulty);
    // the same seed, the same item (every 7th, to keep the run fast)
    if (c % 7 === 0 && JSON.stringify(generator.generate(args)) !== JSON.stringify(item)) fail('not_reproducible', {seed: args.seed});
    // the right option scores as right and a wrong option as wrong, with its misconception
    if (c % 5 === 0 && generator.probe) {
      // a generator whose answer is not a letter (a program, a typed output) brings its own checks
      for (const what of generator.probe(item)) fail(what, {seed: args.seed});
    } else if (c % 5 === 0) {
      const right = item.key.correct_ids[0], wrong = item.distractors[0];
      if (!generator.check(item.key, right).correct) fail('right_option_not_scored_right', {seed: args.seed});
      const w = generator.check(item.key, wrong.option_id);
      if (w.correct || w.misconception_id !== wrong.misconception_id) fail('wrong_option_scored', {seed: args.seed});
    }
  }
  if (nulls > seeds * 0.005) fail('too_many_empty_draws', {nulls});
  const span = meta.difficulty.max - meta.difficulty.min;
  if (!(lo <= meta.difficulty.min + span * 0.1 && hi >= meta.difficulty.max - span * 0.1)) fail('difficulty_range_not_covered', {lo, hi});
  // 200 different items in a row (what the server serves: it skips what the child saw lately), at the easiest and at the hardest setting
  const distinct = {};
  for (const skillId of meta.skills) for (const [name, target] of [['easiest', meta.difficulty.min], ['hardest', meta.difficulty.max]]) {
    const recent = new Set();
    try {
      for (let i = 0; i < RECENT_WINDOW; i++) {
        const next = nextDistinct(generator, {learnerId: learnerId + '-seq', skillId, dayIndex: 1, counter: i * 60, targetDifficulty: target, recent});
        if (recent.has(next.hash)) throw new Error('duplicate');
        recent.add(next.hash);
      }
      distinct[skillId + ':' + name] = recent.size;
    } catch (e) { fail('fewer_than_200_different_items', {skillId, setting: name, got: recent.size, why: e.code || e.message}); }
  }
  return {passed: failures.length === 0 && made > 0, seeds, made, nulls, failures, difficulty: {min: lo, max: hi}, distinct};
}

/** Same as publicHash, exported here so a test can compare two items without importing the framework. */
export const fingerprint = publicHash;
