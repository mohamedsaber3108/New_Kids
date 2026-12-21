// gen.math.add_sub_models: add and subtract within 100 with base ten models (math.L02.s1, band A).
// Wrong options: the carry or the borrow forgotten, the smaller digit taken from the larger, the wrong operation, a ten off.
import {rngOf, levelOf, difficultyAt, buildItem, validateItem} from '../framework.mjs';
import {math, same, bi, check} from './shared.mjs';

export const meta = {id: 'gen.math.add_sub_models', version: 1, skills: ['math.L02.s1'], difficulty: {min: 400, max: 1000}, activity: 'choose_one'};
const ID = meta.id;
const tens = n => Math.floor(n / 10), ones = n => n % 10;

export function generate({seed, targetDifficulty, band}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  const regroup = rng.chance(0.15 + level * 0.7);   // a carry or a borrow is needed
  const add = rng.chance(0.5);
  let a, b;
  for (let tries = 0; tries < 200; tries++) {
    a = rng.int(11, 89); b = rng.int(11, 89);
    if (add) { if (a + b <= 100 && (ones(a) + ones(b) >= 10) === regroup) break; }
    else { if (b < a) { if ((ones(a) < ones(b)) === regroup) break; } }
  }
  if (add ? a + b > 100 : b >= a) return null;
  const right = add ? a + b : a - b;
  const candidates = [];
  if (add) {
    if (ones(a) + ones(b) >= 10) candidates.push({v: (tens(a) + tens(b)) * 10 + ((ones(a) + ones(b)) % 10), m: 'as_forget_carry'});
    candidates.push({v: Math.abs(a - b), m: 'as_wrong_operation'});
  } else {
    if (ones(a) < ones(b)) candidates.push({v: (tens(a) - tens(b)) * 10 + (ones(b) - ones(a)), m: 'as_smaller_from_larger'});
    if (a + b <= 100) candidates.push({v: a + b, m: 'as_wrong_operation'});
  }
  candidates.push({v: right + 10, m: 'as_tens_slip'}, {v: right - 10, m: 'as_tens_slip'});
  const sign = add ? '+' : '−';
  return buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
    stem: bi(`احسب: ${a} ${sign} ${b} = ؟`, `Work out: ${a} ${sign} ${b} = ?`),
    visual: {kind: 'base_ten', first: {tens: tens(a), ones: ones(a)}, second: {tens: tens(b), ones: ones(b)}, operation: add ? 'add' : 'subtract'},
    correct: {canon: String(right), text: same(right), numbers: [right]},
    candidates: candidates.filter(c => c.v >= 0).map(c => ({canon: String(c.v), text: same(c.v), misconception: c.m, numbers: [c.v]})),
    params: {a, b, add, numbers: [a, b]},
  });
}

const solve = p => String(math.evaluate(`${p.a} ${p.add ? '+' : '-'} ${p.b}`));
// The picture shows tens and ones: the numbers it shows are tens * 10 + ones.
const visualNumbers = v => v && v.first ? [v.first.tens * 10 + v.first.ones, v.second.tens * 10 + v.second.ones] : [];
export const validate = item => validateItem(item, {generatorId: ID, solve, visualNumbers});
export {check};
