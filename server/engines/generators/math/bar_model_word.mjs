// gen.math.bar_model_word: one-step word problems drawn as a bar model (math.L12.s2, band B).
// Names and objects come only from the approved list server/content/contexts.json; no free text is generated.
// Wrong options: the operation chosen from a keyword, only one number used, a place slipped, adding in a "times as many" problem.
import {rngOf, levelOf, difficultyAt, buildItem, validateItem, pickByLevel, arCount, enCount, CONTEXTS} from '../framework.mjs';
import {math, same, bi, check} from './shared.mjs';

export const meta = {id: 'gen.math.bar_model_word', version: 1, skills: ['math.L12.s2'], difficulty: {min: 600, max: 1400}, activity: 'choose_one'};
const ID = meta.id;

export function generate({seed, targetDifficulty, band}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  const who = rng.pick(CONTEXTS.names), what = rng.pick(CONTEXTS.objects);
  const g = who.g, pro = CONTEXTS.pronoun_en[g];
  const kind = pickByLevel(rng, level, [{name: 'total', center: 0.2}, {name: 'part', center: 0.5}, {name: 'times', center: 0.85}]).name;
  const top = 40 + Math.floor(level * 950);                 // numbers up to 40..990
  const obl = {...what.ar, two: what.ar.two_obl};   // every count here follows a verb or a preposition: the dual is كتابين, not كتابان
  const ar = n => arCount(n, obl), en = n => enCount(n, what.en);
  let stem, right, candidates, params, bars;
  if (kind === 'total') {
    const a = rng.int(10, top), b = rng.int(10, top);
    right = a + b;
    stem = bi(`مع ${who.ar} ${ar(a)}. ${CONTEXTS.verbs.buy[g]} ${ar(b)} أيضًا. كم صار مع ${who.ar} الآن؟`, `${who.en} has ${en(a)}. ${pro.subject} buys ${b} more. How many does ${who.en} have now?`);
    candidates = [{v: Math.abs(a - b), m: 'bm_wrong_operation'}, {v: a, m: 'bm_use_first_only'}, {v: b, m: 'bm_use_first_only'}, {v: right * 10, m: 'bm_zero_slip'}];
    params = {kind, a, b, numbers: [a, b]}; bars = {known: [a, b], unknown: 'total'};
  } else if (kind === 'part') {
    const a = rng.int(10, top), total = a + rng.int(10, top);
    right = total - a;
    stem = bi(`مع ${who.ar} ${ar(total)}. ${CONTEXTS.verbs.give[g]} ${ar(a)} ل${CONTEXTS.friend[g]}. كم بقي مع ${who.ar}؟`, `${who.en} has ${en(total)}. ${pro.subject} gives ${a} to a friend. How many are left?`);
    candidates = [{v: total + a, m: 'bm_wrong_operation'}, {v: total, m: 'bm_use_first_only'}, {v: a, m: 'bm_use_first_only'}, {v: right * 10, m: 'bm_zero_slip'}];
    params = {kind, a, total, numbers: [a, total]}; bars = {known: [total, a], unknown: 'part'};
  } else {
    const a = rng.int(5, Math.min(99, Math.max(10, Math.floor(top / 4)))), n = rng.int(2, 9);
    right = a * n;
    const times = n === 2 ? 'ضعف' : `${n} أمثال`;
    stem = bi(`مع ${who.ar} ${ar(a)}. مع صديق ${who.ar} ${times} ما مع ${who.ar}. كم مع الصديق؟`, `${who.en} has ${en(a)}. A friend has ${n} times as many. How many does the friend have?`);
    candidates = [{v: a + n, m: 'bm_add_instead'}, {v: a, m: 'bm_use_first_only'}, {v: right * 10, m: 'bm_zero_slip'}, {v: a * (n + 1), m: 'bm_wrong_operation'}];
    params = {kind, a, n, numbers: [a, n]}; bars = {known: [a], times: n, unknown: 'friend'};
  }
  return buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level), stem,
    visual: {kind: 'bar_model', ...bars},
    correct: {canon: String(right), text: same(right), numbers: [right]},
    candidates: candidates.filter(c => c.v > 0).map(c => ({canon: String(c.v), text: same(c.v), misconception: c.m, numbers: [c.v]})),
    params: {...params, who: who.id, what: what.id},
  });
}

const solve = p => String(math.evaluate(p.kind === 'total' ? `${p.a} + ${p.b}` : p.kind === 'part' ? `${p.total} - ${p.a}` : `${p.n} * ${p.a}`));
export const validate = item => validateItem(item, {generatorId: ID, solve});
export {check};
