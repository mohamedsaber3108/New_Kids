// gen.math.linear_equation: one and two step equations (math.L15.s2, band C) and equations with x on both sides (math.L19.s2, band D).
// The solution is a whole number, so the answer is always checkable. Wrong options: the same operation instead of the inverse, a sign slip,
// dividing only one part, ignoring the coefficient or the constant.
import {rngOf, levelOf, difficultyAt, buildItem, validateItem, pickByLevel} from '../framework.mjs';
import {math, same, bi, check} from './shared.mjs';

export const meta = {id: 'gen.math.linear_equation', version: 1, skills: ['math.L15.s2', 'math.L19.s2'], difficulty: {min: 700, max: 1800}, activity: 'choose_one'};
const ID = meta.id;

/** "3x + 5" with the signs written properly. */
const side = (coef, constant) => {
  const x = coef === 1 ? 'x' : coef === -1 ? '-x' : `${coef}x`;
  if (!coef) return String(constant);
  return constant === 0 ? x : `${x} ${constant < 0 ? '−' : '+'} ${Math.abs(constant)}`;
};
const asExpr = (coef, constant) => `${coef} * x + ${constant}`;

export function generate({seed, targetDifficulty, band, skillId}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  let lhs, rhs, x, candidates;
  if (skillId === 'math.L19.s2') {
    // a x + b = c x + d with a different from c
    x = rng.int(-12, 12);
    let a = rng.int(2, 9), c = rng.int(-9, 9);
    if (c === 0) c = rng.int(1, 9);                                // x must be on both sides, or it is a two step equation
    if (c === a) c += 1;
    const b = rng.int(-20, 20), d = a * x + b - c * x;           // so that x solves it
    lhs = [a, b]; rhs = [c, d];
    if (a - c === 0) return null;
    candidates = [
      {v: -x, m: 'le_sign_slip'}, {v: d - b, m: 'le_ignore_constant'}, {v: Math.round((d - b) / a), m: 'le_partial_divide', whole: (d - b) % a === 0},
      {v: (d + b) / (a + c), m: 'le_wrong_inverse', whole: a + c !== 0 && (d + b) % (a + c) === 0}, {v: d - b === 0 ? 1 : b - d, m: 'le_ignore_coefficient'},
    ];
  } else {
    const oneStep = rng.chance(0.6 - level * 0.55);
    x = rng.int(1, 9 + Math.floor(level * 15));
    if (oneStep) {
      const form = pickByLevel(rng, level, [{name: 'add', center: 0.1}, {name: 'sub', center: 0.2}, {name: 'mul', center: 0.3}]).name;
      if (form === 'mul') { const a = rng.int(2, 9 + Math.floor(level * 5)); lhs = [a, 0]; rhs = [0, a * x]; candidates = [{v: a * a * x, m: 'le_wrong_inverse'}, {v: a * x, m: 'le_ignore_coefficient'}, {v: a * x - a, m: 'le_wrong_inverse'}, {v: -x, m: 'le_sign_slip'}]; }
      else { const b = rng.int(1, 20 + Math.floor(level * 40)); lhs = [1, form === 'add' ? b : -b]; rhs = [0, form === 'add' ? x + b : x - b];
        const c = rhs[1]; candidates = form === 'add'
          ? [{v: c + b, m: 'le_wrong_inverse'}, {v: c, m: 'le_ignore_constant'}, {v: b - c, m: 'le_sign_slip'}, {v: -x, m: 'le_sign_slip'}]
          : [{v: c - b, m: 'le_wrong_inverse'}, {v: c, m: 'le_ignore_constant'}, {v: b - c, m: 'le_sign_slip'}, {v: -x, m: 'le_sign_slip'}]; }
    } else {
      const a = rng.int(2, 9), b = rng.int(1, 15 + Math.floor(level * 25)), plus = rng.chance(0.6), k = plus ? b : -b, c = a * x + k;
      lhs = [a, k]; rhs = [0, c];
      candidates = [
        {v: (c + k) / a, m: 'le_sign_slip', whole: (c + k) % a === 0}, {v: c / a - k, m: 'le_partial_divide', whole: c % a === 0}, {v: c - k, m: 'le_ignore_coefficient'},
        {v: (c - k) * a, m: 'le_wrong_inverse'}, {v: c, m: 'le_ignore_constant'},
      ];
    }
  }
  const text = `${side(lhs[0], lhs[1])} = ${side(rhs[0], rhs[1])}`;
  return buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
    stem: bi(`حلّ المعادلة: ${text}. ما قيمة x؟`, `Solve the equation: ${text}. What is x?`),
    correct: {canon: String(x), text: same(x), numbers: [x]},
    candidates: candidates.filter(c => Number.isInteger(c.v) && c.whole !== false).map(c => ({canon: String(c.v), text: same(c.v), misconception: c.m, numbers: [c.v]})),
    params: {lhs, rhs, numbers: [...lhs, ...rhs, x]},
  });
}

/** The independent solver: mathjs evaluates both sides at x = 0 and x = 1 and solves the straight line. */
function solve(p) {
  const f = v => math.evaluate(asExpr(p.lhs[0], p.lhs[1]), {x: v}) - math.evaluate(asExpr(p.rhs[0], p.rhs[1]), {x: v});
  return String(-f(0) / (f(1) - f(0)));
}
export const validate = item => validateItem(item, {generatorId: ID, solve});
export {check};
