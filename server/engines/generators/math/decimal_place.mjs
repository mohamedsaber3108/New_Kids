// gen.math.decimal_place: decimals in tenths and hundredths (math.L10.s1 compare; math.L10.s2 fraction to decimal), band B.
// Wrong options: the longer decimal is bigger, the shorter is bigger, "equal", a digit in the wrong place, a whole number, the denominator written after the point.
import {rngOf, levelOf, difficultyAt, buildItem, validateItem, pickByLevel} from '../framework.mjs';
import {math, same, bi, canonNumber, check} from './shared.mjs';

export const meta = {id: 'gen.math.decimal_place', version: 1, skills: ['math.L10.s1', 'math.L10.s2'], difficulty: {min: 500, max: 1300}, activity: 'choose_one'};
const ID = meta.id;
const dec = (whole, digits) => `${whole}.${digits}`;

export function generate({seed, targetDifficulty, band, skillId}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  if (skillId === 'math.L10.s1') {
    // compare a number in tenths with a number in hundredths
    const whole = rng.chance(level) ? rng.int(1, 9) : 0;
    const t = rng.int(1, 9), hundredths = rng.int(1, 99);
    if (hundredths % 10 === 0 || hundredths === t * 10) return null;
    const hh = String(hundredths).padStart(2, '0');
    const x = dec(whole, t), y = dec(whole, hh);
    const xLarger = t * 10 > hundredths;
    const text = {x: bi(`${x} أكبر`, `${x} is greater`), y: bi(`${y} أكبر`, `${y} is greater`), eq: bi('متساويان', 'They are equal')};
    const right = xLarger ? 'x' : 'y';
    return buildItem({
      rng, generatorId: ID, band, difficulty: difficultyAt(meta, level), options: 3,
      stem: bi(`قارن بين ${x} و ${y}. أي عبارة صحيحة؟`, `Compare ${x} and ${y}. Which statement is true?`),
      visual: {kind: 'place_value_chart', first: x, second: y},
      correct: {canon: right, text: text[right], numbers: [whole, t, hundredths, Number(x), Number(y)]},
      candidates: [
        {canon: xLarger ? 'y' : 'x', text: xLarger ? text.y : text.x, misconception: xLarger ? 'dp_longer_is_bigger' : 'dp_shorter_is_bigger', numbers: []},
        {canon: 'eq', text: text.eq, misconception: 'dp_equal_looks', numbers: []},
      ],
      params: {skill: 'compare', x, y, numbers: [whole, t, hundredths]},
    });
  }
  // fraction to decimal: a/10, a/100, w a/10, w a/100
  const form = pickByLevel(rng, level, [{name: 'tenths', center: 0.15}, {name: 'hundredths', center: 0.45}, {name: 'mixed_tenths', center: 0.65}, {name: 'mixed_hundredths', center: 0.9}]).name;
  const hund = form.endsWith('hundredths'), mixed = form.startsWith('mixed');
  const den = hund ? 100 : 10, a = hund ? rng.int(1, 99) : rng.int(1, 9), w = mixed ? rng.int(1, 9) : 0;
  if (hund && a % 10 === 0) return null;
  const digits = hund ? String(a).padStart(2, '0') : String(a);
  const right = dec(w, digits), shownFrac = mixed ? `${w} ${a}/${den}` : `${a}/${den}`;
  const candidates = [
    {text: hund ? (a < 10 ? dec(w, a) : dec(w, '0' + a)) : dec(w, '0' + a), m: 'dp_wrong_place'},   // the digits one place off
    {text: String(w * den + a), m: 'dp_whole_number'},                                              // the point forgotten
    {text: dec(a, den), m: 'dp_denominator_digits'},                                                // the denominator written after the point
  ];
  return buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
    stem: bi(`اكتب ${shownFrac} على صورة عدد عشري.`, `Write ${shownFrac} as a decimal.`),
    visual: {kind: 'place_value_chart', fraction: shownFrac},
    correct: {canon: canonNumber(right), text: same(right), numbers: [w, a, den]},
    candidates: candidates.map(c => ({canon: canonNumber(c.text), text: same(c.text), misconception: c.m, numbers: [Number(c.text)]})),
    params: {skill: 'fraction', w, a, den, numbers: [w, a, den]},
  });
}

/** The independent solver: mathjs evaluates the fraction or compares the two decimals. */
const solve = p => (p.skill === 'compare' ? (math.evaluate(p.x) > math.evaluate(p.y) ? 'x' : 'y') : canonNumber(math.evaluate(`${p.w * p.den + p.a} / ${p.den}`)));
export const validate = item => validateItem(item, {generatorId: ID, solve});
export {check};
