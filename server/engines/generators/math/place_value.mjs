// gen.math.place_value: the value of a digit in a number, and a number written in parts (math.L01.s2 for band A, math.L07.s1 for band B).
// Wrong options: the digit's own value, a neighbouring place, another digit of the number, swapped places, a forgotten zero.
import {rngOf, levelOf, difficultyAt, buildItem, validateItem, pickByLevel} from '../framework.mjs';
import {math, same, bi, fmt, check} from './shared.mjs';

export const meta = {id: 'gen.math.place_value', version: 1, skills: ['math.L01.s2', 'math.L07.s1'], difficulty: {min: 400, max: 1200}, activity: 'choose_one'};
const ID = meta.id;

/** A number with all different digits, the first not zero. */
function distinctNumber(rng, digits) {
  const pool = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  if (pool[0] === 0) { const i = pool.findIndex(d => d !== 0); [pool[0], pool[i]] = [pool[i], pool[0]]; }
  return pool.slice(0, digits);
}
const valueOf = (digit, place) => digit * 10 ** place;

export function generate({seed, targetDifficulty, band}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  const digitCount = band === 'A' ? 2 : 3 + Math.floor(level * 4.99); // B: 3 to 7 digits
  const digits = distinctNumber(rng, digitCount);                     // most significant first
  const N = Number(digits.join(''));
  const form = pickByLevel(rng, level, [{name: 'value', center: 0.3}, {name: 'parts', center: 0.7}]).name;
  const stemN = fmt(N);
  if (form === 'value') {
    const nonzero = digits.map((d, i) => ({d, place: digitCount - 1 - i})).filter(x => x.d !== 0);
    const pick = rng.pick(nonzero), correct = valueOf(pick.d, pick.place);
    const others = nonzero.filter(x => x !== pick);
    const candidates = [];
    if (pick.place > 0) candidates.push({value: pick.d, m: 'pv_face_value'});
    candidates.push({value: valueOf(pick.d, pick.place + 1), m: 'pv_wrong_place'});
    if (pick.place > 0) candidates.push({value: valueOf(pick.d, pick.place - 1), m: 'pv_wrong_place'});
    for (const o of others) candidates.push({value: valueOf(o.d, o.place), m: 'pv_other_digit'});
    return buildItem({
      rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
      stem: bi(`ما قيمة الرقم ${pick.d} في العدد ${stemN}؟`, `What is the value of the digit ${pick.d} in ${stemN}?`),
      correct: {canon: String(correct), text: same(fmt(correct)), numbers: [correct]},
      candidates: candidates.map(c => ({canon: String(c.value), text: same(fmt(c.value)), misconception: c.m, numbers: [c.value]})),
      params: {form, N, d: pick.d, place: pick.place, numbers: [N, pick.d]},
    });
  }
  // parts: 400 + 30 + 7 (only the places that are not zero)
  const terms = digits.map((d, i) => ({d, place: digitCount - 1 - i})).filter(x => x.d !== 0);
  const write = list => list.map(t => fmt(valueOf(t.d, t.place))).join(' + ');
  const sum = list => list.reduce((a, t) => a + valueOf(t.d, t.place), 0);
  const candidates = [];
  if (terms.length >= 2) { // swap the places of two terms
    const i = rng.int(0, terms.length - 2), swapped = terms.map(t => ({...t}));
    [swapped[i].place, swapped[i + 1].place] = [swapped[i + 1].place, swapped[i].place];
    candidates.push({list: swapped, m: 'pv_swap_digits'});
  }
  for (let i = 0; i < terms.length; i++) { // one term loses the zeros of its place
    if (terms[i].place === 0) continue;
    const dropped = terms.map(t => ({...t})); dropped[i].place = 0;
    candidates.push({list: dropped, m: 'pv_drop_zero_place'});
  }
  for (let i = 0; i < terms.length; i++) { // one term moves to a neighbouring place
    const up = terms.map(t => ({...t})); up[i].place += 1; candidates.push({list: up, m: 'pv_wrong_place'});
    if (terms[i].place > 0) { const down = terms.map(t => ({...t})); down[i].place -= 1; candidates.push({list: down, m: 'pv_wrong_place'}); }
  }
  const expr = terms.map(t => valueOf(t.d, t.place)).join('+');
  return buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
    stem: bi(`أي تعبير يساوي العدد ${stemN}؟`, `Which expression equals ${stemN}?`),
    correct: {canon: String(N), text: same(write(terms)), numbers: terms.map(t => valueOf(t.d, t.place))},
    candidates: candidates.map(c => ({canon: String(sum(c.list)), text: same(write(c.list)), misconception: c.m, numbers: c.list.map(t => valueOf(t.d, t.place))})),
    params: {form, N, expr, numbers: [N]},
  });
}

/** The independent solver: mathjs reads the numbers back from the parameters. */
const solve = p => String(p.form === 'value' ? math.evaluate(`${p.d} * 10 ^ ${p.place}`) : math.evaluate(p.expr));
export const validate = item => validateItem(item, {generatorId: ID, solve});
export {check};
