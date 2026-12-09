// USAM Kids — FIXED MISSION SPECIFICATIONS (v3.2). Run after curriculum_source.mjs:
//   node 03_CURRICULUM/mission_specs.mjs   -> 03_CURRICULUM/specs/*.jsonl + specs_summary.md
// Every mission / project / situation / simulation that will EVER be produced has a fixed spec here.
// The factory fills a spec; it never decides WHAT to make. Deterministic: same input -> same specs.
// Schema: 04_MISSION_ENGINE/schemas/mission_spec.schema.json. Prompt contracts: 05_CONTENT_FACTORY/10_prompt_contracts.md
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCALE = Number(process.env.CURRICULUM_SCALE || 1);
const VERSION = 'mission_specs@1.0 (2026-12-09)';
const skills = JSON.parse(readFileSync(join(HERE, 'skills.json'), 'utf8')).skills;
const catalog = readFileSync(join(HERE, '..', '04_MISSION_ENGINE', '02_activity_catalog.md'), 'utf8');

// activity type -> allowed bands, parsed from the catalog (single source of truth)
const TYPES = {};
for (const m of catalog.matchAll(/^\| `([a-z_]+)` \| [^|]*\| ([A-D])–([A-D]) \|/gm)) {
  const [, id, a, b] = m; TYPES[id] = 'ABCD'.slice('ABCD'.indexOf(a), 'ABCD'.indexOf(b) + 1);
}
const okIn = (t, band) => { if (!TYPES[t]) throw new Error('unknown activity type ' + t); return TYPES[t].includes(band); };

const BANDS = {
  A: { ages: '7-8', minutes: [5, 8], steps: [4, 6], maxChoices: 3, maxWords: 12, freeText: 'none', timers: 'forbidden', dialect: 'ar-EG colloquial', voiceLines: [6, 10] },
  B: { ages: '9-10', minutes: [8, 12], steps: [6, 8], maxChoices: 4, maxWords: 20, freeText: 'short sentences', timers: 'forbidden', dialect: 'ar-EG colloquial', voiceLines: [5, 9] },
  C: { ages: '11-12', minutes: [12, 18], steps: [7, 10], maxChoices: 5, maxWords: 35, freeText: 'paragraphs', timers: 'optional', dialect: 'simplified Arabic', voiceLines: [3, 7] },
  D: { ages: '13-15', minutes: [15, 25], steps: [8, 12], maxChoices: 6, maxWords: 60, freeText: 'long texts', timers: 'optional', dialect: 'simplified Arabic', voiceLines: [2, 6] },
};
// v4.0: crew band availability (blueprint §8.1; single source 09_DATA/characters/*.json). Companions are picked band-aware.
const CREW_BANDS = { azouz: 'ABCD', luma: 'ABCD', tala: 'ABC', codey: 'ABCD', byte: 'BCD', nova: 'ABCD', adam: 'ABCD', faris: 'ABCD', nour: 'ABCD', zein: 'CD', rex: 'BCD', mira: 'ABCD', zara: 'ABCD', rami: 'BCD', atlas: 'CD' };
const HOST_PREF = { ai: ['nova'], code: ['codey'], eng: ['luma'], ent: ['adam'], ct: ['faris'], math: ['rex', 'faris'], life: ['zein', 'nour'] };
const CO_PREF = { ai: ['byte', 'azouz'], code: ['byte', 'azouz'], eng: ['tala', 'nour'], ent: ['atlas', 'mira'], ct: ['nour', 'azouz'], math: ['faris', 'nour'], life: ['nour', 'azouz'], project: ['atlas', 'zein', 'azouz'], sim: ['rami', 'azouz'] };
const pickC = (prefs, band, not) => prefs.find((c) => CREW_BANDS[c].includes(band) && c !== not) || 'azouz';
const COMP = (d, band, coKey) => { const host = pickC(HOST_PREF[d], band); return { host, co: pickC(CO_PREF[coKey || d], band, host) }; };

// Preferred activity types per domain and slot (first band-available, rotated by level and skill for variety)
const SLOT_TYPES = {
  ai:   { learn: ['choose_with_reason', 'sort', 'true_false_why', 'explore_sim'], practice: ['train_model', 'sort', 'spot_ai_error', 'choose_one', 'choose_many'], apply: ['test_model', 'decision_tree_build', 'prompt_lab', 'train_model', 'data_explore'], challenge: ['spot_ai_error', 'prompt_lab', 'claim_check', 'create_artifact'] },
  code: { learn: ['maze_program', 'block_puzzle', 'parsons', 'predict_output'], practice: ['block_puzzle', 'maze_program', 'predict_output', 'parsons', 'run_code'], apply: ['debug_fix', 'run_code', 'block_puzzle', 'circuit_logic'], challenge: ['run_code', 'debug_fix', 'maze_program', 'create_artifact'] },
  eng:  { learn: ['listen_choose', 'match', 'read_aloud', 'sentence_puzzle'], practice: ['cloze', 'sentence_puzzle', 'match', 'voice_choice', 'speak_record'], apply: ['voice_roleplay', 'write_short', 'sentence_puzzle', 'cloze'], challenge: ['write_short', 'voice_roleplay', 'sentence_puzzle', 'cloze'] },
  ent:  { learn: ['choose_with_reason', 'sort', 'venture_sim', 'timeline'], practice: ['budget_build', 'rank', 'categorize_table', 'sort'], apply: ['venture_sim', 'survey_build', 'budget_build'], challenge: ['pitch_build', 'plan_builder', 'venture_sim', 'create_artifact', 'upload_artifact'] },
  ct:   { learn: ['thinking_routine', 'argument_puzzle', 'odd_one_out', 'true_false_why'], practice: ['logic_grid', 'spot_flaw', 'argument_puzzle', 'pattern_build', 'odd_one_out'], apply: ['claim_check', 'spot_flaw', 'inquiry_circle', 'choose_with_reason'], challenge: ['socratic_dialogue', 'logic_grid', 'trickster_mode', 'argument_puzzle', 'pattern_build', 'odd_one_out'] },
  math: { learn: ['base_ten_blocks', 'fraction_bars', 'bar_model', 'area_model', 'number_line', 'geometry_construct', 'graph_plot'], practice: ['number_line', 'equation_build', 'math_input', 'estimate', 'choose_one'], apply: ['bar_model', 'graph_plot', 'estimate', 'choose_with_reason', 'math_input', 'physics_sim'], challenge: ['equation_build', 'math_input', 'geometry_construct', 'pattern_build'] },
  life: { learn: ['choose_with_reason', 'sort', 'true_false_why', 'story_sim'], practice: ['choose_with_reason', 'sort', 'order', 'true_false_why'], apply: ['plan_builder', 'family_mission', 'voice_roleplay', 'choose_with_reason'], challenge: ['plan_builder', 'reflect', 'create_artifact', 'choose_with_reason', 'draw_canvas'] },
};
// Mandatory per level (catalog §J); each group = alternatives. Filled into secondary activity slots when missing.
const MANDATORY = {
  ai: [['train_model', 'decision_tree_build'], ['spot_ai_error']],
  code: [['block_puzzle', 'run_code'], ['debug_fix'], ['predict_output']],
  eng: [['listen_choose', 'voice_roleplay'], ['sentence_puzzle', 'write_short'], ['cloze']],
  ent: [['venture_sim'], ['budget_build'], ['pitch_build', 'upload_artifact', 'create_artifact']],
  ct: [['argument_puzzle', 'logic_grid'], ['claim_check'], ['thinking_routine']],
  math: [['base_ten_blocks', 'fraction_bars', 'number_line', 'area_model', 'bar_model'], ['math_input'], ['bar_model']],
  life: [['choose_with_reason'], ['plan_builder']],
};
const MANIPULATIVES = new Set(['base_ten_blocks', 'fraction_bars', 'bar_model', 'area_model', 'number_line', 'geometry_construct', 'graph_plot']);
// Constructive (code + solver) generators exist for these types; everything else is a TEMPLATE_FAMILY filled by the factory.
const CONSTRUCTIVE = { maze_program: 'gen.code.maze', predict_output: 'gen.code.predict_output', parsons: 'gen.code.parsons', logic_grid: 'gen.ct.logic_grid', pattern_build: 'gen.ct.pattern',
  cloze: 'gen.eng.cloze', sentence_puzzle: 'gen.eng.sentence_puzzle', match: 'gen.eng.vocab_match', budget_build: 'gen.ent.budget', sort: 'gen.ai.dataset_sort', train_model: 'gen.ai.dataset_sort',
  number_line: 'gen.math.number_line', equation_build: 'gen.math.equation', math_input: 'gen.math.input', estimate: 'gen.math.estimate', base_ten_blocks: 'gen.math.place_value',
  fraction_bars: 'gen.math.fractions', bar_model: 'gen.math.bar_model', area_model: 'gen.math.area_model', graph_plot: 'gen.math.graph', geometry_construct: 'gen.math.geometry' };

const SLOTS = {
  learn:     { p: 0.85, weight: 'medium', independent: false, criterion_en: 'Child can state/recognise the idea after a worked example or productive struggle', criterion_ar: 'يتعرف على الفكرة أو يذكرها بعد مثال محلول أو محاولة منتجة' },
  practice:  { p: 0.75, weight: 'strong', independent: false, criterion_en: '>=70% accuracy over 6-10 varied items', criterion_ar: 'دقة 70% على الأقل في 6 إلى 10 عناصر متنوعة', items: [6, 10] },
  apply:     { p: 0.70, weight: 'strong', independent: false, criterion_en: 'Transfers the skill to a new real-life context', criterion_ar: 'ينقل المهارة لسياق حياتي جديد' },
  challenge: { p: 0.60, weight: 'strong', independent: true, criterion_en: 'Solves without hints (independent evidence)', criterion_ar: 'يحل بلا تلميحات (دليل مستقل)' },
};
const THEMES = [
  ['neighbourhood market', 'سوق الحي'], ['school trip', 'رحلة المدرسة'], ['family kitchen', 'مطبخ البيت'], ['Nile boat', 'مركب في النيل'], ['village farm', 'مزرعة القرية'],
  ['football club', 'نادي الكورة'], ['bakery', 'المخبز'], ['museum visit', 'زيارة المتحف'], ['desert camp', 'مخيم الصحراء'], ['city metro', 'مترو المدينة'],
  ['school library', 'مكتبة المدرسة'], ['science fair', 'معرض العلوم'], ['clinic waiting room', 'عيادة الحي'], ['beach summer', 'مصيف على البحر'], ['game studio', 'استوديو الألعاب'],
  ['robot workshop', 'ورشة الروبوت'], ['plant nursery', 'مشتل النباتات'], ['zoo', 'حديقة الحيوان'], ['charity drive', 'حملة خير'], ['family celebration', 'عزومة العيلة'],
  ['space station (fiction)', 'محطة فضاء (خيال)'], ['radio show', 'برنامج إذاعي'], ['recycling day', 'يوم إعادة التدوير'], ['sports day', 'يوم رياضي'],
];
const teachingMode = (d, band, slot, j, lvlInBand) => {
  if (slot === 'learn') return d === 'math' ? 'cpa' : band === 'A' ? (j % 2 ? 'self_correcting' : 'faded_examples') : (j % 2 ? 'productive_failure' : 'faded_examples');
  if (slot === 'practice') return lvlInBand >= 3 ? 'interleave' : 'self_correcting';
  if (slot === 'apply') return { ct: 'thinking_routines', ent: 'company_program', eng: 'dialogic_reading' }[d] || 'phenomenon';
  return band === 'C' || band === 'D' ? 'socratic' : 'mastery_gate';
};
const SIM_FAMILY = { ai: ['S2_system', 'S1_story'], code: ['S3_physics', 'S1_story'], eng: ['S1_story', 'S1_story'], ent: ['S4_market', 'S1_story'], ct: ['S5_data', 'S1_story'], math: ['S3_physics', 'S5_data'], life: ['S1_story', 'S2_system'] };
const PROJECT_KIND = { ai: 'mini AI model + explanation card', code: 'playable mini-game or app', eng: 'illustrated story / dialogue performance', ent: 'mini venture plan + pitch', ct: 'investigation report with evidence', math: 'real-life math design (budget, map, plan)', life: 'personal/family plan or safety guide' };
const SITUATION_FOCUS = { ai: 'responsible AI use decision', code: 'debugging/teamwork decision', eng: 'communicating in English in a real place', ent: 'money/customer decision', ct: 'evaluate a claim before acting', math: 'quantitative everyday decision', life: 'wellbeing / safety / digital citizenship decision' };
const VOICE_REQ = (band) => ({ dialect: BANDS[band].dialect, lines: BANDS[band].voiceLines, captions: true, prerendered: true });
const checkGroups = (extra) => ['universal', 'band', 'variant', 'voice', ...extra];

const out = { missions: [], projects: [], situations: [], simulations: [] };
const byLevel = {};
for (const s of skills) (byLevel[`${s.domain}.${s.level}`] ||= []).push(s);
const pad = (n) => String(n).padStart(2, '0');

for (const key of Object.keys(byLevel)) {
  const sk = byLevel[key].sort((a, b) => a.id.localeCompare(b.id));
  const { domain: d, level: lvl, band } = sk[0];
  const B = BANDS[band], lvlInBand = ((lvl - 1) % 6) + 1, L = `L${pad(lvl)}`;
  const usedThemes = new Set();
  const theme = (seed) => { for (let k = 0; k < THEMES.length; k++) { const t = THEMES[(seed + k) % THEMES.length]; if (!usedThemes.has(t[0])) { usedThemes.add(t[0]); return t; } } return THEMES[seed % THEMES.length]; };
  for (let series = 1; series <= SCALE; series++) {
    const levelMissions = [];
    sk.forEach((s, j) => {
      for (const slot of ['learn', 'practice', 'apply', 'challenge']) {
        const avail = SLOT_TYPES[d][slot].filter((t) => okIn(t, band));
        if (!avail.length) throw new Error(`no type for ${d} ${band} ${slot}`);
        const r = (lvl + j + series) % avail.length;
        const primary = avail[r], secondary = avail.length > 1 ? avail[(r + 1) % avail.length] : null;
        const S = SLOTS[slot], th = theme(lvl * 7 + j * 3 + series * 11 + slot.length);
        const gen = CONSTRUCTIVE[primary];
        levelMissions.push({
          spec_id: `spec.${d}.${L}.s${j + 1}.${slot}.${series}`, family_id: `ms.${d}.${L}.s${j + 1}.${slot}.${series}`,
          kind: 'core_mission', domain: d, level: lvl, level_in_band: lvlInBand, band, ages: B.ages, series,
          skill_id: s.id, skill_en: s.name_en, skill_ar: s.name_ar, prerequisites: s.prerequisites, slot,
          objective_en: `${slot === 'learn' ? 'Understand' : slot === 'practice' ? 'Practise' : slot === 'apply' ? 'Apply' : 'Master independently'}: ${s.name_en}`,
          objective_ar: `${slot === 'learn' ? 'يفهم' : slot === 'practice' ? 'يتدرب على' : slot === 'apply' ? 'يطبق' : 'يتقن مستقلًا'}: ${s.name_ar}`,
          success_criterion_en: S.criterion_en, success_criterion_ar: S.criterion_ar,
          activities: { primary, secondary, practice_items: S.items || null },
          teaching_mode: teachingMode(d, band, slot, j, lvlInBand),
          grammar: { steps: B.steps, predict: band !== 'A', explain_why: band === 'A' ? 'picture choice' : 'required', make_submit: slot === 'apply' || slot === 'challenge', reflect: band === 'A' ? 'face/picture' : 'required' },
          constraints: { minutes: B.minutes, max_choices: B.maxChoices, max_instruction_words: B.maxWords, free_text: B.freeText, timers: B.timers, hints_ladder: slot === 'challenge' ? 'only after submission' : 4 },
          difficulty_target_p_correct: S.p, evidence_weight: S.weight, independent_required: S.independent,
          companion: COMP(d, band), context_theme_en: th[0], context_theme_ar: th[1],
          generator: gen ? { kind: 'CONSTRUCTIVE', id: gen } : { kind: 'TEMPLATE_FAMILY', template: `tpl.${primary}.${slot}` },
          variants: { count: 3, vary: ['names', 'numbers', 'context details', 'images'], keep: ['objective', 'skill', 'activity types', 'step structure', 'difficulty ±10%'] },
          voice: VOICE_REQ(band),
          sim_learner_targets: { low: [0.25, 0.6], mid: [0.55, 0.85], high: [0.8, 1.0] },
          checks: checkGroups([`slot:${slot}`, `domain:${d}`]),
        });
      }
    });
    // enforce mandatory activity coverage (catalog §J) by filling secondary slots of apply/challenge/practice missions
    const used = () => new Set(levelMissions.flatMap((m) => [m.activities.primary, m.activities.secondary]));
    const fillOrder = levelMissions.filter((m) => m.slot === 'apply').concat(levelMissions.filter((m) => m.slot === 'challenge'), levelMissions.filter((m) => m.slot === 'practice'));
    let fi = 0;
    for (const group of MANDATORY[d]) {
      const g = group.filter((t) => okIn(t, band)); if (!g.length) continue;
      const u = used(); if (g.some((t) => u.has(t)) || (d === 'math' && group.length > 2 && [...u].some((t) => MANIPULATIVES.has(t)) && group[0] === 'base_ten_blocks')) continue;
      fillOrder[fi++].activities.secondary = g[0];
    }
    for (const m of levelMissions) m.mandatory_types_covered = true;
    out.missions.push(...levelMissions);

    const pth = theme(lvl * 13 + series);
    out.projects.push({ spec_id: `spec.${d}.${L}.project.${series}`, family_id: `pj.${d}.${L}.${series}`, kind: 'level_project', domain: d, level: lvl, band, ages: B.ages, series,
      skill_ids: sk.map((s) => s.id), deliverable: PROJECT_KIND[d], unlock_rule: '>= 8 of 12 core missions completed', context_theme_en: pth[0], context_theme_ar: pth[1],
      rubric: ['uses all 3 skills', 'works / is correct', 'explains choices', 'original and personal'], rubric_levels: 4, evidence_weight: 'strong',
      activities: { primary: okIn('submit_project', band) ? 'submit_project' : 'create_artifact', support: ['plan_builder', 'reflect'].filter((t) => okIn(t, band)) },
      teaching_mode: 'project_cycle', companion: COMP(d, band, 'project'), voice: VOICE_REQ(band), constraints: { minutes: [B.minutes[0] * 2, B.minutes[1] * 3] }, checks: checkGroups(['project', `domain:${d}`]) });
    for (let k = 1; k <= 2; k++) {
      const st = theme(lvl * 17 + k * 5 + series);
      out.situations.push({ spec_id: `spec.${d}.${L}.situation${k}.${series}`, family_id: `si.${d}.${L}.${k}.${series}`, kind: 'situation', domain: d, level: lvl, band, ages: B.ages, series,
        skill_ids: k === 1 ? [sk[0].id, sk[1].id] : [sk[2].id, sk[0].id], focus: SITUATION_FOCUS[d], context_theme_en: st[0], context_theme_ar: st[1],
        graph: { decision_nodes: band === 'A' ? [2, 3] : band === 'B' ? [3, 4] : [3, 5], choices_per_node: [2, B.maxChoices], endings: [2, 4], rule: 'each choice <=1 strong reason; every node >=1 strong-reason choice; no dead ends' },
        activities: { primary: k === 2 && okIn('voice_roleplay', band) ? 'voice_roleplay' : 'situation' }, evidence_weight: 'strong', scoring: 'reasoning quality of chosen option',
        companion: COMP(d, band), variants: { count: 3, vary: ['names', 'setting details', 'numbers'], keep: ['graph shape', 'reason qualities', 'skills'] }, voice: VOICE_REQ(band),
        checks: checkGroups(['situation', `domain:${d}`]) });
    }
    const fam = SIM_FAMILY[d][(lvl + series) % 2];
    const famOk = fam === 'S3_physics' || fam === 'S5_data' ? band !== 'A' : true;
    out.simulations.push({ spec_id: `spec.${d}.${L}.sim.${series}`, family_id: `sim.${d}.${L}.${series}`, kind: 'simulation', domain: d, level: lvl, band, ages: B.ages, series,
      skill_ids: sk.map((s) => s.id), family: famOk ? fam : 'S1_story', activity: famOk ? { S1_story: 'story_sim', S2_system: 'explore_sim', S3_physics: 'physics_sim', S4_market: 'venture_sim', S5_data: 'data_explore' }[fam] : 'story_sim',
      variables: band === 'A' ? [1, 2] : band === 'B' ? [2, 3] : [2, 4], scaffolds: ['before: predict', 'during: guided prompts', 'after: debrief principle'], evidence_model: 'required (server-side observables)',
      debrief: 'one-sentence principle the child can state', seeded: true, companion: COMP(d, band, 'sim'), voice: VOICE_REQ(band), checks: checkGroups(['simulation', 'animation', `domain:${d}`]) });
  }
}

// v4.0 self-validation: every catalog type used by >= 1 spec; no companion outside its bands
{ const used = new Set(); for (const arr of Object.values(out)) for (const x of arr) { const a = x.activities || {}; [a.primary, a.secondary, ...(a.support || []), x.activity].filter(Boolean).forEach((t) => used.add(t)); }
  const missing = Object.keys(TYPES).filter((t) => !used.has(t)); if (missing.length) throw new Error('catalog types never used: ' + missing.join(','));
  for (const arr of Object.values(out)) for (const x of arr) for (const c of [x.companion && x.companion.host, x.companion && x.companion.co]) if (c && !CREW_BANDS[c].includes(x.band)) throw new Error(`${x.spec_id} companion ${c} not allowed in band ${x.band}`); }
// self-validation: ids unique, every skill has 4 slots per series, every type valid for band
const ids = new Set();
for (const arr of Object.values(out)) for (const x of arr) { if (ids.has(x.spec_id)) throw new Error('dup ' + x.spec_id); ids.add(x.spec_id); }
for (const m of out.missions) for (const t of [m.activities.primary, m.activities.secondary].filter(Boolean)) if (!okIn(t, m.band)) throw new Error(`${m.spec_id} ${t} not in band`);
if (out.missions.length !== skills.length * 4 * SCALE) throw new Error('mission count');

const dir = join(HERE, 'specs'); mkdirSync(dir, { recursive: true });
for (const [k, arr] of Object.entries(out)) writeFileSync(join(dir, `${k}.jsonl`), arr.map((x) => JSON.stringify({ spec_version: VERSION, ...x })).join('\n') + '\n');
const typeCount = {}; out.missions.forEach((m) => [m.activities.primary, m.activities.secondary].filter(Boolean).forEach((t) => (typeCount[t] = (typeCount[t] || 0) + 1)));
const genC = out.missions.filter((m) => m.generator.kind === 'CONSTRUCTIVE').length;
const total = out.missions.length + out.projects.length + out.situations.length + out.simulations.length;
let md = `# ملخص المواصفات الثابتة (${VERSION}, SCALE=${SCALE})\n\n> مولَّد آليًا من \`mission_specs.mjs\`. **لا تعدله يدويًا.**\n\n`;
md += `| النوع | العدد |\n|---|---|\n| مهمات أساسية | ${out.missions.length} |\n| مشروعات مستويات | ${out.projects.length} |\n| مواقف قرار | ${out.situations.length} |\n| محاكاة | ${out.simulations.length} |\n| **الإجمالي** | **${total}** |\n| مهمات مولّدها بنائي (كود + مُحلّل، تكلفة صفر) | ${genC} (${Math.round(genC / out.missions.length * 100)}%) |\n| مهمات عائلة قوالب (يملؤها المصنع) | ${out.missions.length - genC} |\n\n`;
md += `## استخدام أنواع الأنشطة في المهمات الأساسية\n\n| النوع | مرات الظهور |\n|---|---|\n` + Object.entries(typeCount).sort((a, b) => b[1] - a[1]).map(([t, c]) => `| \`${t}\` | ${c} |`).join('\n') + '\n';
writeFileSync(join(HERE, 'specs_summary.md'), md);
console.log(`specs scale=${SCALE} missions=${out.missions.length} projects=${out.projects.length} situations=${out.situations.length} simulations=${out.simulations.length} total=${total} constructive=${genC}`);
