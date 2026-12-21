// gen.math.mult_arrays: multiplication with arrays and area models (math.L05.s2 band A: rows and columns; math.L08.s1 band B: multi-digit).
// Wrong options: adding instead of multiplying, counting one row, one whole group off, the ones not multiplied, the zeros wrong.
import {rngOf, levelOf, difficultyAt, buildItem, validateItem} from '../framework.mjs';
import {math, same, bi, fmt, check} from './shared.mjs';

export const meta = {id: 'gen.math.mult_arrays', version: 1, skills: ['math.L05.s2', 'math.L08.s1'], difficulty: {min: 400, max: 1300}, activity: 'choose_one'};
const ID = meta.id;

export function generate({seed, targetDifficulty, band}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  if (band === 'A') {
    const top = 7 + Math.floor(level * 3.99);                 // rows and columns up to 7..10 (enough different arrays at every level)
    const rows = rng.int(2, top), cols = rng.int(2, top);
    if (rows * cols > 100) return null;
    const p = rows * cols;
    return buildItem({
      rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
      stem: bi(`في مصفوفة ${rows === 2 ? 'من صفّين' : rows + ' صفوف'} في كل صف ${cols}. كم العدد الكلي؟`, `An array has ${rows} rows with ${cols} in each row. How many are there in all?`),
      visual: {kind: 'array', rows, cols},
      correct: {canon: String(p), text: same(p), numbers: [p]},
      candidates: [
        {v: rows + cols, m: 'ma_add_instead'}, {v: cols, m: 'ma_count_one_row'},
        {v: p + cols, m: 'ma_one_group_off'}, {v: p - cols, m: 'ma_one_group_off'}, {v: p + rows, m: 'ma_one_group_off'},
        {v: p * 10, m: 'ma_zero_slip'}, ...(p % 10 === 0 ? [{v: p / 10, m: 'ma_zero_slip'}] : []),
      ].filter(c => c.v > 0).map(c => ({canon: String(c.v), text: same(c.v), misconception: c.m, numbers: [c.v]})),
      params: {a: rows, b: cols, numbers: [rows, cols]},
    });
  }
  // band B: a two or three digit number times one or two digits
  const aMax = 30 + Math.floor(level * 969), bMax = 4 + Math.floor(level * 95);
  const a = rng.int(12, Math.min(999, aMax)), b = rng.int(2, Math.min(99, bMax));
  const p = a * b, tensPart = Math.floor(a / 10) * 10, onesPart = a % 10;
  return buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
    stem: bi(`احسب: ${fmt(a)} × ${b} = ؟`, `Work out: ${fmt(a)} × ${b} = ?`),
    visual: {kind: 'area', first: a, second: b},
    correct: {canon: String(p), text: same(fmt(p)), numbers: [p]},
    candidates: [
      {v: a + b, m: 'ma_add_instead'}, {v: tensPart * b, m: 'ma_forget_ones_product'}, {v: tensPart * b + onesPart, m: 'ma_ones_not_multiplied'},
      {v: p * 10, m: 'ma_zero_slip'}, ...(p % 10 === 0 ? [{v: p / 10, m: 'ma_zero_slip'}] : []),
    ].filter(c => c.v > 0).map(c => ({canon: String(c.v), text: same(fmt(c.v)), misconception: c.m, numbers: [c.v]})),
    params: {a, b, numbers: [a, b]},
  });
}

const solve = p => String(math.evaluate(`${p.a} * ${p.b}`));
export const validate = item => validateItem(item, {generatorId: ID, solve});
export {check};
