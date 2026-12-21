// gen.code.predict_output: a short correct program from the authored bank, with numbers drawn from the seed. The child types what it prints.
// The expected output comes from our pseudo-code interpreter; `validate` checks it again by running the same program as JavaScript in a throw-away context.
// A wrong answer that matches a typical misreading (the loop runs one time too many, the update is forgotten, ...) names a misconception.
import {rngOf, levelOf, difficultyAt, pickByLevel, numbersIn} from '../framework.mjs';
import {scoreActivityV2, activityType, assertNoKeys} from '../../activities/registry.mjs';
import {run, render, runAsJavaScript} from './pseudo.mjs';
import {TEMPLATES, TEMPLATE_BY_ID, instantiate, constantsOf} from './bank.mjs';

export const meta = {id: 'gen.code.predict_output', version: 1, skills: ['code.L07.s3', 'code.L08.s1', 'code.L08.s3', 'code.L09.s2', 'code.L14.s2', 'code.L19.s2'], difficulty: {min: 500, max: 1500}, activity: 'predict_output'};
const MAX_NUMBER = {B: 999, C: 9999, D: 99999};
const STEM = {ar: 'ما الذي يطبعه هذا البرنامج؟ اكتب الناتج، وكل سطر في سطر.', en: 'What does this program print? Type the output, one line for each line.'};

export const norm = text => String(text ?? '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean).join('\n');
/**
 * What a child typed, as comparable tokens: one per line, or separated by spaces or commas, any case, with or without quotes around a word.
 * Every output of this generator is a list of single words or numbers, so "3 6 9", "3, 6, 9" and three lines are the same answer.
 */
export const tokens = text => String(text ?? '').toLowerCase().replace(/["'`]/g, '').split(/[\s,;]+/).filter(Boolean).join(' ');

const clone = x => structuredClone(x);
const firstOf = (ast, kinds) => {
  let found = null;
  const walk = list => { for (const s of list) { if (found) return; if (kinds.includes(s.s)) { found = s; return; } for (const k of ['body', 'then', 'else']) if (s[k]) walk(s[k]); } };
  walk(ast);
  return found;
};
const asNumber = v => (typeof v === 'number' ? v : Number(v));

/** Typical misreadings: each is a changed copy of the program; its output is a likely wrong answer. */
function misreadings(ast) {
  const out = [];
  const variant = (id, change) => { const copy = clone(ast); if (change(copy) !== false) out.push({id, ast: copy}); };
  variant('po_loop_count', copy => { const s = firstOf(copy, ['repeat']); if (!s) return false; s.n = asNumber(s.n) + 1; });
  variant('po_loop_count', copy => { const s = firstOf(copy, ['repeat']); if (!s || asNumber(s.n) < 2) return false; s.n = asNumber(s.n) - 1; });
  variant('po_loop_once', copy => { const s = firstOf(copy, ['repeat', 'each']); if (!s) return false; s.s = 'repeat'; delete s.list; delete s.v; s.n = 1; });
  variant('po_skip_update', copy => { const s = firstOf(copy, ['repeat', 'while', 'for', 'each']); if (!s || s.body.length < 2) return false; s.body.pop(); });
  variant('po_range_end', copy => { const s = firstOf(copy, ['for']); if (!s) return false; s.to = asNumber(s.to) - 1; });
  variant('po_condition_flipped', copy => { const s = firstOf(copy, ['if']); if (!s) return false; [s.then, s.else] = [s.else || [], s.then]; });
  variant('po_stale_variable', copy => { const sets = copy.filter(s => s.s === 'set'); if (sets.length < 3) return false; for (const s of sets.slice(1)) copy.splice(copy.indexOf(s), 1); });
  return out;
}

export function generate({seed, targetDifficulty, band, skillId}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  const options = TEMPLATES.filter(t => t.skills.includes(skillId));
  if (!options.length) return null;
  const tpl = pickByLevel(rng, level, options.map(t => ({center: t.center, t}))).t;
  const filled = instantiate(tpl, rng, level);
  let out;
  try { out = run(filled.ast); } catch { return null; }
  if (!out.length || out.length > 8 || out.some(l => l.length > 24)) return null;
  const cap = MAX_NUMBER[band] ?? 999;
  if (out.some(l => /^-?\d+$/.test(l) && Math.abs(Number(l)) > cap)) return null;
  const expected = out.join('\n');
  // typical wrong outputs (different from the right one, each different from the others)
  const wrong = Object.create(null);   // keyed by what a child types: never a plain object, a typed word like `constructor` must not find a function
  for (const m of misreadings(filled.ast)) {
    let text;
    try { text = tokens(run(m.ast).join('\n')); } catch { continue; }
    if (text && text !== tokens(expected) && !Object.hasOwn(wrong, text) && Object.keys(wrong).length < 4) wrong[text] = m.id;
  }
  return {
    public: {type: 'predict_output', stem: STEM, surface: 'pseudo', starter: render(filled.ast)},
    key: {hidden_tests: [{expected}], wrong, params: {tpl: tpl.id, band, numbers: filled.numbers, names: filled.names, ast: filled.ast}},
    distractors: Object.entries(wrong).map(([text, id]) => ({output: text.split(' ').join('\n'), misconception_id: id})),
    difficulty: difficultyAt(meta, level),
  };
}

/** The answer is {text}. Right if it equals the expected output (the registry scorer); a typical misreading names its misconception. */
export function check(key, response) {
  const text = typeof response === 'string' ? response : response?.text;
  const r = scoreActivityV2('predict_output', key, {text});
  const typed = tokens(text);
  if (r.correct || (typed !== '' && typed === tokens(key.hidden_tests?.[0]?.expected))) return {correct: true};
  const m = typeof text === 'string' && Object.hasOwn(key.wrong ?? {}, typed) ? key.wrong[typed] : null;
  return {correct: false, ...(m ? {misconception_id: m} : {})};
}
export function parseAnswer(body) {
  return typeof body?.text === 'string' && body.text.length >= 1 && body.text.length <= 200 && Object.keys(body).length === 1 ? {text: body.text} : null;
}

export function validate(item) {
  const out = {solvable: false, unique_or_all_accepted: false, within_band_limits: false};
  try {
    const {params} = item.key, tpl = TEMPLATE_BY_ID.get(params.tpl);
    const expected = item.key.hidden_tests[0].expected;
    // the right answer, by two different runs: our interpreter and the same program as JavaScript
    out.solvable = run(params.ast).join('\n') === expected && runAsJavaScript(params.ast).join('\n') === expected && render(params.ast) === item.public.starter;
    // the registry scorer accepts the expected output (with spaces and a final newline around it), refuses every wrong output, and names the misreading
    const right = check(item.key, {text: expected + '\n'}).correct && check(item.key, {text: '  ' + expected.split('\n').join('  \n  ') + '  '}).correct;
    const wrongOk = Object.entries(item.key.wrong).every(([text, id]) => { const c = check(item.key, {text}); return c.correct === false && c.misconception_id === id && tokens(text) !== tokens(expected); });
    out.unique_or_all_accepted = right && wrongOk && check(item.key, {text: expected + ' 0'}).correct === false;
    // every number the child reads was drawn for this item, or is a constant of the template
    const allowed = new Set([...params.numbers.map(Number), ...constantsOf(tpl)]);
    const shown = numbersIn(item.public.starter);
    const cap = MAX_NUMBER[params.band] ?? 999;
    out.within_band_limits = shown.every(n => allowed.has(n) && n <= cap) && ['B', 'C', 'D'].includes(params.band)
      && activityType('predict_output').validatePayload(item.public)
      && Object.keys(item.public).sort().join() === 'starter,stem,surface,type'
      && !/misconception|answer|correct|expected|seed|params/i.test(JSON.stringify(item.public));
    try { assertNoKeys(item.public); } catch { out.within_band_limits = false; }
  } catch { /* any exception means the item is not valid */ }
  return out;
}

/** Used by the property run: the right text scores right, a misreading scores wrong with its misconception, an empty answer scores wrong. */
export function probe(item) {
  const fails = [];
  const expected = item.key.hidden_tests[0].expected;
  if (!check(item.key, {text: expected}).correct) fails.push('right_answer_not_scored_right');
  for (const d of item.distractors) { const c = check(item.key, {text: d.output}); if (c.correct || c.misconception_id !== d.misconception_id) fails.push('wrong_answer_scored'); }
  if (check(item.key, {text: ''}).correct || check(item.key, {}).correct) fails.push('empty_answer_scored_right');
  return fails;
}
