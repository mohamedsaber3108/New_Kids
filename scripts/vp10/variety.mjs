#!/usr/bin/env node
// VP-11 (step 12): the numbers of a level, and the rules of docs/execution/v6/specs/CONTENT.md section 1.
//   node scripts/vp10/variety.mjs                 every level: one line each, exit 1 when a level that is not a known exception breaks a rule
//   node scripts/vp10/variety.mjs <domain> <level> all the numbers of one level
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {activityType} from '../../server/engines/activities/registry.mjs';

const root = new URL('../../', import.meta.url);
/** Levels built with the first recipe. A repaired level is taken off this list (step 14: level 1; step 15: the others). */
export const KNOWN_EXCEPTIONS = {from: 2, to: 14};
export const WORLD_TYPES = {
  code: ['parsons', 'predict_output', 'order'], math: ['estimate', 'equation_build', 'pattern_build', 'match'], eng: ['sentence_puzzle', 'cloze', 'match', 'listen_choose', 'write_short'],
  ai: ['categorize_table', 'choose_with_reason', 'predict_output'], ct: ['argument_puzzle', 'rank', 'choose_with_reason'], ent: ['plan_builder', 'rank', 'estimate', 'categorize_table'], life: ['timeline', 'plan_builder', 'choose_with_reason'],
};
const words = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const TWO_WAY = a => a.type.startsWith('true_false') || (a.type === 'sort' && a.payload.targets.length === 2 && a.payload.targets.every(t => ['true', 'false'].includes(t.id)));

/** Every text a child reads in a step, except the hints. */
function textsOf(step) {
  const p = step.activity.payload, out = [step.say, p.stem, step.activity.prompt];
  for (const k of ['options', 'why_options', 'reasons', 'items', 'palette', 'targets']) for (const o of p[k] || []) out.push(o.text);
  for (const f of p.fields || []) out.push(f.label);
  return out.filter(Boolean);
}

export function measure(missions) {
  const {domain, level, band} = missions[0], graded = missions.flatMap(m => m.steps.filter(s => s.activity.type !== 'reflect').map(s => ({m, s, a: s.activity})));
  const count = (list, key) => { const c = {}; for (const x of list) { const k = key(x); c[k] = (c[k] || 0) + 1; } return c; };
  const types = count(graded, g => (TWO_WAY(g.a) ? 'judgement' : g.a.type));
  const [topType, top] = Object.entries(types).sort((x, y) => y[1] - x[1])[0];
  let choices = 0, longest = 0;
  for (const {m, a} of graded) {
    if (!['choose_one', 'odd_one_out', 'choose_with_reason'].includes(a.type)) continue;
    const key = m.keys[a.answer_key_ref], right = a.payload.options.find(o => o.id === (key.correct_id ?? key.correct_ids[0]));
    choices++;
    if (a.payload.options.every(o => o === right || o.text.ar.length < right.text.ar.length)) longest++;
  }
  // a text that is the same in both languages (a number, a sign, an English word to learn) may come again,
  // and so may the closing question of a mission
  const long = graded.flatMap(g => textsOf(g.s)).filter(t => t.ar !== t.en && words(t.ar) > 2);
  const stems = count(graded, g => g.a.payload.stem.ar);
  const repeated = Object.entries(count(long, t => t.ar)).filter(([t, n]) => n > 1 && !stems[t]).map(([t]) => t);
  const read = missions.map(m => m.steps.reduce((n, s) => n + textsOf(s).reduce((k, t) => k + words(t.ar), 0), 0));
  // listen_choose needs a voice that every device has: it does not count until then
  const row = WORLD_TYPES[domain].filter(t => t !== 'listen_choose' && (activityType(t).bands?.includes(band) ?? true));
  return {
    domain, level, band, graded: graded.length, types, kinds: Object.keys(types).length, topType, topShare: top / graded.length,
    world: row.filter(t => types[t]).length, worldNeeded: Math.min(4, row.length),
    longestShare: choices ? longest / choices : 0, repeated, topStem: Math.max(...Object.values(stems)),
    words: Math.round(read.reduce((a, b) => a + b, 0) / read.length), wordsMax: Math.max(...read), longestMissions: missions.map((m, i) => [m.id, read[i]]).filter(x => x[1] > 90),
    pictures: missions.flatMap(m => m.steps).filter(s => s.visual).length / missions.flatMap(m => m.steps).length,
    unexplained: graded.filter(g => !(g.s.explain?.ar && g.s.explain?.en)).length,
    sameSequence: Math.max(...Object.values(count(missions, m => m.steps.map(s => s.activity.type).join('>')))),
    twoJudgements: missions.filter(m => m.steps.filter(s => TWO_WAY(s.activity)).length > 1).length,
  };
}

export function broken(r) {
  const out = [], rule = (ok, text) => { if (!ok) out.push(text); };
  rule(r.kinds >= 8, `${r.kinds} types, at least 8`);
  rule(r.world >= r.worldNeeded, `${r.world} types of the world, at least ${r.worldNeeded}`);
  rule(r.topShare <= 0.25, `${r.topType} is ${Math.round(r.topShare * 100)}% of the graded steps, at most 25%`);
  rule(!r.repeated.length, `${r.repeated.length} texts come more than once: ${r.repeated.slice(0, 3).join(' | ')}`);
  rule(r.longestShare <= 0.35, `the right choice is the longest in ${Math.round(r.longestShare * 100)}%, at most 35%`);
  rule(r.topStem <= 3, `one question sentence is used ${r.topStem} times, at most 3`);
  rule(!r.unexplained, `${r.unexplained} graded steps have no reason`);
  if (r.band === 'A') { rule(r.wordsMax <= 90, `a mission has ${r.wordsMax} words, at most 90`); rule(r.pictures >= 0.5, `${Math.round(r.pictures * 100)}% of the steps have a picture, at least 50%`); }
  if (r.band === 'B') rule(r.wordsMax <= 120, `a mission has ${r.wordsMax} words, at most 120`);
  rule(r.sameSequence <= 3, `one sequence of types is used ${r.sameSequence} times, at most 3`);
  rule(!r.twoJudgements, `${r.twoJudgements} missions have more than one judgement`);
  return out;
}

const read = (domain, level) => JSON.parse(readFileSync(new URL(`server/content/missions-v2/${domain}.L${String(level).padStart(2, '0')}.json`, root), 'utf8'));
export const isException = level => level >= KNOWN_EXCEPTIONS.from && level <= KNOWN_EXCEPTIONS.to;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [domain, level] = process.argv.slice(2);
  if (domain) { const r = measure(read(domain, Number(level))); console.log(JSON.stringify(r, null, 1)); console.log(broken(r).join('\n') || 'every rule is kept'); process.exit(broken(r).length ? 1 : 0); }
  let bad = 0;
  for (const name of readdirSync(new URL('server/content/missions-v2/', root)).sort()) {
    const [, d, l] = /^([a-z]+)\.L(\d\d)\.json$/.exec(name) || []; if (!d) continue;
    const r = measure(read(d, Number(l))), b = broken(r), known = isException(Number(l));
    if (b.length && !known) bad++;
    console.log(`${name} types ${r.kinds}, judgement ${Math.round((r.types.judgement || 0) / r.graded * 100)}%, longest ${Math.round(r.longestShare * 100)}%, words ${r.words} (max ${r.wordsMax}), pictures ${Math.round(r.pictures * 100)}%: ${b.length ? b.length + ' rules broken' + (known ? ' (known exception)' : ': ' + b.join('; ')) : 'ok'}`);
  }
  process.exit(bad ? 1 : 0);
}
