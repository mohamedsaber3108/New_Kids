// VP-10: the "bank" of one domain and one level. A bank is the authored text (Arabic and English) of one level: for each of its 3 skills, statements, scenarios and
// sequences; for the level, a project plan, two situations and a simulation. The builder (build-missions.mjs) assembles the 16 missions of the level from it.
// This file holds the shape and the checks. Nothing here calls a model; the bank is written by a person or by an agent and every rule below is checked by code.
import {readFileSync} from 'node:fs';
import {activityType} from '../../server/engines/activities/registry.mjs';
import {playProblems, playTexts} from './recipe2.mjs';
import {visualProblem} from '../../server/engines/activities/visual.mjs';

const root = new URL('../../', import.meta.url);
const json = rel => JSON.parse(readFileSync(new URL(rel, root), 'utf8'));
const LEXICON = json('kit/09_DATA/copy_lexicon.json');
const STYLE = json('kit/09_DATA/style_guide.json');

export const BAND_OF_LEVEL = level => (level <= 6 ? 'A' : level <= 12 ? 'B' : level <= 18 ? 'C' : 'D');
export const COUNTS = Object.freeze({statementsTrue: 6, statementsFalse: 6, scenarios: 6, sequences: 2, hints: 3, reflect: 2, projectSteps: 4, situations: 2, simItems: 6});

const words = s => String(s).trim().split(/\s+/).filter(Boolean);
const sentences = s => String(s).split(/[.!?؟!]+/).map(x => x.trim()).filter(Boolean);
const digits = s => (String(s).match(/\d+([.,]\d+)?/g) || []).join('|');
const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/;
const HAS_ARABIC = /[\u0600-\u06FF]/;
const HAS_LATIN_WORD = /[A-Za-z]{2,}/;
const EGYPTIAN = new Set(STYLE.egyptian_markers.filter(m => /^[\u0600-\u06FF]+$/.test(m)));

const isBi = v => v && typeof v === 'object' && typeof v.ar === 'string' && v.ar.trim() && typeof v.en === 'string' && v.en.trim() && Object.keys(v).length === 2;

/** Every bilingual text of a bank, with its path and the register of its field ('say' | 'prompt' | 'options' | 'hints' | 'feedback' | 'other'). */
export function textsOf(bank) {
  const out = [];
  const add = (path, value, field) => { if (isBi(value)) out.push({path, value, field}); else out.push({path, value, field, missing: true}); };
  for (const [sid, s] of Object.entries(bank.skills || {})) {
    add(`${sid}.intro`, s.intro, 'say'); add(`${sid}.worked`, s.worked, 'say');
    (s.statements || []).forEach((x, i) => { add(`${sid}.statements[${i}].text`, x.text, 'statement'); add(`${sid}.statements[${i}].why`, x.why, 'feedback'); add(`${sid}.statements[${i}].wrong_why`, x.wrong_why, 'options'); });
    (s.scenarios || []).forEach((x, i) => { add(`${sid}.scenarios[${i}].stem`, x.stem, 'prompt'); (x.options || []).forEach((o, j) => add(`${sid}.scenarios[${i}].options[${j}]`, o.text, 'options')); add(`${sid}.scenarios[${i}].explain`, x.explain, 'feedback'); });
    (s.sequences || []).forEach((x, i) => { add(`${sid}.sequences[${i}].stem`, x.stem, 'prompt'); (x.items || []).forEach((o, j) => add(`${sid}.sequences[${i}].items[${j}]`, o.text, 'options')); });
    (s.hints || []).forEach((x, i) => add(`${sid}.hints[${i}]`, x, 'hints'));
    (s.reflect || []).forEach((x, i) => add(`${sid}.reflect[${i}]`, x, 'prompt'));
  }
  const p = bank.project;
  if (p) { add('project.title', p.title, 'other'); add('project.stem', p.stem, 'prompt'); (p.steps || []).forEach((x, i) => add(`project.steps[${i}]`, x.text, 'options')); (p.hints || []).forEach((x, i) => add(`project.hints[${i}]`, x, 'hints')); }
  (bank.situations || []).forEach((x, i) => { add(`situations[${i}].title`, x.title, 'other'); add(`situations[${i}].stem`, x.stem, 'prompt'); (x.options || []).forEach((o, j) => add(`situations[${i}].options[${j}]`, o.text, 'options')); add(`situations[${i}].explain`, x.explain, 'feedback'); });
  const m = bank.simulation;
  if (m) { add('simulation.title', m.title, 'other'); add('simulation.stem', m.stem, 'prompt'); (m.targets || []).forEach((x, i) => add(`simulation.targets[${i}]`, x.text, 'options')); (m.items || []).forEach((x, i) => add(`simulation.items[${i}]`, x.text, 'options')); (m.hints || []).forEach((x, i) => add(`simulation.hints[${i}]`, x, 'hints')); }
  if (bank.play) for (const [path, value, field] of playTexts(bank.play)) add(path, value, field);
  return out;
}

/** Returns a list of problems (strings). An empty list means the bank may be built. */
export function bankProblems(bank, {domain, level, cards = null} = {}) {
  const problems = [];
  const bad = msg => problems.push(msg);
  const band = BAND_OF_LEVEL(level);
  const limits = STYLE.readability[band];
  if (!bank || typeof bank !== 'object') return ['bank is not an object'];
  if (bank.domain !== domain) bad(`domain is ${bank.domain}, expected ${domain}`);
  if (bank.level !== level) bad(`level is ${bank.level}, expected ${level}`);
  const skillIds = [1, 2, 3].map(n => `${domain}.L${String(level).padStart(2, '0')}.s${n}`);
  if (!bank.skills || JSON.stringify(Object.keys(bank.skills).sort()) !== JSON.stringify(skillIds)) bad('skills must be exactly ' + skillIds.join(', '));
  const uniq = (list, label) => { if (new Set(list).size !== list.length) bad('duplicate ids in ' + label); };

  for (const [i, x] of [...(bank.situations || []), ...(bank.simulation ? [bank.simulation] : [])].entries()) if (x.visual) { const v = visualProblem(x.visual); if (v) bad(`situations[${i}]: ${v}`); }
  for (const sid of skillIds) {
    const s = bank.skills?.[sid]; if (!s) continue;
    for (const x of [...(s.scenarios || []), ...(s.statements || [])]) if (x.visual) { const v = visualProblem(x.visual); if (v) bad(`${sid}.${x.id}: ${v}`); }
    const t = (s.statements || []).filter(x => /^t\d+$/.test(x.id)), f = (s.statements || []).filter(x => /^f\d+$/.test(x.id));
    if (t.length !== COUNTS.statementsTrue || f.length !== COUNTS.statementsFalse || (s.statements || []).length !== 12) bad(`${sid}: need 6 true statements (t1..t6) and 6 false (f1..f6)`);
    uniq((s.statements || []).map(x => x.id), sid + ' statements');
    if ((s.scenarios || []).length !== COUNTS.scenarios) bad(`${sid}: need 6 scenarios`);
    uniq((s.scenarios || []).map(x => x.id), sid + ' scenarios');
    for (const [i, c] of (s.scenarios || []).entries()) {
      const ids = (c.options || []).map(o => o.id);
      if (ids.length !== 3 || new Set(ids).size !== 3) bad(`${sid}.scenarios[${i}]: exactly 3 options with different ids`);
      if (!ids.includes(c.answer)) bad(`${sid}.scenarios[${i}]: answer is not an option id`);
    }
    const positions = (s.scenarios || []).map(c => (c.options || []).findIndex(o => o.id === c.answer));
    if (positions.length >= 4 && new Set(positions).size < 2) bad(`${sid}: the right option is always in the same place`);
    if ((s.sequences || []).length !== COUNTS.sequences) bad(`${sid}: need 2 sequences`);
    for (const [i, q] of (s.sequences || []).entries()) { const n = (q.items || []).length; if (n < 3 || n > 4) bad(`${sid}.sequences[${i}]: 3 or 4 items in the right order`); uniq((q.items || []).map(x => x.id), `${sid}.sequences[${i}]`); }
    if ((s.hints || []).length !== COUNTS.hints) bad(`${sid}: need 3 hints`);
    if ((s.reflect || []).length !== COUNTS.reflect) bad(`${sid}: need 2 reflection prompts`);
    if (cards) { const card = cards.get(sid); if (!card) bad(`${sid}: no knowledge card`); }
  }
  const p = bank.project;
  if (!p || (p.steps || []).length !== COUNTS.projectSteps || (p.hints || []).length < 1) bad('project: title, stem, 4 steps in order and at least 1 hint');
  else uniq(p.steps.map(x => x.id), 'project steps');
  if ((bank.situations || []).length !== COUNTS.situations) bad('need 2 situations');
  for (const [i, x] of (bank.situations || []).entries()) { const ids = (x.options || []).map(o => o.id); if (ids.length !== 3 || !ids.includes(x.answer)) bad(`situations[${i}]: 3 options and a valid answer`); }
  const m = bank.simulation;
  if (!m) bad('simulation is missing');
  else {
    const all = (m.items || []).map(x => x.id);
    if (all.length !== COUNTS.simItems || new Set(all).size !== all.length) bad('simulation: 6 items with different ids');
    const t = (m.targets || []).map(x => x.id);
    if (t.length !== 2) bad('simulation: exactly 2 targets');
    const placed = t.flatMap(id => (m.bins || {})[id] || []);
    if (placed.length !== all.length || new Set(placed).size !== all.length || !placed.every(id => all.includes(id))) bad('simulation: bins must place every item exactly once');
    if (t.length === 2 && ((m.bins?.[t[0]] || []).length === 0 || (m.bins?.[t[1]] || []).length === 0)) bad('simulation: both bins must hold at least one item');
  }

  if (bank.play) { problems.push(...playProblems(bank.play, {band, activityType})); for (const [k, x] of Object.entries(bank.play)) if (x.visual) { const v = visualProblem(x.visual); if (v) bad(`play ${k}: ${v}`); } }
  // the text rules, for every bilingual text
  for (const {path, value, field, missing} of textsOf(bank)) {
    if (missing) { bad(`${path}: needs {ar, en} with text in both`); continue; }
    const {ar, en} = value;
    // language-neutral text (a number, a sum, a symbol, a line of code: the same characters in both languages) has no language to check
    if (ar === en && words(ar).length <= 8) { if (ARABIC_INDIC.test(ar)) bad(`${path}: Western digits only`); continue; }
    if (ARABIC_INDIC.test(ar) || ARABIC_INDIC.test(en)) bad(`${path}: Western digits only`);
    if (!HAS_ARABIC.test(ar)) bad(`${path}: the Arabic text has no Arabic letters`);
    // an English lesson names the English word itself in its Arabic explanation
    const lesson = domain === 'eng' && /^play .*\.(stem|explain)$/.test(path);
    if (HAS_LATIN_WORD.test(ar) && !lesson) bad(`${path}: a Latin word inside the Arabic text`);
    if (HAS_ARABIC.test(en)) bad(`${path}: Arabic letters inside the English text`);
    if (digits(ar) !== digits(en)) bad(`${path}: numbers differ between Arabic and English`);
    const ratio = ar.length / en.length;
    // a label of a few words may be far shorter in Arabic ("door" is one word with its article)
    const label = path.startsWith('play ') && Math.max(words(ar).length, words(en).length) <= 7;
    if ((ratio < 0.5 || ratio > 1.9) && !label) bad(`${path}: Arabic and English lengths are far apart (${ratio.toFixed(2)})`);
    for (const phrase of LEXICON.banned_ar) if (ar.includes(phrase)) bad(`${path}: banned phrase "${phrase}"`);
    for (const phrase of LEXICON.banned_en) if (en.toLowerCase().includes(phrase.toLowerCase())) bad(`${path}: banned phrase "${phrase}"`);
    for (const re of LEXICON.banned_patterns_regex) if (new RegExp(re, 'i').test(ar + ' ' + en)) bad(`${path}: banned pattern`);
    // length: a sentence of a say or a prompt stays within the band's limit; a say within the say limit
    // a statement may carry its setup ("the robot faces up and the shop is 1 square right") as a second sentence: at most 22 words for band A in all, each sentence within its own limit
    const limit = field === 'say' ? limits.max_say_words : field === 'prompt' ? limits.max_prompt_words : field === 'statement' ? limits.max_words_per_sentence * 2.75 : limits.max_words_per_sentence * (field === 'feedback' ? 1.6 : 1.25);
    for (const lang of ['ar', 'en']) if (words(value[lang]).length > Math.ceil(limit)) bad(`${path}: ${words(value[lang]).length} words in ${lang}, at most ${Math.ceil(limit)} for band ${band}`);
    for (const lang of ['ar', 'en']) for (const sent of sentences(value[lang])) if (words(sent).length > limits.max_words_per_sentence * 1.6) bad(`${path}: a sentence of ${words(sent).length} words in ${lang}`);
    // register: options and hints are simple MSA, so an Egyptian marker word there is a problem
    if (field === 'options' || field === 'hints') for (const w of words(ar)) if (EGYPTIAN.has(w.replace(/[،؟.!:؛]/g, ''))) bad(`${path}: Egyptian word "${w}" in a simple-MSA field`);
  }
  return problems;
}

/** The knowledge cards of a domain as a Map by skill id. */
export function loadCards(domain) {
  return new Map(json(`kit/03_CURRICULUM/knowledge/${domain}.json`).cards.map(c => [c.skill_id, c]));
}
