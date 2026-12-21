// gen.math.fraction_add_like: add or subtract fractions with the same denominator (math.L09.s3, band B).
// Wrong options: the denominators added, the wrong operation, the second fraction ignored, a doubled denominator, a numerator used as the denominator.
import Fraction from 'fraction.js';
import {rngOf, levelOf, difficultyAt, buildItem, validateItem} from '../framework.mjs';
import {bi, same, fracText, check} from './shared.mjs';

export const meta = {id: 'gen.math.fraction_add_like', version: 1, skills: ['math.L09.s3'], difficulty: {min: 500, max: 1300}, activity: 'choose_one'};
const ID = meta.id;
const canon = (n, d) => new Fraction(n, d).toFraction();

export function generate({seed, targetDifficulty, band}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  const maxDen = 10 + Math.floor(level * 8.99);          // denominators up to 10..18
  const add = rng.chance(0.55);
  const d = rng.int(4, maxDen);
  let a, b;
  if (add) { a = rng.int(1, d - 2); b = rng.int(1, d - a); } else { a = rng.int(2, d - 1); b = rng.int(1, a - 1); }
  const n = add ? a + b : a - b, sign = add ? '+' : '−';
  const cand = add
    ? [{n: a + b, d: 2 * d, m: 'fa_add_denominators'}, {n: a - b === 0 ? 1 : Math.abs(a - b), d, m: 'fa_wrong_operation'}, {n: a, d, m: 'fa_ignore_second'}, {n: a + b, d: a, m: 'fa_denominator_from_numerator'}]
    : [{n: a + b, d, m: 'fa_wrong_operation'}, {n: a, d, m: 'fa_ignore_second'}, {n: n, d: 2 * d, m: 'fa_double_denominator'}, {n, d: a, m: 'fa_denominator_from_numerator'}];
  return buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
    stem: bi(`احسب: ${fracText(a, d)} ${sign} ${fracText(b, d)} = ؟`, `Work out: ${fracText(a, d)} ${sign} ${fracText(b, d)} = ?`),
    visual: {kind: 'fraction_bars', first: {numerator: a, denominator: d}, second: {numerator: b, denominator: d}, operation: add ? 'add' : 'subtract'},
    correct: {canon: canon(n, d), text: same(fracText(n, d)), numbers: [n, d]},
    candidates: cand.filter(c => c.n > 0 && c.d > 0).map(c => ({canon: canon(c.n, c.d), text: same(fracText(c.n, c.d)), misconception: c.m, numbers: [c.n, c.d]})),
    params: {a, b, d, add, numbers: [a, b, d]},
  });
}

/** The independent solver: fraction.js adds or subtracts exactly and prints the reduced value. */
const solve = p => (p.add ? new Fraction(p.a, p.d).add(new Fraction(p.b, p.d)) : new Fraction(p.a, p.d).sub(new Fraction(p.b, p.d))).toFraction();
export const validate = item => validateItem(item, {generatorId: ID, solve});
export {check};
