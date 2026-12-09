// build_briefs.mjs — turns every mission spec (2,688) into a FULL mission brief that leaves nothing to guess.
// Inputs (all in the kit): specs/*.jsonl, skills.json, knowledge/<domain>.json (locked teaching truth per skill),
// evidence/mission_design_rules.json, evidence/standards_alignment.csv, 06_ENGINES/engine_registry.json,
// 09_DATA/layout_archetypes.json, 09_DATA/voice_casting.json, 09_DATA/avatars/avatar_tokens.json (optional).
// Outputs: briefs/briefs.jsonl (machine form, one line per spec) and briefs/<domain>/L<NN>.md (human form, 16 briefs per level).
// Run: node 03_CURRICULUM/build_briefs.mjs   (exit 1 on any missing knowledge card or broken reference)
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)); const KIT = join(HERE, '..');
const J = (p) => JSON.parse(readFileSync(join(KIT, p), 'utf8'));
const opt = (p) => (existsSync(join(KIT, p)) ? J(p) : null);
const errors = []; const E = (m) => errors.push(m);

const specs = ['missions', 'projects', 'situations', 'simulations'].flatMap((f) => readFileSync(join(HERE, 'specs', `${f}.jsonl`), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
const skills = Object.fromEntries(J('03_CURRICULUM/skills.json').skills.map((s) => [s.id, s]));
const DOMAINS = ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life'];
const cards = {}; for (const d of DOMAINS) { const k = opt(`03_CURRICULUM/knowledge/${d}.json`); if (!k) { E(`knowledge/${d}.json missing`); continue; } for (const c of k.cards) cards[c.skill_id] = c; }
const engines = Object.fromEntries(J('06_ENGINES/engine_registry.json').engines.map((e) => [e.id, e.name_en || e.name]));
const ARCH = J('09_DATA/layout_archetypes.json').type_to_archetype;
const rulesFile = opt('03_CURRICULUM/evidence/mission_design_rules.json'); const RULES = rulesFile ? (rulesFile.rules || rulesFile) : [];
const casting = opt('09_DATA/voice_casting.json'); const avatarTokens = opt('09_DATA/avatars/avatar_tokens.json');
const standards = {}; if (existsSync(join(HERE, 'evidence', 'standards_alignment.csv'))) {
  const rows = readFileSync(join(HERE, 'evidence', 'standards_alignment.csv'), 'utf8').trim().split(/\r?\n/); const parse = (l) => { const o = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(cur); cur = ''; } else cur += ch; } o.push(cur); return o; };
  const h = parse(rows[0]); for (const r of rows.slice(1)) { const v = parse(r); const o = Object.fromEntries(h.map((k, i) => [k.trim(), (v[i] || '').trim()])); standards[`${o.domain}.${String(o.level).padStart(2, '0')}`] = o; } }

// ---- fixed pedagogy maps (from 04_MISSION_ENGINE/01_mission_grammar_v2.md and 06_ENGINES) ----
const MODE = {
  faded_examples: 'Explore = full worked example from the knowledge card, then the same problem with the last step blank, then with two steps blank (fading). The child completes only the blanks.',
  self_correcting: 'Explore = the child tries first; each wrong step shows immediate, specific feedback tied to the misconception it reveals, and the child fixes it before moving on.',
  phenomenon: 'Explore = show a surprising real-life phenomenon from the transfer context, ask "why?", then reveal the key idea step by step.',
  mastery_gate: 'Explore = short recap of the key idea; Try items must reach the success criterion before the mission completes; otherwise E30 inserts an easier item and a worked example.',
  interleave: 'Try mixes this skill with 1–2 earlier skills from the same domain (prerequisites first) so the child must choose the right strategy, not repeat one.',
  productive_failure: 'Explore = an open problem the child attempts before instruction (wrong answers expected and welcome); then the companion compares attempts with the correct method.',
  socratic: 'Explore = 3–5 short guiding questions from the companion; the child answers each; the key idea is stated by the child, then confirmed.',
  dialogic_reading: 'Explore = a short story read aloud with pauses for predict / point / retell prompts (CROWD prompts).',
  company_program: 'Explore = a mini company scenario: the child plays a role, makes one business decision, sees its effect.',
  thinking_routines: 'Explore = a named routine (See-Think-Wonder, Claim-Support-Question) applied to the context.',
  cpa: 'Explore = Concrete (manipulative) -> Representational (picture/diagram) -> Abstract (numbers/symbols), one screen each.',
  project_cycle: 'Explore = brief, plan, make, test, improve, present; rubric shown before making.' };
const SLOT_GOAL = { learn: 'introduce the key idea', practice: 'varied repetition to accuracy >= 70%', apply: 'transfer to a new real-life context', challenge: 'independent depth with no hints' };
const EMO = { hook: 'surprised', predict: 'thinking', explore: 'thinking', try: 'encouraging', hint: 'calm_concern', apply: 'happy', explain: 'thinking', make: 'encouraging', reflect: 'proud', correct: 'happy', wrong: 'encouraging' };
const ENG = { hook: ['E16', 'E26', 'E20'], predict: ['E10', 'E02'], explore: ['E30', 'E33'], try: ['E10', 'E11', 'E07', 'E02'], hint: ['E08'], apply: ['E10', 'E11', 'E07'], explain: ['E10', 'E18'], make: ['E13', 'E18'], reflect: ['E16', 'E04', 'E05', 'E22'] };
const noBand = { A: ['predict'], B: [], C: [], D: [] };
for (const ids of Object.values(ENG)) for (const id of ids) if (!engines[id]) E(`engine ${id} not in registry`);

// rules from evidence/mission_design_rules.json chosen per mission: universal + slot + teaching mode + domain
const R_ALL = ['MDR-07', 'MDR-07b', 'MDR-08', 'MDR-09', 'MDR-10', 'MDR-11', 'MDR-12', 'MDR-13', 'MDR-14', 'MDR-17', 'MDR-17b', 'MDR-24', 'MDR-32', 'MDR-33', 'MDR-36'];
const R_SLOT = { learn: ['MDR-05', 'MDR-09b'], practice: ['MDR-01', 'MDR-02', 'MDR-03', 'MDR-04'], apply: ['MDR-18x', 'MDR-20'], challenge: ['MDR-05b', 'MDR-16', 'MDR-20'], level_project: ['MDR-20', 'MDR-32'], situation: ['MDR-31', 'MDR-18x'], simulation: ['MDR-06', 'MDR-18x'] };
const R_MODE = { faded_examples: ['MDR-05'], productive_failure: ['MDR-06'], interleave: ['MDR-04'], mastery_gate: ['MDR-16'], cpa: ['MDR-21'], socratic: ['MDR-18x'], thinking_routines: ['MDR-31'] };
const R_DOM = { math: ['MDR-21', 'MDR-22'], eng: ['MDR-25', 'MDR-26'], code: ['MDR-27'], ai: ['MDR-28'], ent: ['MDR-29'], life: ['MDR-30'], ct: ['MDR-31'] };
function rulesFor(spec) {
  const ids = new Set(Array.isArray(RULES) ? RULES.map((r) => r.id) : []);
  const want = [...new Set([...(R_SLOT[spec.slot || spec.kind] || []), ...(R_MODE[spec.teaching_mode] || []), ...(R_DOM[spec.domain] || []), ...R_ALL])];
  for (const w of want) if (!ids.has(w)) E(`design rule ${w} not in mission_design_rules.json`);
  if (spec.domain === 'eng' && spec.level === 5) want.push('MDR-23');
  return want;
}
const voiceOf = (id) => { if (!casting) return null; const list = casting.characters || casting; const c = Array.isArray(list) ? list.find((x) => x.id === id) : list[id]; return c ? (c.timbre || c.voice_id || id) : null; };

function stepsFor(spec, card, sk) {
  const band = spec.band; const S = [];
  const add = (key, purpose, extra = {}) => { if (noBand[band].includes(key)) return; S.push({ n: S.length + 1, step: key, purpose, avatar_emotion: EMO[key], engines: ENG[key], ...extra }); };
  const primary = spec.activities?.primary; const secondary = spec.activities?.secondary;
  add('hook', `Curiosity question in context "${spec.context_theme_en}" that points at the key idea without stating it`, { voice: 'host companion, 1 line' });
  add('predict', 'Child predicts the outcome before the explanation (one tap choice)');
  add('explore', MODE[spec.teaching_mode] || 'Guided explanation of the key idea', { uses: ['knowledge.worked_example', 'knowledge.concrete_representation'] });
  add('try', `Primary activity "${primary}" (${ARCH[primary] || '?'}) — every distractor maps to one misconception id`, { activity_type: primary, archetype: ARCH[primary], item_count: spec.slot === 'practice' ? [6, 10] : [1, 3], target_p_correct: spec.difficulty_target_p_correct });
  if (spec.slot !== 'challenge') add('hint', 'Hint ladder (only when stuck): 1 attention, 2 strategy, 3 partial worked step, 4 near-complete (never the answer)', { rungs: spec.constraints?.hints_ladder ?? 4 });
  if (secondary) add('apply', `Secondary activity "${secondary}" (${ARCH[secondary] || '?'}) in a transfer context`, { activity_type: secondary, archetype: ARCH[secondary], context_from: 'knowledge.transfer_contexts' });
  add('explain', band === 'A' ? 'Explain-why by picking a picture reason' : 'Explain-why in the child\'s own words (short)', { free_text: spec.constraints?.free_text });
  if (['apply', 'challenge'].includes(spec.slot)) add('make', 'Make / submit a small product saved to the portfolio');
  add('reflect', 'Reflection: what worked and what to improve; mastery + review scheduling update', { companion: ['A', 'B'].includes(band) ? 'nour' : spec.companion?.host });
  return S;
}

// Activity fit (v5 review #4): specialised types are kept only when the skill (name + concrete representation) is about them.
const FIT = {
  fraction_bars: /fraction|half|halves|third|quarter|equivalent|denominator|numerator/i,
  base_ten_blocks: /place value|tens|hundreds|thousands|count|number sense|regroup|carry|borrow|add|subtract/i,
  geometry_construct: /shape|angle|geometr|triangle|polygon|circle|symmetr|reflect|rotat|translat|construct|perpendicular|parallel|3d|solid|net/i,
  graph_plot: /graph|coordinate|plot|chart|data|linear|function|slope|grid|axis|statistic/i,
  area_model: /area|multipl|array|distribut|factor|times table|product/i,
  number_line: /number line|integer|negative|decimal|round|compare|order|fraction|estimat|count|time|measure|distance/i,
  bar_model: /word problem|ratio|percent|proportion|part|whole|compare|money|price|equation|fraction|share|divid/i,
  physics_sim: /force|motion|energy|gravity|speed|physic|machine|light|sound|heat/i,
  circuit_logic: /circuit|logic|boolean|condition|if\b|gate|true|false/i };
const CONSTRUCTIVE_GEN = { number_line: 'gen.math.number_line', base_ten_blocks: 'gen.math.place_value', fraction_bars: 'gen.math.fractions', bar_model: 'gen.math.bar_model', area_model: 'gen.math.area_model', graph_plot: 'gen.math.graph', geometry_construct: 'gen.math.geometry' };
const FALLBACK = { math: ['bar_model', 'number_line', 'choose_with_reason'], default: ['choose_with_reason'] };
function fitActivity(type, spec, sks, cs) {
  if (!type || !FIT[type]) return { type, changed: false };
  const text = sks.map((x) => x?.name_en || '').join(' ') + ' ' + cs.map((c) => c?.concrete_representation || '').join(' ');
  if (FIT[type].test(text)) return { type, changed: false };
  const pool = Object.keys(FIT).filter((t) => (spec.domain === 'math' ? !['physics_sim', 'circuit_logic'].includes(t) : t === type) && FIT[t].test(text));
  const alt = type === 'physics_sim' ? 'explore_sim' : pool[0] || (FALLBACK[spec.domain] || FALLBACK.default).find((t) => t !== type);
  return { type: alt, changed: true, from: type };
}

function brief(spec) {
  const ids = spec.skill_id ? [spec.skill_id] : spec.skill_ids || [];
  const sk = ids.map((i) => skills[i]); const cs = ids.map((i) => cards[i]);
  ids.forEach((i, k) => { if (!sk[k]) E(`${spec.spec_id}: unknown skill ${i}`); if (!cs[k]) E(`${spec.spec_id}: no knowledge card for ${i}`); });
  const card = cs[0] || {}; const L = String(spec.level).padStart(2, '0');
  const overrides = [];
  if (spec.activities) { spec = { ...spec, activities: { ...spec.activities } }; for (const k of ['primary', 'secondary']) { const f = fitActivity(spec.activities[k], spec, sk, cs); if (f.changed) { overrides.push({ slot: k, from: f.from, to: f.type }); spec.activities[k] = f.type; } } }
  if (spec.activity) { const f = fitActivity(spec.activity, spec, sk, cs); if (f.changed) { overrides.push({ slot: 'simulation', from: f.from, to: f.type }); spec = { ...spec, activity: f.type, family: 'S2_system' }; } }
  if (overrides.some((o) => o.slot === 'primary') && spec.generator) { const t = spec.activities.primary; const tpl = `tpl.${t}.${spec.slot}`;
    spec = { ...spec, generator: CONSTRUCTIVE_GEN[t] ? { kind: 'CONSTRUCTIVE', id: CONSTRUCTIVE_GEN[t] } : existsSync(join(KIT, '05_CONTENT_FACTORY', 'templates', `${tpl}.json`)) ? { kind: 'TEMPLATE_FAMILY', template: tpl } : existsSync(join(KIT, '05_CONTENT_FACTORY', 'templates', `tpl.${t}.learn.json`)) ? { kind: 'TEMPLATE_FAMILY', template: `tpl.${t}.learn` } : (E(`${spec.spec_id}: no template for fitted type ${t}`), spec.generator) }; }
  const ME = card.mastery_evidence || [];
  const OBJ = { learn: card.key_idea_en && `By the end the child can say: "${card.key_idea_en}"`, practice: ME[0] && `Accurately and repeatedly: ${ME[0]}`, apply: ME[1] && `In a new real-life context (${spec.context_theme_en}): ${ME[1]}`, challenge: ME[ME.length - 1] && `Independently, with no hints: ${ME[ME.length - 1]}` };
  const b = {
    brief_version: 'brief@5.0', spec_id: spec.spec_id, family_id: spec.family_id, kind: spec.kind, slot: spec.slot || spec.kind, domain: spec.domain, level: spec.level, band: spec.band, ages: spec.ages,
    skills: ids, goal: SLOT_GOAL[spec.slot] || spec.focus || spec.deliverable || spec.family,
    activity_overrides: overrides, objective: { en: OBJ[spec.slot] || (card.key_idea_en ? `By the end the child can say: "${card.key_idea_en}"` : spec.objective_en), ar: card.key_idea_ar ? `في الآخر الطفل يقدر يقول: «${card.key_idea_ar}»` : spec.objective_ar },
    why_it_matters: { en: card.why_it_matters_en, ar: card.why_it_matters_ar },
    success_criterion: spec.success_criterion_en || (spec.rubric ? `Rubric ${spec.rubric_levels} levels: ${spec.rubric.join('; ')}` : spec.debrief || spec.scoring),
    mastery_evidence: card.mastery_evidence, prerequisite_check: card.prerequisite_check, prerequisites: ids.flatMap((i) => skills[i]?.prerequisites || []),
    misconceptions_targeted: cs.flatMap((c) => (c?.misconceptions || []).map((m) => m.id)),
    vocabulary: card.vocabulary, context: { en: spec.context_theme_en, ar: spec.context_theme_ar }, teaching_mode: spec.teaching_mode, teaching_mode_rule: MODE[spec.teaching_mode],
    steps: spec.kind === 'core_mission' ? stepsFor(spec, card, sk[0]) : null,
    constraints: spec.constraints, grammar: spec.grammar, companion: spec.companion, voice: { ...spec.voice, host_voice: voiceOf(spec.companion?.host), co_voice: voiceOf(spec.companion?.co) },
    feedback: { correct: 'name what was right in one line (specific, not "great!")', wrong: 'name the misconception gently + one strategy; never "wrong"/"غلط" alone; no comparison with other children', after_3_wrong: 'E30 inserts a worked example or easier item' },
    generator: spec.generator, variants: spec.variants, standards: standards[`${spec.domain}.${L}`] || null, design_rules: rulesFor(spec), sources: [...new Set(cs.flatMap((c) => c?.source_refs || []).concat(sk.map((s) => s?.framework_ref).filter(Boolean)))],
    accuracy_notes: cs.flatMap((c) => c?.accuracy_notes || []),
    factory_acceptance: ['payload validates against its strict schema', 'every distractor maps to a misconceptions_targeted id', 'no fact contradicts accuracy_notes or key idea', 'Arabic dialect = voice.dialect; Western digits', 'instruction words <= constraints.max_instruction_words', 'choices <= constraints.max_choices', 'all gates in 05_CONTENT_FACTORY/04 pass'],
    extra: { graph: spec.graph, family: spec.family, variables: spec.variables, scaffolds: spec.scaffolds, rubric: spec.rubric, unlock_rule: spec.unlock_rule, deliverable: spec.deliverable } };
  for (const k of Object.keys(b.extra)) if (b.extra[k] === undefined) delete b.extra[k];
  return b;
}

const briefs = specs.map(brief);
const OUT = join(HERE, 'briefs'); if (existsSync(OUT)) rmSync(OUT, { recursive: true }); mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'briefs.jsonl'), briefs.map((b) => JSON.stringify(b)).join('\n') + '\n');
const md = (b) => {
  const st = b.steps ? b.steps.map((s) => `| ${s.n} | ${s.step} | ${s.purpose}${s.activity_type ? ` \`${s.activity_type}\`→\`${s.archetype}\`` : ''} | ${s.avatar_emotion} | ${s.engines.join(', ')} |`).join('\n') : '';
  return `### ${b.spec_id}  (${b.kind}${b.slot !== b.kind ? ' / ' + b.slot : ''})
- **Skills:** ${b.skills.join(', ')} · **Goal:** ${b.goal} · **Mode:** ${b.teaching_mode || '-'}
- **Objective:** ${b.objective.en}  \n  ${b.objective.ar || ''}
- **Success:** ${b.success_criterion}
- **Context:** ${b.context.en || '-'} / ${b.context.ar || '-'} · **Companions:** ${b.companion?.host} (+${b.companion?.co}) · **Voice:** ${b.voice?.dialect}, ${JSON.stringify(b.voice?.lines)} lines
- **Misconceptions targeted:** ${b.misconceptions_targeted.join(', ') || '-'}
- **Constraints:** ${JSON.stringify(b.constraints || {})}${b.activity_overrides.length ? `\n- **Activity fit:** ${b.activity_overrides.map((o) => `${o.slot} ${o.from} → ${o.to}`).join('; ')} (the skill is not about ${b.activity_overrides.map((o) => o.from).join(', ')})` : ''}
${b.steps ? `\n| # | Step | What happens | Avatar | Engines |\n|---|---|---|---|---|\n${st}\n` : `- **Structure:** ${JSON.stringify(b.extra)}`}
- **Design rules:** ${b.design_rules.join(', ') || 'see evidence/mission_design_rules.json'} · **Sources:** ${b.sources.join('; ')}
`; };
const byLevel = {}; for (const b of briefs) (byLevel[`${b.domain}/L${String(b.level).padStart(2, '0')}`] ||= []).push(b);
for (const [key, list] of Object.entries(byLevel)) {
  const [d, L] = key.split('/'); mkdirSync(join(OUT, d), { recursive: true });
  const ids = [...new Set(list.flatMap((b) => b.skills))].sort(); const std = standards[`${d}.${L.slice(1)}`];
  const head = `# ${d} · Level ${L.slice(1)} · Band ${list[0].band} (ages ${list[0].ages}) — ${list.length} mission briefs\n\n> Generated by \`03_CURRICULUM/build_briefs.mjs\`. Do not edit by hand. The factory builds each mission from its brief plus the knowledge card; the checker rejects any mission that contradicts either.\n\n${std ? `**Standards:** ${Object.entries(std).filter(([k, v]) => v && !['domain', 'level', 'band', 'ages', 'skills_en'].includes(k)).map(([k, v]) => `${k}: ${v}`).join(' · ')}\n\n` : ''}## Skills and their locked knowledge\n\n${ids.map((i) => { const c = cards[i] || {}; const s = skills[i] || {}; return `### ${i} — ${s.name_en} / ${s.name_ar}\n- **Key idea:** ${c.key_idea_en || 'MISSING'} / ${c.key_idea_ar || ''}\n- **Worked example:** ${c.worked_example ? c.worked_example.setup_en + ' → ' + c.worked_example.steps_en.join(' → ') + ' → **' + c.worked_example.answer_en + '**' : 'MISSING'}\n- **Concrete:** ${c.concrete_representation || '-'}\n- **Misconceptions:** ${(c.misconceptions || []).map((m) => `\`${m.id}\` ${m.belief_en} (fix: ${m.fix_en})`).join('; ')}\n- **Accuracy notes:** ${(c.accuracy_notes || []).join('; ') || '-'}\n`; }).join('\n')}\n## Mission briefs\n\n`;
  writeFileSync(join(OUT, d, `${L}.md`), head + list.map(md).join('\n'));
}
const uniq = new Set(briefs.map((b) => b.spec_id)).size; if (uniq !== briefs.length) E('duplicate spec ids');
console.log(`briefs ${briefs.length} levels ${Object.keys(byLevel).length} knowledge_cards ${Object.keys(cards).length}/504 rules ${Array.isArray(RULES) ? RULES.length : 0} standards ${Object.keys(standards).length}/168 errors ${errors.length}`);
if (errors.length) { console.log(errors.slice(0, 15).join('\n')); process.exit(1); }
