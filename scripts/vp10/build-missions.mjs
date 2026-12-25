#!/usr/bin/env node
// VP-10: assemble the 16 missions of one level from its bank (scripts/vp10/bank.mjs) and write them as one file the server loads:
//   node scripts/vp10/build-missions.mjs <domain> <level>            -> server/content/missions-v2/<domain>.L<NN>.json   (review.status auto_validated)
//   node scripts/vp10/build-missions.mjs <domain> <level> --publish  -> the same, review.status published (after the reviewers passed the batch)
// The bank is read from content-drafts/vp10/<domain>.L<NN>.bank.json. A mission uses only the activity types the runtime plays for the band,
// and no answer is ever in a payload: keys are stored apart (mission.keys) and the server never sends them.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {bankProblems, loadCards, BAND_OF_LEVEL} from './bank.mjs';
import {CORE, MANY, ODD, ORDER_AS, playStep} from './recipe2.mjs';

const root = new URL('../../', import.meta.url);
const TRUE = {ar: 'صح', en: 'True'}, FALSE = {ar: 'خطأ', en: 'False'};
const bi = (ar, en) => ({ar, en});
const pad = n => String(n).padStart(2, '0');

// ---- small helpers
function rngOf(text) { let s = 0; for (const ch of text) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
function shuffled(items, seed, avoid = null) {
  const rng = rngOf(seed);
  for (let attempt = 0; attempt < 8; attempt++) {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    if (!avoid || out.some((x, i) => (x.id ?? x) !== avoid[i])) return out;
  }
  return [...items].reverse();
}
const pick = (list, i) => list[i % list.length];

export const missionId = specId => {
  const [, domain, level, ...rest] = specId.split('.');
  return `${domain}.${level}.${rest.join('-')}`;
};

// ---- the steps (each returns {step, say?, activity, key})
function Q(band) {
  const ar = band === 'A' || band === 'B';   // prompt register: ar-EG for A and B, MSA for C and D
  return {
    sort: bi(ar ? 'رتّب الجمل: صح ولا خطأ؟' : 'صنّف الجمل: صحيحة أم خاطئة؟', 'Sort the sentences: true or false?'),
    odd: bi(ar ? 'أي جملة مش صح؟' : 'أي جملة غير صحيحة؟', 'Which sentence is not true?'),
    fix: bi(ar ? 'أي جملة محتاجة تصليح؟' : 'أي جملة تحتاج إلى تصحيح؟', 'Which sentence needs fixing?'),
    many: bi(ar ? 'اختار كل الجمل الصح.' : 'اختر كل الجمل الصحيحة.', 'Choose every true sentence.'),
    one: bi(ar ? 'أي جملة صح؟' : 'أي جملة صحيحة؟', 'Which sentence is true?'),
  };
}
const steps = n => ({type: 'flow', data: {steps: n}, alt: bi(`${n} خطوات بالترتيب`, `${n} steps in order`)});
const hintsOf = (list, take = 3) => list.slice(0, take);

function chooseOne(stem, options, answerId, seed, hints) {
  return {type: 'choose_one', payload: {type: 'choose_one', stem, options: shuffled(options.map(o => ({id: o.id, text: o.text})), seed), multi: false}, hints, key: {correct_ids: [answerId]}};
}
function trueFalseWhy(statement, truth, seed, hints, otherWrong) {
  const correct = {id: 'w1', text: statement.why}, wrong = {id: 'w2', text: statement.wrong_why}, extra = otherWrong ? [{id: 'w3', text: otherWrong}] : [];
  return {type: 'true_false_why', payload: {type: 'true_false_why', stem: statement.text, options: [{id: 'true', text: TRUE}, {id: 'false', text: FALSE}], multi: false, why_options: shuffled([correct, wrong, ...extra], seed)}, hints, key: {answer: truth, correct_why_id: 'w1'}, explain: statement.why, ...(statement.visual ? {visual: statement.visual} : {})};
}
function sortStatements(stem, items, seed, hints) {
  const bins = {true: [], false: []};
  for (const x of items) bins[x.id.startsWith('t') ? 'true' : 'false'].push(x.id);
  return {type: 'sort', payload: {type: 'sort', stem, items: shuffled(items.map(x => ({id: x.id, text: x.text})), seed), mode: 'bins', targets: [{id: 'true', text: TRUE}, {id: 'false', text: FALSE}]}, hints, key: {solution: {bins}}, explain: items.find(x => x.id.startsWith('f')).why, explain_items: Object.fromEntries(items.map(x => [x.id, x.why]))};
}
function oddOneOut(stem, options, answerId, seed, hints) {
  return {type: 'odd_one_out', payload: {type: 'odd_one_out', stem, options: shuffled(options.map(o => ({id: o.id, text: o.text})), seed), multi: false}, hints, key: {correct_ids: [answerId]}, explain: options.find(o => o.id === answerId).why};
}
const bare = t => t.replace(/[.؟?!]+$/, '');
const startAndEnd = items => { const a = items[0].text, z = items.at(-1).text; return bi(`نبدأ بـ «${bare(a.ar)}» ونختم بـ «${bare(z.ar)}».`, `Start with “${bare(a.en)}” and end with “${bare(z.en)}”.`); };
function order(stem, items, seed, hints) {
  const ids = items.map(x => x.id);
  return {type: 'order', payload: {type: 'order', stem, items: shuffled(items.map(x => ({id: x.id, text: x.text})), seed, ids), mode: 'order'}, hints, key: {solution: {order: ids}}, explain: startAndEnd(items)};
}
function reflect(stem, band) {
  return {type: 'reflect', payload: {type: 'reflect', stem, mode: band === 'A' || band === 'B' ? 'reflect_faces' : 'reflect_text'}, hints: [], key: {rubric: ['any answer']}, weight: 'none'};
}

// a simulation has no written reasons: each item is explained by the box it belongs to
function simReasons(m) {
  const home = i => m.targets.find(t => m.bins[t.id].includes(i.id));
  const where = i => bi(`مكانه «${bare(home(i).text.ar)}».`, `It belongs to “${bare(home(i).text.en)}”.`);
  const one = m.items[0];
  return {explain: bi(`«${bare(one.text.ar)}» ${where(one).ar}`, `“${bare(one.text.en)}”: ${where(one).en}`), explain_items: Object.fromEntries(m.items.map(i => [i.id, where(i)]))};
}

// ---- the missions of one level
export function buildLevel({domain, level, bank, briefs}) {
  const band = BAND_OF_LEVEL(level);
  const q = Q(band);
  const L = `L${pad(level)}`;
  const out = [];
  const mission = (brief, kind, skillIds, title, objective, mode, built) => {
    const steps = [], keys = {};
    built.forEach((b, i) => {
      const n = i + 1, ref = 'k' + n;
      keys[ref] = b.key;
      steps.push({n, step: b.step, ...(b.say ? {say: b.say} : {}), activity: {type: b.type, payload: b.payload, answer_key_ref: ref, ...(b.hints && b.hints.length ? {hints: b.hints} : {}), evidence_weight: b.weight || 'medium'}, ...(b.visual ? {visual: b.visual} : {}), ...(b.explain ? {explain: b.explain} : {}), ...(b.explain_items ? {explain_items: b.explain_items} : {})});
    });
    const id = missionId(brief.spec_id);
    out.push({
      id, schema_version: 2, version: bank.version || 1, spec_id: brief.spec_id, domain, level, band, kind, skill_ids: skillIds, title, objective,
      ...(brief.companion?.host ? {companion: brief.companion.host} : {}), teaching_mode: mode, estimated_minutes: Math.max(2, Math.min(40, steps.length * 1.5)),
      steps, keys, provenance: {source: 'ai_drafted', license: 'owner', drafted_by_model: 'kiro-draft'}, review: {status: 'auto_validated', gates_passed: ['bank_checks', 'registry_payload', 'no_key_in_payload']},
    });
  };
  const skillOf = brief => brief.skills[0];
  if (bank.play) return buildSecond();

  for (const brief of briefs) {
    if (brief.kind !== 'core_mission') continue;
    const sid = skillOf(brief), s = bank.skills[sid], slot = brief.slot;
    const T = i => s.statements.filter(x => x.id.startsWith('t'))[i % 6], F = i => s.statements.filter(x => x.id.startsWith('f'))[i % 6];
    const seed = missionId(brief.spec_id);
    const sc = i => s.scenarios[i % 6];
    const scenario = (i, step) => ({step, ...chooseOne(sc(i).stem, sc(i).options, sc(i).answer, seed + 'sc' + i, hintsOf(s.hints)), key: {correct_ids: [sc(i).answer]}, explain: sc(i).explain, ...(sc(i).visual ? {visual: sc(i).visual} : {})});
    const tfw = (st, truth, step, i) => ({step, ...trueFalseWhy(st, truth, seed + 'tf' + i, hintsOf(s.hints, 2), pick(s.statements, i * 5 + 3).wrong_why)});
    const title = skillTitle(brief), objective = bi(brief.objective.ar, brief.objective.en);
    let built = [];
    if (slot === 'learn') {
      built = [
        {step: 'hook', say: s.intro, ...scenario(0, 'hook')},
        {step: 'explore', say: s.worked, ...tfw(F(0), false, 'explore', 0)},
        {step: 'try', ...sortStatements(q.sort, [T(0), T(1), T(2), F(1), F(2), F(3)], seed + 'so', hintsOf(s.hints, 2))},
        {step: 'try', ...scenario(1, 'try')},
        {step: 'reflect', ...reflect(s.reflect[0], band)},
      ];
    } else if (slot === 'practice') {
      built = [
        {step: 'try', ...tfw(T(3), true, 'try', 1)}, {step: 'try', ...tfw(F(4), false, 'try', 2)},
        {step: 'try', ...scenario(2, 'try')},
        {step: 'try', ...order(s.sequences[0].stem, s.sequences[0].items, seed + 'or0', hintsOf(s.hints, 2))},
        {step: 'try', ...tfw(T(4), true, 'try', 3)},
        {step: 'reflect', ...reflect(s.reflect[1], band)},
      ];
    } else if (slot === 'apply') {
      built = [
        {step: 'apply', ...scenario(3, 'apply')},
        {step: 'apply', ...oddOneOut(q.odd, [T(2), T(4), T(5), F(5)], F(5).id, seed + 'od', hintsOf(s.hints, 2)), key: {correct_ids: [F(5).id]}},
        {step: 'apply', ...sortStatements(q.sort, [T(5), T(3), T(0), F(0), F(4), F(5)], seed + 'so2', hintsOf(s.hints, 2))},
        {step: 'apply', ...order(s.sequences[1].stem, s.sequences[1].items, seed + 'or1', hintsOf(s.hints, 2))},
        {step: 'reflect', ...reflect(s.reflect[0], band)},
      ];
    } else {
      built = [
        {step: 'try', ...scenario(4, 'try')},
        {step: 'try', ...oddOneOut(q.one, [T(1), F(1), F(3), F(5)], T(1).id, seed + 'od2', hintsOf(s.hints, 2)), key: {correct_ids: [T(1).id]}},
        {step: 'apply', ...scenario(5, 'apply')},
        {step: 'explain_why', ...tfw(F(2), false, 'explain_why', 4)},
        {step: 'apply', ...order(s.sequences[0].stem, s.sequences[0].items, seed + 'or2', hintsOf(s.hints, 2))},
        {step: 'reflect', ...reflect(s.reflect[1], band)},
      ];
    }
    mission(brief, slot, [sid], title, objective, slot === 'learn' ? 'worked_example' : slot === 'practice' ? 'practice' : 'interleaved', built);
  }

  const recap = (i, seed) => { const sid = Object.keys(bank.skills)[i % 3], s = bank.skills[sid]; const st = s.statements.filter(x => x.id.startsWith(i % 2 ? 't' : 'f'))[i % 6]; return trueFalseWhy(st, !!(i % 2), seed + 'rc' + i, s.hints.slice(0, 2), s.statements[(i * 5 + 3) % 12].wrong_why); };
  for (const brief of briefs) {
    if (brief.kind === 'core_mission') continue;
    const seed = missionId(brief.spec_id);
    const allSkills = Object.keys(bank.skills);
    const title = skillTitle(brief), objective = bi(brief.objective.ar, brief.objective.en);
    if (brief.kind === 'level_project') {
      const p = bank.project;
      mission(brief, 'project', allSkills, bi(p.title.ar, p.title.en), objective, 'project', [
        {step: 'hook', say: p.stem, ...recap(0, seed)},
        {step: 'make_submit', ...order(p.stem, p.steps, seed + 'pj', p.hints.slice(0, 2))},
        {step: 'apply', ...recap(1, seed)},
        {step: 'apply', ...recap(2, seed)},
        {step: 'reflect', ...reflect(bank.skills[allSkills[0]].reflect[0], band)},
      ]);
    } else if (brief.kind === 'situation') {
      const idx = /situation(\d)/.exec(brief.spec_id)?.[1] === '2' ? 1 : 0;
      const x = bank.situations[idx];
      mission(brief, 'situation', brief.skills, bi(x.title.ar, x.title.en), objective, 'guided_explore', [
        {step: 'hook', say: x.stem, ...chooseOne(x.stem, x.options, x.answer, seed + 'st', bank.skills[allSkills[0]].hints.slice(0, 2)), key: {correct_ids: [x.answer]}, explain: x.explain, ...(x.visual ? {visual: x.visual} : {})},
        {step: 'explain_why', ...recap(idx + 3, seed)},
        {step: 'apply', ...recap(idx + 4, seed)},
        {step: 'reflect', ...reflect(bank.skills[allSkills[idx]].reflect[1], band)},
      ]);
    } else {
      const m = bank.simulation;
      const items = m.items.map(i => ({id: i.id, text: i.text}));
      const bins = {}; for (const t of m.targets) bins[t.id] = m.bins[t.id];
      mission(brief, 'situation', brief.skills, bi(m.title.ar, m.title.en), objective, 'guided_explore', [
        {step: 'explore', say: m.stem, type: 'sort', payload: {type: 'sort', stem: m.stem, items: shuffled(items, seed + 'sim'), mode: 'bins', targets: m.targets.map(t => ({id: t.id, text: t.text}))}, hints: m.hints.slice(0, 2), key: {solution: {bins}}, ...simReasons(m), ...(m.visual ? {visual: m.visual} : {})},
        {step: 'apply', ...recap(5, seed)},
        {step: 'apply', ...recap(6, seed)},
        {step: 'reflect', ...reflect(bank.skills[allSkills[2]].reflect[0], band)},
      ]);
    }
  }
  return out;

  // the second recipe (recipe2.mjs): more kinds of doing, every text once
  function buildSecond() {
    const play = (key, seed, hints) => playStep(bank.play[key], seed + key, {shuffled, hints});
    for (const brief of briefs) {
      const seed = missionId(brief.spec_id), title = skillTitle(brief), objective = bi(brief.objective.ar, brief.objective.en), all = Object.keys(bank.skills);
      if (brief.kind === 'core_mission') {
        const sid = skillOf(brief), s = bank.skills[sid], short = sid.slice(-2), two = hintsOf(s.hints, 2);
        const st = id => s.statements.find(x => x.id === id);
        // a clever guesser takes the longest choice, so the scenes and the odd sentence where that works come last
        const longest = (list, right) => list.every(o => o === right || o.text.ar.length < right.text.ar.length);
        const scenes = [...s.scenarios].sort((a, b) => longest(a.options, a.options.find(o => o.id === a.answer)) - longest(b.options, b.options.find(o => o.id === b.answer)));
        const other = ['f6', 'f3', 'f2', 'f4'].find(id => !longest([...ODD.same.map(st), st(id)], st(id))) || 'f6', wrongTwo = ['f2', 'f4', 'f6', 'f3'].filter(id => id !== other).slice(0, 2);
        const scene = i => ({...chooseOne(scenes[i - 1].stem, scenes[i - 1].options, scenes[i - 1].answer, seed + 'c' + i, hintsOf(s.hints)), explain: scenes[i - 1].explain, ...(scenes[i - 1].visual ? {visual: scenes[i - 1].visual} : {})});
        const reasons = {f1: 't1', t4: 't2', f5: 't3', 4: ['f2', 't5'], 5: ['f4', 't6']}; // wrong reasons come from statements that ask nothing else
        const make = what => {
          if (/^c\d$/.test(what)) return scene(Number(what[1]));
          if (what.startsWith('play')) return play(`${short}.${what[4]}`, seed, two);
          if (what.startsWith('tf:')) { const x = st(what.slice(3)); return trueFalseWhy(x, x.id.startsWith('t'), seed + x.id, two, band === 'A' ? null : st(reasons[x.id]).wrong_why); }
          if (what === 'odd') { const x = st(other); return {...oddOneOut(q.odd, [...ODD.same.map(st), x], x.id, seed + 'od', two), explain: x.why}; }
          if (what === 'fix') { const x = st(wrongTwo[0]); return {...oddOneOut(q.fix, [...MANY.right.map(st), x], x.id, seed + 'fx', two), explain: x.why}; }
          if (what === 'many') { const right = MANY.right.map(st), wrong = wrongTwo.map(st); return {type: 'choose_many', payload: {type: 'choose_many', stem: q.many, options: shuffled([...right, ...wrong].map(o => ({id: o.id, text: o.text})), seed + 'mn'), multi: true}, hints: two, key: {correct_ids: MANY.right}, explain: wrong[0].why}; }
          if (what.startsWith('order')) { const x = s.sequences[Number(what[5]) - 1], as = band === 'A' ? 'order' : what === 'order2' ? ORDER_AS[domain] : 'order', o = order(x.stem, x.items, seed + what, two); return {...o, type: as, payload: {...o.payload, type: as}, ...(band === 'A' ? {visual: steps(x.items.length)} : {})}; }
          const c = scenes[Number(what[3]) - 1], [a, b] = reasons[what[3]]; // choose, then give the reason
          return {type: 'choose_with_reason', payload: {type: 'choose_with_reason', stem: c.stem, options: shuffled(c.options.map(o => ({id: o.id, text: o.text})), seed + what), reasons: shuffled([{id: 'r1', text: c.explain}, {id: 'r2', text: st(a).wrong_why}, {id: 'r3', text: st(b).wrong_why}], seed + what + 'r')}, hints: two, key: {correct_id: c.answer, reason_quality: {r1: 'strong', r2: 'none', r3: 'none'}}, explain: c.explain, ...(c.visual ? {visual: c.visual} : {})};
        };
        const built = CORE[band === 'A' ? 'short' : 'long'][brief.slot].map(([step, what], i) => ({step, ...(brief.slot === 'learn' && i < 2 ? {say: i ? s.worked : s.intro} : {}), ...make(what)}));
        mission(brief, brief.slot, [sid], title, objective, {learn: 'worked_example', practice: 'practice'}[brief.slot] || 'interleaved', [...built, {step: 'reflect', ...reflect(s.reflect[brief.slot === 'learn' || brief.slot === 'apply' ? 0 : 1], band)}]);
        continue;
      }
      const h = bank.skills[all[0]].hints.slice(0, 2);
      // ages 7 and 8: the second sequence of each skill is played here, so a core mission stays short to read
      const second = i => { if (band !== 'A') return []; const k = bank.skills[all[i]], x = k.sequences[1]; return [{step: 'apply', ...order(x.stem, x.items, seed + 'q2', hintsOf(k.hints, 2)), visual: steps(x.items.length)}]; };
      if (brief.kind === 'level_project') {
        const p = bank.project;
        mission(brief, 'project', all, p.title, objective, 'project', [
          {step: 'hook', ...play('project.1', seed, h)},
          {step: 'make_submit', ...order(p.stem, p.steps, seed + 'pj', p.hints.slice(0, 2)), ...(band === 'A' ? {visual: steps(p.steps.length)} : {})},
          {step: 'apply', ...play('project.2', seed, h)},
          {step: 'reflect', ...reflect(bank.skills[all[0]].reflect[0], band)}]);
      } else if (brief.kind === 'situation') {
        const i = /situation(\d)/.exec(brief.spec_id)?.[1] === '2' ? 1 : 0, x = bank.situations[i];
        const first = {step: 'hook', ...chooseOne(x.stem, x.options, x.answer, seed + 'st', h), explain: x.explain, ...(x.visual ? {visual: x.visual} : {})}, then = {step: 'apply', ...play(`x.${i + 1}`, seed, h)};
        mission(brief, 'situation', brief.skills, x.title, objective, 'guided_explore', [first, then, ...second(i), {step: 'reflect', ...reflect(bank.skills[all[i]].reflect[1], band)}]);
      } else {
        const m = bank.simulation, bins = Object.fromEntries(m.targets.map(t => [t.id, m.bins[t.id]])), type = band === 'A' ? 'sort' : 'categorize_table';
        mission(brief, 'situation', brief.skills, m.title, objective, 'guided_explore', [
          {step: 'explore', type, payload: {type, stem: m.stem, items: shuffled(m.items.map(i => ({id: i.id, text: i.text})), seed + 'sim'), mode: 'bins', targets: m.targets}, hints: m.hints.slice(0, 2), key: {solution: {bins}}, ...simReasons(m), ...(m.visual ? {visual: m.visual} : {})},
          {step: 'apply', ...play('sim.1', seed, h)}, ...second(2),
          {step: 'reflect', ...reflect(bank.skills[all[2]].reflect[0], band)}]);
      }
    }
    return out;
  }

  function skillTitle(brief) {
    const first = bank.skills[brief.skills[0]];
    const t = brief.titles || null;
    return t || bi(brief.__titleAr, brief.__titleEn) || first.intro;
  }
}

// ---- the command
function readJsonl(rel) { return readFileSync(new URL(rel, root), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); }
export function briefsOf(domain, level) {
  const catalog = JSON.parse(readFileSync(new URL('server/content/curriculum/catalog.json', root), 'utf8')).items.filter(e => e.domain === domain && e.level === level);
  const byId = new Map(catalog.map(e => [e.id, e]));
  return readJsonl('kit/03_CURRICULUM/briefs/briefs.jsonl').filter(b => b.domain === domain && b.level === level).map(b => ({...b, __titleAr: byId.get(b.spec_id).titleAr, __titleEn: byId.get(b.spec_id).titleEn}));
}
export function bankPath(domain, level) { return new URL(`content-drafts/vp10/${domain}.L${pad(level)}.bank.json`, root); }
export function outPath(domain, level) { return new URL(`server/content/missions-v2/${domain}.L${pad(level)}.json`, root); }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [domain, levelText] = process.argv.slice(2), level = Number(levelText), publish = process.argv.includes('--publish');
  if (!domain || !Number.isInteger(level)) { console.error('usage: node scripts/vp10/build-missions.mjs <domain> <level> [--publish]'); process.exit(2); }
  const bank = JSON.parse(readFileSync(bankPath(domain, level), 'utf8'));
  const problems = bankProblems(bank, {domain, level, cards: loadCards(domain)});
  if (problems.length) { console.error(problems.length + ' problems in the bank:\n' + problems.join('\n')); process.exit(1); }
  const missions = buildLevel({domain, level, bank, briefs: briefsOf(domain, level)});
  if (publish) for (const m of missions) m.review = {...m.review, status: 'published'};
  mkdirSync(new URL('server/content/missions-v2/', root), {recursive: true});
  writeFileSync(outPath(domain, level), JSON.stringify(missions) + '\n');
  console.log(`wrote ${missions.length} missions for ${domain} level ${level} (${publish ? 'published' : 'auto_validated'})`);
}
