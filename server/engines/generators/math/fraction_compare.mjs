// gen.math.fraction_compare: which of two fractions with different denominators is greater (math.L09.s2, band B).
// Only pairs where the smaller fraction has the bigger denominator or the bigger numerator are made, so every wrong "greater" option is a real misconception.
// Wrong options: the bigger denominator wins, the bigger numerator wins, "equal", "cannot be compared".
import Fraction from 'fraction.js';
import {rngOf, levelOf, difficultyAt, buildItem, validateItem} from '../framework.mjs';
import {bi, fracText, check} from './shared.mjs';

export const meta = {id: 'gen.math.fraction_compare', version: 1, skills: ['math.L09.s2'], difficulty: {min: 600, max: 1400}, activity: 'choose_one'};
const ID = meta.id;
const frac = (n, d) => new Fraction(n, d);

export function generate({seed, targetDifficulty, band}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  const maxDen = 8 + Math.floor(level * 6.99);          // denominators up to 8..14
  let pair = null;
  for (let tries = 0; tries < 60 && !pair; tries++) {
    const d1 = rng.int(2, maxDen), d2 = rng.int(2, maxDen);
    const n1 = rng.int(1, d1 - 1), n2 = rng.int(1, d2 - 1);
    if (d1 === d2) continue;
    const c = frac(n1, d1).compare(frac(n2, d2));
    if (c === 0) continue;                                // equal pairs are left to a later generator
    const small = c < 0 ? {n: n1, d: d1} : {n: n2, d: d2}, big = c < 0 ? {n: n2, d: d2} : {n: n1, d: d1};
    if (!(small.d > big.d || small.n > big.n)) continue;  // the wrong "greater" option must come from a named misconception
    pair = {p: {n: n1, d: d1}, q: {n: n2, d: d2}, c};
  }
  if (!pair) return null;
  const {p, q, c} = pair, P = fracText(p.n, p.d), Q = fracText(q.n, q.d);
  const greater = c > 0 ? 'p' : 'q', other = greater === 'p' ? 'q' : 'p';
  const side = {p, q}, shown = {p: P, q: Q};
  const optText = {
    p: bi(`${P} أكبر`, `${P} is greater`), q: bi(`${Q} أكبر`, `${Q} is greater`),
    eq: bi('متساويان', 'They are equal'), cmp: bi('لا يمكن المقارنة', 'They cannot be compared'),
  };
  const wrongGreater = side[other].d > side[greater].d ? 'fc_bigger_denominator' : 'fc_bigger_numerator';
  return buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level), options: 4,
    stem: bi(`قارن بين ${P} و ${Q}. أي عبارة صحيحة؟`, `Compare ${P} and ${Q}. Which statement is true?`),
    visual: {kind: 'fraction_bars', first: {numerator: p.n, denominator: p.d}, second: {numerator: q.n, denominator: q.d}},
    correct: {canon: greater, text: optText[greater], numbers: [p.n, p.d, q.n, q.d]},
    candidates: [
      {canon: other, text: optText[other], misconception: wrongGreater, numbers: []},
      {canon: 'eq', text: optText.eq, misconception: 'fc_equal_looks', numbers: []},
      {canon: 'cmp', text: optText.cmp, misconception: 'fc_cannot_compare_unlike', numbers: []},
    ],
    params: {p, q, numbers: [p.n, p.d, q.n, q.d], shown},
  });
}

/** The independent solver: fraction.js compares the two fractions exactly. */
const solve = p => (frac(p.p.n, p.p.d).compare(frac(p.q.n, p.q.d)) > 0 ? 'p' : 'q');
export const validate = item => validateItem(item, {generatorId: ID, solve});
export {check};
