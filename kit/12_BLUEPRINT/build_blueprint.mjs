#!/usr/bin/env node
// USAM Kids Production Kit v4.0 — deterministic blueprint generator (planning data, NOT app code).
// Run from the kit root:  node 12_BLUEPRINT/build_blueprint.mjs
// Emits the fixed "shape" layer that removes model/coder judgment:
//   09_DATA/layout_archetypes.json, design_tokens.json, feedback_states.json, style_guide.json, copy_lexicon.json, names.json,
//   09_DATA/characters/<id>.json (15) , 09_DATA/glossary/<domain>.json (7)
//   04_MISSION_ENGINE/schemas/payload/<type>.schema.json (66) + keys/<archetype>.keys.schema.json (10)
//   05_CONTENT_FACTORY/templates/<template_id>.json (one per TEMPLATE_FAMILY id used by specs)
//   06_ENGINES/engine_registry.json (35 engines, each with its own admin binding slot)
//   12_EXECUTION/tasks/T###.md + task_index.json + dependency_graph.md, 11_KIRO/.kiro/specs/<phase>/{requirements,design,tasks}.md
// Every output is regenerated from this file + the catalog + the specs. Never hand-edit outputs.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const W = (rel, data) => { const p = join(ROOT, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n', 'utf8'); };
const VERSION = 'blueprint@4.0 (2026-12-09)';
const errors = [];

// ---------- 0. read single sources of truth ----------
const catalog = readFileSync(join(ROOT, '04_MISSION_ENGINE', '02_activity_catalog.md'), 'utf8');
const TYPES = {};
for (const m of catalog.matchAll(/^\| `([a-z_]+)` \| ([^|]*)\| ([A-D])–([A-D]) \|/gm)) TYPES[m[1]] = { bands: 'ABCD'.slice('ABCD'.indexOf(m[3]), 'ABCD'.indexOf(m[4]) + 1), label: m[2].trim() };
const readJsonl = (f) => readFileSync(join(ROOT, '03_CURRICULUM', 'specs', f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const SPECS = { missions: readJsonl('missions.jsonl'), projects: readJsonl('projects.jsonl'), situations: readJsonl('situations.jsonl'), simulations: readJsonl('simulations.jsonl') };
const DOMAINS = ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life'];
const BANDS = { A: { ages: '7-8', maxChoices: 3, maxSayWords: 12, maxPromptWords: 12, maxWordsPerSentence: 8, minTarget: 64, offlistShareMax: 0.08 },
  B: { ages: '9-10', maxChoices: 4, maxSayWords: 20, maxPromptWords: 20, maxWordsPerSentence: 12, minTarget: 56, offlistShareMax: 0.08 },
  C: { ages: '11-12', maxChoices: 5, maxSayWords: 35, maxPromptWords: 35, maxWordsPerSentence: 18, minTarget: 48, offlistShareMax: 0.12 },
  D: { ages: '13-15', maxChoices: 6, maxSayWords: 60, maxPromptWords: 60, maxWordsPerSentence: 25, minTarget: 44, offlistShareMax: 0.15 } };

// ---------- 1. layout archetypes (every catalog type maps to exactly one) ----------
const FRAME = { header: ['exit', 'progress_dots', 'mute'], companion_dock: { A: 'full_body', B: 'side_panel', C: 'button', D: 'button', side: 'inline-start (right in RTL)' },
  instruction_bar: ['caption', 'replay_voice'], action_bar: ['check', 'im_stuck', 'undo'], feedback_toast: 'above action_bar', safe_area: 'all zones inside 16px safe padding' };
const ARCH = {
  A1_pick: { name: 'Pick', zones: ['prompt_card', 'tile_grid(2-6)'], types: ['choose_one', 'choose_many', 'odd_one_out', 'true_false_why', 'listen_choose', 'voice_choice', 'spot_ai_error'] },
  A2_pick_reason: { name: 'Pick + Reason', zones: ['prompt_card', 'pick_row', 'reason_row(3)'], types: ['choose_with_reason', 'spot_flaw', 'claim_check'] },
  A3_arrange: { name: 'Arrange', zones: ['card_tray', 'targets(bins|slots|line|pairs)'], types: ['order', 'sort', 'match', 'rank', 'timeline', 'categorize_table', 'parsons'] },
  A4_assemble: { name: 'Assemble', zones: ['piece_palette', 'snap_canvas', 'live_preview'], types: ['block_puzzle', 'sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build', 'circuit_logic', 'decision_tree_build', 'logic_grid'] },
  A5_manipulate: { name: 'Manipulate', zones: ['tool_stage', 'value_readout'], types: ['base_ten_blocks', 'fraction_bars', 'number_line', 'bar_model', 'area_model', 'estimate', 'graph_plot', 'geometry_construct'] },
  A6_code_run: { name: 'Code Run', zones: ['editor_or_puzzle', 'run_button', 'world_or_output', 'tests_panel'], types: ['run_code', 'debug_fix', 'predict_output', 'maze_program', 'math_input'] },
  A7_lab: { name: 'Lab', zones: ['data_tray', 'controls_panel', 'results_chart'], types: ['train_model', 'test_model', 'explore_sim', 'data_explore', 'physics_sim', 'prompt_lab'] },
  A8_scene: { name: 'Scene', zones: ['full_bleed_scene', 'dialogue_strip', 'choice_cards(2-4)', 'state_meters'], types: ['situation', 'story_sim', 'venture_sim', 'voice_roleplay', 'trickster_mode', 'socratic_dialogue', 'inquiry_circle'] },
  A9_make: { name: 'Make', zones: ['template_rail', 'work_canvas_or_form', 'checklist'], types: ['write_short', 'cloze', 'plan_builder', 'budget_build', 'survey_build', 'pitch_build', 'draw_canvas', 'create_artifact'] },
  A10_submit_reflect: { name: 'Submit / Reflect', zones: ['single_focus_card', 'record_or_upload', 'confirm'], types: ['upload_artifact', 'submit_project', 'speak_record', 'read_aloud', 'reflect', 'thinking_routine', 'family_mission'] },
};
const TYPE_ARCH = {};
for (const [a, v] of Object.entries(ARCH)) for (const t of v.types) { if (TYPE_ARCH[t]) errors.push(`type ${t} in two archetypes`); TYPE_ARCH[t] = a; }
for (const t of Object.keys(TYPES)) if (!TYPE_ARCH[t]) errors.push(`catalog type ${t} has no layout archetype`);
for (const t of Object.keys(TYPE_ARCH)) if (!TYPES[t]) errors.push(`archetype lists unknown type ${t}`);
W('09_DATA/layout_archetypes.json', { version: VERSION, rule: 'Every activity renders inside FRAME + exactly one archetype. No custom layouts. RTL mirrors horizontally; math/code canvases stay LTR inside an RTL frame.', frame: FRAME,
  per_band: Object.fromEntries(Object.entries(BANDS).map(([b, v]) => [b, { min_touch_px: v.minTarget, max_choices: v.maxChoices, max_prompt_words: v.maxPromptWords }])), archetypes: ARCH, type_to_archetype: TYPE_ARCH });

// ---------- 2. design tokens ----------
W('09_DATA/design_tokens.json', { version: VERSION, rule: 'Components use tokens only. Lint rejects raw hex, rgb(), px font sizes and px spacing outside this file.',
  color: { bg: '#FFF9F0', surface: '#FFFFFF', ink: '#1F2430', ink_muted: '#5B6275', line: '#E6E1D8', focus: '#2F6BFF',
    feedback: { correct: '#1E9E5A', near_miss: '#E8A317', try_again: '#5B6275', info: '#2F6BFF' },
    world: { ai: '#7B5CFF', code: '#1BA6A6', eng: '#E85D75', ent: '#F28C28', ct: '#3D7BD9', math: '#2DAA4F', life: '#C2559E' },
    rule_no_red_for_errors: 'Wrong answers never use red; use try_again grey + encouraging copy.' },
  font: { arabic: { family: 'Baloo Bhaijaan 2', fallback: ['Cairo', 'Tajawal', 'system-ui'], license: 'OFL-1.1' }, latin: { family: 'Baloo 2', fallback: ['Nunito', 'system-ui'], license: 'OFL-1.1' }, mono: { family: 'JetBrains Mono', license: 'OFL-1.1' } },
  type_scale_rem: { A: { body: 1.375, title: 2.0, button: 1.375 }, B: { body: 1.25, title: 1.75, button: 1.25 }, C: { body: 1.125, title: 1.5, button: 1.125 }, D: { body: 1.0, title: 1.375, button: 1.0 } },
  line_height: { arabic: 1.7, latin: 1.5 }, space_px: [0, 4, 8, 12, 16, 24, 32, 48, 64], radius_px: { sm: 8, md: 14, lg: 22, pill: 999 },
  touch_target_px: { A: 64, B: 56, C: 48, D: 44 },
  motion: { duration_ms: { instant: 80, fast: 160, base: 240, slow: 400, celebrate: 900 }, easing: { standard: 'cubic-bezier(.2,.8,.2,1)', bounce: 'cubic-bezier(.34,1.56,.64,1)' }, reduced_motion: 'all non-essential motion off; celebrations become a static badge' },
  contrast: 'WCAG 2.2 AA: 4.5:1 text, 3:1 UI', elevation: ['none', '0 2px 6px rgba(31,36,48,.08)', '0 8px 24px rgba(31,36,48,.12)'] });

// ---------- 3. feedback states (ties sfx_event_map + character emotion) ----------
W('09_DATA/feedback_states.json', { version: VERSION, states: {
  correct: { color: 'feedback.correct', sfx: 'correct', emotion: 'happy', copy_pool: 'praise_strategy', motion: 'celebrate_small' },
  near_miss: { color: 'feedback.near_miss', sfx: 'near_miss', emotion: 'encouraging', copy_pool: 'near_miss', motion: 'nudge' },
  incorrect: { color: 'feedback.try_again', sfx: 'try_again_soft', emotion: 'calm', copy_pool: 'try_again', motion: 'none' },
  hint_1: { emotion: 'thinking', copy_pool: 'hint_question', reveals: 'focus question' }, hint_2: { emotion: 'thinking', copy_pool: 'hint_strategy', reveals: 'strategy' },
  hint_3: { emotion: 'helpful', copy_pool: 'hint_worked_step', reveals: 'one worked step' }, hint_4: { emotion: 'helpful', copy_pool: 'hint_bottom_out', reveals: 'worked example of a sibling item, never this answer' },
  stuck: { emotion: 'calm', copy_pool: 'stuck_offer', offers: ['hint', 'easier_sibling', 'stop_here'] },
  done: { sfx: 'mission_complete', emotion: 'proud', copy_pool: 'done_offramp', offers: ['stop_here (shown first)', 'one_more'], rule: 'never autostart the next mission' } } });

// ---------- 4. language: style guide, copy lexicon, closed names list ----------
W('09_DATA/style_guide.json', { version: VERSION,
  register_by_field: { say: { A: 'ar-EG', B: 'ar-EG', C: 'simplified-MSA', D: 'simplified-MSA' }, prompt: { A: 'ar-EG', B: 'ar-EG', C: 'MSA', D: 'MSA' },
    options: { A: 'simple-MSA', B: 'simple-MSA', C: 'MSA', D: 'MSA' }, hints: { A: 'simple-MSA', B: 'simple-MSA', C: 'MSA', D: 'MSA' }, feedback: { A: 'ar-EG', B: 'ar-EG', C: 'simplified-MSA', D: 'simplified-MSA' },
    objective: 'MSA', title: 'MSA', parent_report: 'MSA', english_fields: 'en (CEFR by band: A pre-A1, B A1, C A2, D B1)' },
  egyptian_markers: ['مش', 'عشان', 'ازاي', 'إزاي', 'دلوقتي', 'إيه', 'كده', 'بتاع', 'يلا', 'خلّينا', 'هـ(future prefix)', 'بـ(present prefix)'],
  register_checks: ['MSA field containing >=1 Egyptian marker -> fail', 'ar-EG say/feedback at bands A/B with 0 markers and > 6 words -> fail'],
  numerals: 'Western digits 0-9 in both languages; Arabic-Indic digits (٠-٩) rejected by regex. Numbers in ar and en versions must match exactly.',
  punctuation_ar: ['،', '؟', '؛'], diacritics: 'On-screen Arabic without tashkeel except whitelist (ambiguous words). Voiced text uses a separate tts_ar field diacritized by a deterministic diacritizer (CATT via the voice service), never by the LLM.',
  normalization: 'Normalize hamza forms, alef maqsura and taa marbuta with one shared normalizer before any comparison/check.',
  readability: Object.fromEntries(Object.entries(BANDS).map(([b, v]) => [b, { max_words_per_sentence: v.maxWordsPerSentence, max_say_words: v.maxSayWords, max_prompt_words: v.maxPromptWords, offlist_word_share_max: v.offlistShareMax, word_list: `09_DATA/wordlists/ar_${b}.txt + en_${b}.txt (seeded in P-46, frozen by hash)` }])),
  parity_ar_en: { length_ratio: [0.6, 1.7], same_numbers: true, same_option_count: true, same_blank_count: true, back_translation_similarity_min: 0.85 },
  names: 'Only ids from 09_DATA/names.json. Models output name ids, code renders names.', gender: 'Alternate gender per item family; never stereotype roles (checked by C6 Guardian).' });

W('09_DATA/copy_lexicon.json', { version: VERSION,
  praise_strategy: { rule: 'Praise effort/strategy, never intelligence or speed', ar_examples: ['جربت طريقة ذكية!', 'صلّحتها بنفسك', 'رجعت وحاولت تاني، برافو'], en_examples: ['You tried a smart way!', 'You fixed it yourself.'] },
  banned_ar: ['غيرك سبقك', 'هتخسر', 'بسرعة وإلا', 'آخر فرصة', 'متكسرش السلسلة', 'وحشتني', 'زعلان إنك ماشي', 'أنا دايمًا هنا عشانك', 'إنت ذكي', 'غلط!', 'فاشل', 'لا، أنا مش عايز أتعلم'],
  banned_en: ['you will lose', "don't break your streak", 'last chance', 'hurry', 'I missed you', 'I am sad you are leaving', 'you are so smart', 'wrong!', 'others are ahead', 'No, I don\'t want to learn'],
  banned_patterns_regex: ['\\b(only|just) \\d+ (left|remaining)\\b', 'ثواني? فاضلة', 'limited time'],
  rule: 'Factory gate U-copy: any banned phrase or pattern in any child-facing field -> reject. Applies to UI strings too (lint).' });

const NAMES_M = ['Youssef', 'Omar', 'Ali', 'Karim', 'Hassan', 'Mostafa', 'Ziad', 'Adham', 'Seif', 'Hamza', 'Malek', 'Yassin', 'Anas', 'Marwan', 'Taha', 'Moaz', 'Eyad', 'Khaled', 'Amr', 'Belal', 'Hazem', 'Nour-eldin', 'Mina', 'Bishoy', 'Kirollos'];
const NAMES_M_AR = ['يوسف', 'عمر', 'علي', 'كريم', 'حسن', 'مصطفى', 'زياد', 'أدهم', 'سيف', 'حمزة', 'مالك', 'ياسين', 'أنس', 'مروان', 'طه', 'معاذ', 'إياد', 'خالد', 'عمرو', 'بلال', 'حازم', 'نور الدين', 'مينا', 'بيشوي', 'كيرلس'];
const NAMES_F = ['Mariam', 'Malak', 'Jana', 'Farida', 'Salma', 'Habiba', 'Nour', 'Hana', 'Laila', 'Rokaya', 'Yara', 'Lojain', 'Retaj', 'Tasneem', 'Sama', 'Aya', 'Rahma', 'Shahd', 'Menna', 'Basmala', 'Judy', 'Marina', 'Mirna', 'Carol', 'Karma'];
const NAMES_F_AR = ['مريم', 'ملك', 'جنى', 'فريدة', 'سلمى', 'حبيبة', 'نور', 'هنا', 'ليلى', 'رقية', 'يارا', 'لجين', 'ريتاج', 'تسنيم', 'سما', 'آية', 'رحمة', 'شهد', 'منة', 'بسملة', 'جودي', 'مارينا', 'ميرنا', 'كارول', 'كرمة'];
W('09_DATA/names.json', { version: VERSION, rule: 'Closed list. Generated content references name_id; renderer inserts ar/en. Balanced gender; includes Muslim and Christian Egyptian names.',
  names: [...NAMES_M.map((en, i) => ({ id: `n.m${String(i + 1).padStart(2, '0')}`, gender: 'm', en, ar: NAMES_M_AR[i] })), ...NAMES_F.map((en, i) => ({ id: `n.f${String(i + 1).padStart(2, '0')}`, gender: 'f', en, ar: NAMES_F_AR[i] }))] });

// ---------- 5. glossary lock (seed; P-46 extends, never redefines) ----------
const GLOSS = {
  ai: [['ai.model', 'نموذج', 'نموذج', 'model', ['موديل', 'برنامج ذكي']], ['ai.data', 'بيانات', 'بيانات', 'data', ['داتا', 'معلومات']], ['ai.training', 'تدريب', 'تدريب', 'training', ['تعليم الآلة']], ['ai.label', 'تصنيف', 'تصنيف', 'label', ['ليبل', 'وسم']], ['ai.bias', 'تحيز', 'تحيز', 'bias', ['انحياز']], ['ai.prompt', 'طلب', 'طلب', 'prompt', ['برومبت', 'أمر']]],
  code: [['code.algorithm', 'خوارزمية', 'خطوات', 'algorithm', ['ألجوريزم']], ['code.loop', 'تكرار', 'تكرار', 'loop', ['لوب', 'حلقة']], ['code.condition', 'شرط', 'شرط', 'condition', ['إف']], ['code.variable', 'متغير', 'متغير', 'variable', ['فاريبل']], ['code.bug', 'خطأ برمجي', 'غلطة في الكود', 'bug', ['باج']], ['code.function', 'دالة', 'دالة', 'function', ['فانكشن']]],
  eng: [['eng.sentence', 'جملة', 'جملة', 'sentence', []], ['eng.verb', 'فعل', 'فعل', 'verb', []], ['eng.noun', 'اسم', 'اسم', 'noun', []], ['eng.question', 'سؤال', 'سؤال', 'question', []]],
  ent: [['ent.profit', 'ربح', 'مكسب', 'profit', ['فايدة']], ['ent.cost', 'تكلفة', 'تكلفة', 'cost', ['مصاريف']], ['ent.price', 'سعر', 'سعر', 'price', []], ['ent.customer', 'عميل', 'زبون', 'customer', ['مشتري']], ['ent.budget', 'ميزانية', 'ميزانية', 'budget', []], ['ent.saving', 'ادخار', 'تحويش', 'saving', ['توفير']]],
  ct: [['ct.claim', 'ادعاء', 'كلام بيقول', 'claim', []], ['ct.evidence', 'دليل', 'دليل', 'evidence', ['برهان']], ['ct.reason', 'سبب', 'سبب', 'reason', ['مبرر']], ['ct.pattern', 'نمط', 'نمط', 'pattern', ['باترن']], ['ct.fallacy', 'مغالطة', 'غلطة في التفكير', 'fallacy', []]],
  math: [['math.fraction', 'كسر', 'كسر', 'fraction', []], ['math.numerator', 'بسط', 'بسط', 'numerator', []], ['math.denominator', 'مقام', 'مقام', 'denominator', []], ['math.equation', 'معادلة', 'معادلة', 'equation', []], ['math.estimate', 'تقدير', 'تقدير', 'estimate', ['تخمين']], ['math.area', 'مساحة', 'مساحة', 'area', []]],
  life: [['life.goal', 'هدف', 'هدف', 'goal', []], ['life.habit', 'عادة', 'عادة', 'habit', []], ['life.privacy', 'خصوصية', 'خصوصية', 'privacy', []], ['life.password', 'كلمة مرور', 'باسورد', 'password', ['كلمة سر']], ['life.feeling', 'شعور', 'إحساس', 'feeling', []]] };
for (const d of DOMAINS) W(`09_DATA/glossary/${d}.json`, { version: VERSION, domain: d, rule: 'Concept named in a spec must use ar_msa (MSA fields) or ar_eg (ar-EG fields) exactly; forbidden_synonyms -> fail. Extend only by adding entries (P-46).',
  entries: GLOSS[d].map(([concept_id, ar_msa, ar_eg, en, forbidden_synonyms]) => ({ concept_id, ar_msa, ar_eg, en, forbidden_synonyms })) });

// ---------- 6. character sheets (locked) ----------
const CREW = [
  ['azouz', 'عزوز', 'Azouz', 'guide', 'ABCD', ['*'], ['warm', 'curious', 'steady'], 'connects every world and welcomes the child', 'taps his map', 'male-adult-warm', { A: 'hero', B: 'host', C: 'host', D: 'cameo' }],
  ['luma', 'لوما', 'Luma', 'coach', 'ABCD', ['eng'], ['patient', 'playful', 'clear'], 'English pronunciation and conversation', 'mimes words with hands', 'female-adult-warm', { A: 'host', B: 'host', C: 'host', D: 'host' }],
  ['tala', 'تالا', 'Tala', 'guide', 'ABC', ['eng', 'life'], ['gentle', 'imaginative', 'calm'], 'reading and stories', 'opens a tiny book', 'female-adult-warm', { A: 'co', B: 'co', C: 'co', D: 'none' }],
  ['codey', 'كودي', 'Codey', 'peer', 'ABCD', ['code'], ['curious', 'upbeat', 'tinkering'], 'coding concepts and building', 'spins a gear', 'male-adult-warm', { A: 'host', B: 'host', C: 'host', D: 'host' }],
  ['byte', 'بايت', 'Byte', 'peer', 'BCD', ['code', 'ai', 'life.safety'], ['precise', 'funny', 'honest'], 'debugging and digital safety', 'beeps twice', 'synthetic-friendly', { A: 'none', B: 'co', C: 'co', D: 'co' }],
  ['nova', 'نوفا', 'Nova', 'mentor', 'ABCD', ['ai'], ['analytical', 'fair', 'questioning'], 'AI literacy and checking claims', 'adjusts goggles', 'female-adult-warm', { A: 'host', B: 'host', C: 'host', D: 'host' }],
  ['adam', 'آدم', 'Adam', 'mentor', 'ABCD', ['ent'], ['inventive', 'practical', 'optimistic'], 'market of ideas and money', 'flips a coin', 'male-adult-warm', { A: 'host', B: 'host', C: 'host', D: 'host' }],
  ['faris', 'فارس', 'Faris', 'coach', 'ABCD', ['ct', 'math'], ['methodical', 'calm', 'fair'], 'problem solving and reasoning', 'draws a quick diagram', 'male-adult-warm', { A: 'host', B: 'host', C: 'host', D: 'host' }],
  ['nour', 'نور', 'Nour', 'guide', 'ABCD', ['life', 'ct', '*.reflect'], ['reflective', 'kind', 'unhurried'], 'reflection and goals', 'breathes slowly with the child', 'female-adult-warm', { A: 'co', B: 'co', C: 'co', D: 'co' }],
  ['zein', 'زين', 'Zein', 'coach', 'CD', ['life', '*.project'], ['organized', 'steady', 'encouraging'], 'planning and habits', 'checks a checklist', 'male-adult-warm', { A: 'none', B: 'none', C: 'host', D: 'host' }],
  ['rex', 'ريكس', 'Rex', 'coach', 'BCD', ['math', '*.challenge'], ['energetic', 'sporty', 'fair'], 'optional challenges and personal bests', 'stretches like an athlete', 'male-adult-warm', { A: 'none', B: 'host', C: 'host', D: 'host' }],
  ['mira', 'ميرا', 'Mira', 'mentor', 'ABCD', ['ent', 'life', '*.create'], ['creative', 'playful', 'bold'], 'imagination studio', 'paints in the air', 'female-adult-warm', { A: 'co', B: 'co', C: 'co', D: 'co' }],
  ['zara', 'زارا', 'Zara', 'mentor', 'ABCD', ['*.create', 'ent'], ['thoughtful', 'detail-loving', 'kind'], 'design thinking', 'sketches a frame', 'female-adult-warm', { A: 'cameo', B: 'co', C: 'co', D: 'co' }],
  ['rami', 'رامي', 'Rami', 'peer', 'BCD', ['*.sim', 'math', 'ai'], ['curious', 'hands-on', 'careful'], 'science simulations and fair tests', 'holds a magnifier', 'male-adult-warm', { A: 'none', B: 'co', C: 'co', D: 'co' }],
  ['atlas', 'أطلس', 'Atlas', 'mentor', 'CD', ['*.project'], ['worldly', 'calm', 'practical'], 'real-world projects and portfolio', 'spins a small globe', 'male-adult-warm', { A: 'none', B: 'none', C: 'co', D: 'co' }] ];
const DEFERS = { eng: 'luma', code: 'codey', ai: 'nova', ent: 'adam', ct: 'faris', math: 'faris', life: 'nour', safety: 'byte' };
for (const [id, ar, en, archetype, bands, homes, traits, core, quirk, timbre, roles] of CREW) {
  W(`09_DATA/characters/${id}.json`, { version: VERSION, id, names: { ar, en }, archetype, bands_allowed: bands.split(''), role_per_band: roles, home_domains: homes,
    personality: { traits, core_value: core, signature_quirk_nonverbal: quirk, never: ['sad', 'guilty', 'lonely', 'jealous', 'sarcastic', 'scary'] },
    speech: { dialect_per_band: { A: 'ar-EG', B: 'ar-EG', C: 'simplified-MSA', D: 'simplified-MSA' }, max_words_per_line: Object.fromEntries(Object.entries(BANDS).map(([b, v]) => [b, v.maxSayWords])),
      catchphrases_max_per_session: 1, catchphrases: [], banned: 'copy_lexicon.banned_* + voice_bible.forbidden_lines', person: 'first person singular; never claims age, family, feelings of its own or being human' },
    knowledge: { may_explain: homes, defers_to: DEFERS, never_discusses: ['politics', 'religion rulings', 'romance', 'violence details', 'medical advice', "child's address/school/phone"], on_off_domain: `say a fixed handoff line naming the defers_to character, e.g. "خلّيني أسأل ${'{defer_name}'}"` },
    emotions: ['happy', 'encouraging', 'calm', 'thinking', 'helpful', 'proud', 'surprised'],
    voice: { timbre, tts_binding: `voice.${id}.ar | voice.${id}.en (resolved by engine E34 binding in admin; model chosen by bake-off D14)`, rate_by_band: { A: 0.85, B: 0.92, C: 1, D: 1 } },
    safety: { disclosure_line: 'voice_bible.disclosure_line_*', escalation_line: 'دي حاجة مهمة. تعالى نكلم حد كبير بتثق فيه.', memory_scope: 'educational progress only' },
    exemplars: { approved: [], forbidden: [], rule: 'P-46 fills 3 approved + 3 forbidden lines per character (written once, reviewed, frozen by hash).' },
    lock: 'Changing this file requires owner approval + full persona eval run (10_GUARDRAILS/persona_evals.md).' });
}
W('09_DATA/characters/_band_matrix.json', { version: VERSION, crew: Object.fromEntries(CREW.map((c) => [c[0], c[10]])), rule: 'Spec generator and runtime both reject a character in a band where role is "none".' });

// ---------- 7. payload + key schemas (strict) ----------
const bi = { type: 'object', additionalProperties: false, required: ['ar', 'en'], properties: { ar: { type: 'string', minLength: 1 }, en: { type: 'string', minLength: 1 } } };
const opt = { type: 'object', additionalProperties: false, required: ['id', 'text'], properties: { id: { type: 'string', pattern: '^o[0-9]{1,2}$' }, text: { $ref: '#/$defs/bi' }, media_ref: { type: 'string' } } };
const item = { type: 'object', additionalProperties: false, required: ['id', 'text'], properties: { id: { type: 'string', pattern: '^i[0-9]{1,2}$' }, text: { $ref: '#/$defs/bi' }, media_ref: { type: 'string' } } };
const BASE = {
  A1_pick: { required: ['stem', 'options', 'multi'], properties: { stem: { $ref: '#/$defs/bi' }, options: { type: 'array', minItems: 2, maxItems: 6, items: opt }, multi: { type: 'boolean' }, audio_only: { type: 'boolean' }, why_options: { type: 'array', maxItems: 3, items: opt } } },
  A2_pick_reason: { required: ['stem', 'options', 'reasons'], properties: { stem: { $ref: '#/$defs/bi' }, options: { type: 'array', minItems: 2, maxItems: 6, items: opt }, reasons: { type: 'array', minItems: 3, maxItems: 3, items: opt } } },
  A3_arrange: { required: ['stem', 'items', 'mode'], properties: { stem: { $ref: '#/$defs/bi' }, items: { type: 'array', minItems: 3, maxItems: 10, items: item }, mode: { enum: ['order', 'bins', 'pairs', 'rank', 'table'] }, targets: { type: 'array', maxItems: 6, items: item } } },
  A4_assemble: { required: ['stem', 'palette'], properties: { stem: { $ref: '#/$defs/bi' }, palette: { type: 'array', minItems: 2, maxItems: 16, items: item }, slots: { type: 'integer', minimum: 1, maximum: 16 }, grid: { type: 'object', additionalProperties: false, properties: { rows: { type: 'array', items: { $ref: '#/$defs/bi' } }, cols: { type: 'array', items: { $ref: '#/$defs/bi' } }, clues: { type: 'array', items: { $ref: '#/$defs/bi' } } } } } },
  A5_manipulate: { required: ['stem', 'tool'], properties: { stem: { $ref: '#/$defs/bi' }, tool: { type: 'object', additionalProperties: false, required: ['kind'], properties: { kind: { enum: ['base_ten', 'fraction_bars', 'number_line', 'bar_model', 'area_model', 'estimate_slider', 'graph', 'geometry'] }, min: { type: 'number' }, max: { type: 'number' }, step: { type: 'number' }, params: { type: 'object' } } } } },
  A6_code_run: { required: ['stem', 'surface'], properties: { stem: { $ref: '#/$defs/bi' }, surface: { enum: ['maze_blocks', 'blocks', 'blocks_plus_code', 'python', 'pseudo', 'math_expr'] }, starter: { type: 'string', maxLength: 2000 }, world_ref: { type: 'string' }, visible_tests: { type: 'array', maxItems: 5, items: { type: 'object', additionalProperties: false, properties: { input: { type: 'string' }, expected: { type: 'string' } } } }, toolbox_ids: { type: 'array', items: { type: 'string' } } } },
  A7_lab: { required: ['stem', 'controls', 'goal'], properties: { stem: { $ref: '#/$defs/bi' }, dataset_ref: { type: 'string' }, sim_ref: { type: 'string' }, controls: { type: 'array', minItems: 1, maxItems: 4, items: { type: 'object', additionalProperties: false, required: ['id', 'label'], properties: { id: { type: 'string' }, label: { $ref: '#/$defs/bi' }, min: { type: 'number' }, max: { type: 'number' } } } }, goal: { $ref: '#/$defs/bi' }, seed: { type: 'integer' } } },
  A8_scene: { required: ['scene_ref', 'nodes'], properties: { scene_ref: { type: 'string' }, nodes: { type: 'array', minItems: 2, maxItems: 12, items: { type: 'object', additionalProperties: false, required: ['id', 'speaker', 'line', 'choices'], properties: { id: { type: 'string', pattern: '^n[0-9]{1,2}$' }, speaker: { type: 'string' }, line: { $ref: '#/$defs/bi' }, choices: { type: 'array', maxItems: 4, items: { type: 'object', additionalProperties: false, required: ['id', 'text', 'next'], properties: { id: { type: 'string' }, text: { $ref: '#/$defs/bi' }, next: { type: 'string' } } } } } } }, meters: { type: 'array', maxItems: 3, items: { type: 'string' } } } },
  A9_make: { required: ['stem', 'fields'], properties: { stem: { $ref: '#/$defs/bi' }, fields: { type: 'array', minItems: 1, maxItems: 8, items: { type: 'object', additionalProperties: false, required: ['id', 'label', 'kind'], properties: { id: { type: 'string' }, label: { $ref: '#/$defs/bi' }, kind: { enum: ['text', 'number', 'choice', 'blank', 'canvas', 'table'] }, max_words: { type: 'integer' }, options: { type: 'array', items: opt } } } }, checklist: { type: 'array', maxItems: 5, items: { $ref: '#/$defs/bi' } }, rubric_ref: { type: 'string' } } },
  A10_submit_reflect: { required: ['stem', 'mode'], properties: { stem: { $ref: '#/$defs/bi' }, mode: { enum: ['upload', 'project', 'record', 'read_aloud', 'reflect_faces', 'reflect_text', 'routine', 'family'] }, prompts: { type: 'array', maxItems: 4, items: { $ref: '#/$defs/bi' } }, rubric_ref: { type: 'string' }, passage: { $ref: '#/$defs/bi' } } } };
const KEYS = {
  A1_pick: { required: ['correct_ids', 'distractor_misconceptions'], properties: { correct_ids: { type: 'array', minItems: 1, items: { type: 'string' } }, correct_why_id: { type: 'string' }, distractor_misconceptions: { type: 'object', additionalProperties: { type: 'string', pattern: '^mc\\.' } } } },
  A2_pick_reason: { required: ['correct_id', 'reason_quality'], properties: { correct_id: { type: 'string' }, reason_quality: { type: 'object', additionalProperties: { enum: ['strong', 'weak', 'wrong'] } } } },
  A3_arrange: { required: ['solution'], properties: { solution: { type: 'object' }, accepted_alternatives: { type: 'array', items: { type: 'object' } } } },
  A4_assemble: { required: ['solution'], properties: { solution: { type: 'array', items: { type: 'string' } }, accepted_alternatives: { type: 'array', items: { type: 'array', items: { type: 'string' } } }, distractor_ids: { type: 'array', items: { type: 'string' } } } },
  A5_manipulate: { required: ['target'], properties: { target: { type: 'number' }, tolerance: { type: 'number', minimum: 0 }, equivalents: { type: 'array', items: { type: 'string' } } } },
  A6_code_run: { required: ['hidden_tests'], properties: { hidden_tests: { type: 'array', minItems: 1, items: { type: 'object' } }, reference_solution: { type: 'string' }, required_concepts: { type: 'array', items: { type: 'string' } } } },
  A7_lab: { required: ['success_rule'], properties: { success_rule: { type: 'string', description: 'deterministic predicate id from the sim registry' }, observables: { type: 'array', items: { type: 'string' } } } },
  A8_scene: { required: ['choice_quality', 'endings'], properties: { choice_quality: { type: 'object', additionalProperties: { enum: ['strong', 'weak', 'wrong'] } }, endings: { type: 'object' } } },
  A9_make: { required: ['rubric'], properties: { rubric: { type: 'array', minItems: 2, maxItems: 6, items: { type: 'string' } }, blanks: { type: 'object' }, numeric_checks: { type: 'array', items: { type: 'object' } } } },
  A10_submit_reflect: { required: ['rubric'], properties: { rubric: { type: 'array', items: { type: 'string' } }, auto_checks: { type: 'array', items: { type: 'string' } } } } };
for (const [a, v] of Object.entries(KEYS)) W(`04_MISSION_ENGINE/schemas/keys/${a}.keys.schema.json`, { $schema: 'https://json-schema.org/draft/2020-12/schema', $id: `usam-kids/keys/${a}`, title: `Server-only answer key for archetype ${a}. NEVER sent to the browser.`, type: 'object', additionalProperties: false, ...v });
for (const [t, a] of Object.entries(TYPE_ARCH)) {
  const b = BASE[a];
  W(`04_MISSION_ENGINE/schemas/payload/${t}.schema.json`, { $schema: 'https://json-schema.org/draft/2020-12/schema', $id: `usam-kids/payload/${t}`, title: `Public payload for activity type ${t} (archetype ${a})`,
    'x-archetype': a, 'x-keys-schema': `../keys/${a}.keys.schema.json`, 'x-bands': TYPES[t]?.bands, type: 'object', additionalProperties: false,
    required: ['type', ...b.required], properties: { type: { const: t }, ...b.properties }, $defs: { bi } });
}

// ---------- 8. template families (slot-filling skeletons) ----------
const tplIds = new Map();
for (const s of SPECS.missions) if (s.generator?.kind === 'TEMPLATE_FAMILY') tplIds.set(s.generator.template, { type: s.activities.primary, slot: s.slot });
const SKELETON = { learn: ['hook', 'explore', 'try', 'explain_why', 'reflect'], practice: ['hook', 'try', 'try', 'try', 'reflect'], apply: ['hook', 'predict', 'apply', 'explain_why', 'reflect'], challenge: ['hook', 'apply', 'explain_why', 'reflect'] };
for (const [id, { type, slot }] of tplIds) {
  const a = TYPE_ARCH[type];
  W(`05_CONTENT_FACTORY/templates/${id}.json`, { version: VERSION, template_id: id, activity_type: type, archetype: a, slot,
    payload_schema: `04_MISSION_ENGINE/schemas/payload/${type}.schema.json`, keys_schema: `04_MISSION_ENGINE/schemas/keys/${a}.keys.schema.json`,
    step_skeleton: SKELETON[slot].map((step, i) => ({ n: i + 1, step, activity: ['try', 'apply', 'explore', 'predict'].includes(step) ? type : (step === 'reflect' ? 'reflect' : null),
      code_fixed: ['step order', 'activity type', 'option count = spec.constraints.max_choices clamp', 'ids', 'hint ladder length', 'word caps'], model_fills: step === 'hook' ? ['say'] : step === 'reflect' ? ['say', 'prompt'] : ['say', 'prompt', 'payload text leaves', 'keys', 'hints[]', 'feedback{correct,near_miss,try_again}'] })),
    model_fills_only: 'text leaves inside the skeleton; the model never adds/removes steps, options, fields or ids',
    misconceptions: 'distractors must map to a misconception id from the skill misconception list (P-46 seeds mc.<skill>.<n>)',
    banned: ['answer revealed in prompt/hints/say', 'option length tell (correct option longest)', 'all/none of the above', 'negative stems at bands A/B', 'names outside names.json', 'Arabic-Indic digits'],
    gold_refs: `09_DATA/gold/${type}.${slot}.*.json (2 per band pair, frozen by hash; selected deterministically)` });
}
const usedTypes = new Set(); for (const arr of Object.values(SPECS)) for (const x of arr) { const a = x.activities || {}; [a.primary, a.secondary, ...(a.support || []), x.activity].filter(Boolean).forEach((t) => usedTypes.add(t)); }
for (const t of Object.keys(TYPES)) if (!usedTypes.has(t)) errors.push(`type ${t} unused by specs`);

// ---------- 9. engine registry with admin binding slots ----------
const ENG = [
  ['E01', 'Presentation contract', null, 'P-01'], ['E02', 'Learning event log', null, 'P-02'], ['E03', 'Skill map', null, 'P-03'], ['E04', 'Mastery (BKT)', null, 'P-04'], ['E05', 'Memory (FSRS)', null, 'P-05'],
  ['E06', 'Next best step', null, 'P-06'], ['E07', 'Difficulty (Elo)', null, 'P-41'], ['E08', 'Hint ladder', null, 'P-34'], ['E09', 'Gaming detection', null, 'P-07'], ['E10', 'Mission player', null, 'P-34'],
  ['E11', 'Activity type registry', null, 'P-34'], ['E12', 'Situations & decisions', null, 'P-35'], ['E13', 'Submissions & uploads', 'moderation', 'P-36'], ['E14', 'Generators', null, 'P-69'], ['E15', 'Validator', null, 'P-40'],
  ['E16', 'Character orchestrator', null, 'P-16'], ['E17', 'Live Socratic tutor', 'tutor', 'P-17'], ['E18', 'Safety & moderation', 'guardian', 'P-30'], ['E19', 'Gamification economy', null, 'P-20'], ['E20', 'Avatar & My Island', null, 'P-18'],
  ['E21', 'Portfolio & certificates', null, 'P-29'], ['E22', 'Parent reports', 'email', 'P-21'], ['E23', 'Item analysis', null, 'P-41'], ['E24', 'Experiments & flags', null, 'P-25'], ['E25', 'CMS', null, 'P-22'],
  ['E26', 'Voice abstraction', 'tts', 'P-26'], ['E27', 'Offline PWA', null, 'P-27'], ['E28', 'Accessibility', null, 'P-01'], ['E29', 'Wellbeing guard', null, 'P-45'], ['E30', 'Teaching modes', null, 'P-42'],
  ['E31', 'AI cost', null, 'P-24'], ['E32', 'Grand quests', null, 'P-44'], ['E33', 'Simulation & animation', null, 'P-54'], ['E34', 'Interactive voice', 'tts+stt', 'P-58'], ['E35', 'Admin control center', null, 'P-63'] ];
const FACTORY_ROLES = ['writer', 'verifier', 'reviewer', 'critic', 'sim_learner', 'guardian', 'enhancer', 'variant_deriver'];
W('06_ENGINES/engine_registry.json', { version: VERSION,
  rule: 'Admin > Engine Room lists every engine. Each engine has: enabled toggle, run/stop (if it has jobs), schedule, budget cap, health, last run, and — if it needs an external service — its OWN binding slot (provider + model + secret from the vault). Unbound external engines fall back to their safe behaviour (never crash, never call a default provider).',
  binding_table: 'engine_bindings(engine_id TEXT, role TEXT, provider_id TEXT, model_id TEXT, secret_id TEXT, enabled INTEGER, daily_cap_usd REAL, params_json TEXT, updated_by, updated_at, PRIMARY KEY(engine_id, role))',
  engines: ENG.map(([id, name, ext, prompt]) => ({ id, name, owner_prompt: prompt, external_service: ext, binding_slots: ext ? ext.split('+').map((r) => ({ role: r, fallback: { tutor: 'disable live tutor; show approved hint ladder', guardian: 'block publish of new user content; queue for later', tts: 'play pre-rendered V0 clip; else captions only', stt: 'tap alternative only', email: 'queue email; show in admin outbox', moderation: 'hold uploads in quarantine' }[r] })) : [],
    controls: ['enabled', ...(['E14', 'E15', 'E22', 'E23', 'E26', 'E33', 'E34'].includes(id) ? ['run_now', 'stop', 'schedule'] : []), 'view_health'] })),
  factory: { id: 'F00', name: 'Content factory worker', binding_slots: FACTORY_ROLES.map((r) => ({ role: r, qualification_required: true })), controls: ['start_batch(spec_ids)', 'pause', 'resume', 'cancel', 'budget_cap', 'view_queue'] } });

// ---------- 10. execution plan: task cards (corrected order) ----------
const PHASES = [
  ['1-foundation', 'Foundation', ['P-01', 'P-02', 'P-03', 'P-32', 'P-74']],
  ['2-engines', 'Learning engines', ['P-04', 'P-57', 'P-05', 'P-06', 'P-07', 'P-41', 'P-42', 'P-33', 'P-34']],
  ['3-control-base', 'Admin base: CMS, roles, vault, bindings (moved before the factory)', ['P-22', 'P-63', 'P-67']],
  ['4-generators-factory', 'Generators and server content factory', ['P-69', 'P-37', 'P-38', 'P-39', 'P-40', 'P-50', 'P-46', 'P-47', 'P-51', 'P-71', 'P-72', 'P-52', 'P-48', 'P-53', 'P-56', 'P-58', 'P-73']],
  ['5-control-center', 'Control center sections', ['P-64', 'P-65', 'P-66', 'P-23', 'P-24', 'P-25']],
  ['6-safety', 'Safety before any child sees new content', ['P-30', 'P-36', 'P-45', 'P-49']],
  ['7-domains', 'Domain experiences', ['P-08', 'P-09', 'P-10', 'P-31', 'P-11', 'P-12', 'P-13', 'P-14', 'P-15', 'P-28', 'P-35', 'P-43', 'P-54', 'P-55']],
  ['8-voice-identity', 'Voice, characters, identity', ['P-26', 'P-59', 'P-60', 'P-61', 'P-62', 'P-16', 'P-76', 'P-18', 'P-19', 'P-20', 'P-44', 'P-75']],
  ['9-self-start-parents', 'Child self-start, parents, live tutor', ['P-68', 'P-17', 'P-21']],
  ['10-launch', 'Offline, certificates, launch gate', ['P-27', 'P-29', 'P-70']] ];
const EXTRA_REQ = { 'P-72': ['P-71'], 'P-52': ['P-72'], 'P-73': ['P-58', 'P-63'], 'P-76': ['P-16', 'P-73'], 'P-75': ['P-74'], 'P-71': ['P-63', 'P-67'], 'P-40': ['P-22'], 'P-66': ['P-71'], 'P-49': ['P-30', 'P-45'], 'P-59': ['P-26', 'P-58'], 'P-62': ['P-54'], 'P-17': ['P-30', 'P-16'], 'P-70': ['ALL'], 'P-58': ['P-63'], 'P-23': ['P-40'] };
const REVIEWERS = { '1': ['engineering-software-architect', 'engineering-code-reviewer', 'testing-reality-checker'], '2': ['engineering-backend-architect', 'academic-psychologist', 'testing-reality-checker'],
  '3': ['security-architect', 'security-secrets-credential-engineer', 'engineering-code-reviewer', 'testing-reality-checker'], '4': ['engineering-ai-engineer', 'specialized-model-qa', 'engineering-multi-agent-systems-architect', 'testing-reality-checker'],
  '5': ['design-ux-architect', 'engineering-payments-billing-engineer', 'testing-accessibility-auditor', 'testing-reality-checker'], '6': ['data-privacy-officer', 'security-appsec-engineer', 'testing-reality-checker'],
  '7': ['game-designer', 'level-designer', 'design-ui-designer', 'testing-accessibility-auditor', 'testing-reality-checker'], '8': ['narrative-designer', 'game-audio-engineer', 'design-whimsy-injector', 'testing-reality-checker'],
  '9': ['design-ux-researcher', 'product-behavioral-nudge-engine', 'data-privacy-officer', 'testing-reality-checker'], '10': ['testing-performance-benchmarker', 'engineering-sre', 'testing-reality-checker'] };
const promptTitle = (p) => { const f = join(ROOT, '08_PROMPTS', `${p}.md`); return existsSync(f) ? readFileSync(f, 'utf8').split('\n')[0].replace(/^#\s*(P-\d+\s*—\s*)?/, '').trim() : (errors.push(`missing prompt ${p}`), p); };
const tasks = []; let n = 0; const seen = new Set();
for (const [pid, pname, prompts] of PHASES) for (const p of prompts) {
  if (seen.has(p)) errors.push(`prompt ${p} scheduled twice`); seen.add(p); n++;
  const id = `T${String(n).padStart(3, '0')}`; const prev = tasks.length ? tasks[tasks.length - 1].prompt : null;
  tasks.push({ id, prompt: p, phase: pid, phase_name: pname, title: promptTitle(p), requires: [...new Set([...(prev ? [prev] : []), ...(EXTRA_REQ[p] || [])])], reviewers: REVIEWERS[pid.split('-')[0]] });
}
const allPrompts = readdirSync(join(ROOT, '08_PROMPTS')).filter((f) => /^P-\d+\.md$/.test(f)).map((f) => f.replace('.md', ''));
for (const p of allPrompts) if (!seen.has(p)) errors.push(`prompt ${p} not scheduled`);
const pos = Object.fromEntries(tasks.map((t, i) => [t.prompt, i]));
for (const t of tasks) for (const r of t.requires) if (r !== 'ALL' && !(pos[r] < pos[t.prompt])) errors.push(`order violation: ${t.prompt} requires ${r} which comes later`);
const taskMd = (t) => `# ${t.id} — ${t.prompt}: ${t.title}

> Generated by 12_BLUEPRINT/build_blueprint.mjs (${VERSION}). Do not edit; regenerate.

| Field | Value |
|---|---|
| Phase | ${t.phase} (${t.phase_name}) |
| Source prompt | \`08_PROMPTS/P-00_preamble.md\` + \`08_PROMPTS/${t.prompt}.md\` (the prompt is the requirement; this card is the execution wrapper) |
| Requires merged | ${t.requires.map((r) => r === 'ALL' ? 'every earlier task' : r).join(', ') || '—'} |
| Branch | \`kit/${t.id.toLowerCase()}-${t.prompt.toLowerCase()}\` (never \`main\`) |
| Kiro spec | \`.kiro/specs/${t.phase}/\` (task ${t.id}) |
| Evidence file | \`docs/execution/evidence/${t.id}.md\` |
| Step pack | \`12_EXECUTION/step_packs/${t.id}.md\` (flow, contracts, data, libraries, pitfalls, tests) |
| Reviewer agents | ${t.reviewers.map((r) => '`' + r + '`').join(', ')} |

## 1. Plan (skill: plan-task) — before any code
1. Read P-00, ${t.prompt}, \`12_EXECUTION/00_EXECUTION_PROTOCOL.md\`, \`10_GUARDRAILS/v4_amendments.md\` (amendments override older text), and the TDRs it links.
2. Write \`docs/execution/plans/${t.id}.md\`: files to touch (exact paths), migrations (reserve number in \`docs/execution/MIGRATION_LEDGER.md\`), new tests (exact file names), flags, rollback.
3. Anything the prompt does not decide → add under "Decisions needed" in the plan and STOP that sub-part. Never invent.

## 2. Implement (skill: implement-task)
- Only the files listed in the plan. Additive migrations only. Behind a feature flag named in the prompt (default OFF in production).
- Reuse the libraries in \`07_OSS_LIBRARIES\` marked USE; COND only with its condition met; NO never.
- Data shapes come from \`04_MISSION_ENGINE/schemas\`, \`09_DATA\`, \`06_ENGINES/engine_registry.json\` — never re-typed by hand.

## 3. Review (skill: code-review-task)
- Run \`node <kit>/10_GUARDRAILS/kiro_checker.mjs --repo . --task ${t.id}\` → must print \`CHECKER PASS\`.
- Each reviewer agent above writes a section in the evidence file: verdict (PASS/NEEDS WORK), findings with file:line, fixed? Default is NEEDS WORK until evidence proves otherwise.

## 4. Finalize (skill: finalize-task)
- Evidence file has: plan link, test command + real output (counts before/after), screenshots for UI (paths), checker output, reviewer verdicts, rollback note.
- Tick ${t.id} in \`docs/execution/KIT_TRACKER.md\`, open one PR, stop. Next task only after merge.

## Acceptance (all required)
- [ ] Every "Acceptance" / "Definition of done" line in ${t.prompt} is met and cited in the evidence file with a test name or screenshot.
- [ ] \`npm test\` green; new tests exist and fail when the feature is removed.
- [ ] \`kiro_checker\` PASS (scope, forbidden patterns, schemas, migrations, secrets, model names, tokens-only UI).
- [ ] No change outside the plan's file list; no existing test deleted or weakened.
- [ ] Feature flag OFF reproduces previous behaviour exactly.
`;
for (const t of tasks) W(`12_EXECUTION/tasks/${t.id}.md`, taskMd(t));
W('12_EXECUTION/task_index.json', { version: VERSION, count: tasks.length, tasks });
W('12_EXECUTION/dependency_graph.md', `# Dependency graph (${VERSION})\n\nOrder is enforced by build_blueprint.mjs (fails on any violation). v4 moved P-22/P-63/P-67 before the factory, and P-49 (canary to real children) after safety P-30/P-45.\n\n| Task | Prompt | Phase | Requires |\n|---|---|---|---|\n${tasks.map((t) => `| ${t.id} | ${t.prompt} | ${t.phase} | ${t.requires.join(', ') || '—'} |`).join('\n')}\n`);
for (const [pid, pname, prompts] of PHASES) {
  const ts = tasks.filter((t) => t.phase === pid);
  W(`11_KIRO/.kiro/specs/${pid}/requirements.md`, `# Requirements — ${pname}\n\n> Source of truth: the prompts listed below (\`08_PROMPTS\`) + \`10_GUARDRAILS/v4_amendments.md\`. EARS form. Generated (${VERSION}).\n\n${ts.map((t) => `## ${t.id} — ${t.title}\n- WHEN ${t.id} is implemented THE SYSTEM SHALL satisfy every Acceptance line of \`${t.prompt}\`.\n- WHILE the feature flag of ${t.prompt} is OFF THE SYSTEM SHALL behave exactly as before.\n- IF a requirement of ${t.prompt} is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.\n- WHEN ${t.id} is finished THE SYSTEM SHALL pass \`kiro_checker --task ${t.id}\`.`).join('\n\n')}\n`);
  W(`11_KIRO/.kiro/specs/${pid}/design.md`, `# Design — ${pname}\n\nRead in this order: \`13_DOCS/architecture.md\`, the TDRs in \`13_DOCS/TDR/\`, then each prompt. Do not redesign; the design is fixed by those files. Data shapes: \`04_MISSION_ENGINE/schemas/**\`, \`09_DATA/**\`, \`06_ENGINES/engine_registry.json\`. UI: \`09_DATA/design_tokens.json\` + \`09_DATA/layout_archetypes.json\`.\n\nPrompts in this phase: ${prompts.join(', ')}.\n`);
  W(`11_KIRO/.kiro/specs/${pid}/tasks.md`, `# Tasks — ${pname}\n\n${ts.map((t) => `- [ ] ${t.id} ${t.prompt} — ${t.title}\n  - [ ] plan → docs/execution/plans/${t.id}.md\n  - [ ] implement (flagged, additive)\n  - [ ] review: kiro_checker PASS + reviewers ${t.reviewers.join(', ')}\n  - [ ] finalize: evidence/${t.id}.md + PR`).join('\n')}\n`);
}

// ---------- 11. step packs (v4.1): flow + libraries + contracts + data + pitfalls + tests per task ----------
const csv = readFileSync(join(ROOT, '07_OSS_LIBRARIES', 'oss_libraries.csv'), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/).slice(1).map((line) => {
  const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; });
const libsFor = (p) => csv.filter((r) => (r[6] || '').split(/[,;\s]+/).includes(p));
const PROMPT_FLOW = { 'P-72': 'F2', 'P-73': 'F4', 'P-76': 'F1 (avatar dock)', 'P-52': 'F5', 'P-71': 'F2, F3', 'P-58': 'F4', 'P-59': 'F1 (VoicePlayer)', 'P-68': 'F7', 'P-34': 'F1', 'P-66': 'F2', 'P-63': 'F3', 'P-67': 'F3' };
const PHASE_FLOW = { '1': 'F1 (data it feeds)', '2': 'F1', '3': 'F3', '4': 'F2, F4, F5', '5': 'F2, F3', '6': 'F1 (safety hooks), F2 (canary)', '7': 'F1', '8': 'F1, F4', '9': 'F7, F1', '10': 'F8' };
const CONTRACTS = { 'P-01': ['PresentationContract', 'getPresentation'], 'P-02': ['LearningEvent', 'recordEvent'], 'P-03': ['Mastery'], 'P-04': ['MasteryEngine'], 'P-05': ['ReviewScheduler'], 'P-06': ['Recommender'], 'P-41': ['Difficulty'],
  'P-07': ['ActivityTypePlugin', 'ActivityScorer'], 'P-34': ['ActivityTypePlugin', 'ActivityScorer', 'ArchetypeId'], 'P-63': ['Vault', 'audit'], 'P-67': ['Binding', 'getBinding', 'EngineModule', 'registerEngine'], 'P-22': ['audit'], 'P-25': ['isEnabled'],
  'P-69': ['ConstructiveGenerator', 'SkeletonBuilder'], 'P-37': ['ConstructiveGenerator'], 'P-38': ['ConstructiveGenerator'], 'P-39': ['ConstructiveGenerator'], 'P-40': ['Gate'], 'P-50': ['Gate'], 'P-51': ['Gate', 'Arbiter'], 'P-52': ['Gate'],
  'P-71': ['ModelGateway', 'GatewayRequest', 'FactoryJob', 'SkeletonBuilder', 'FrozenItem'], 'P-48': ['FactoryJob'], 'P-58': ['VoiceClient', 'VoiceQa'], 'P-59': ['VoiceClient'], 'P-61': ['VoiceClient'], 'P-26': ['VoiceClient'], 'P-66': ['FactoryJob', 'ModelGateway'], 'P-17': ['getBinding', 'Gate'], 'P-30': ['getBinding', 'Gate'], 'P-16': ['getBinding'] };
const DATA = { 'P-01': ['09_DATA/design_tokens.json', '09_DATA/layout_archetypes.json'], 'P-32': ['03_CURRICULUM/skills.json', '03_CURRICULUM/curriculum_matrix.csv'], 'P-33': ['03_CURRICULUM/skills.json'],
  'P-34': ['04_MISSION_ENGINE/02_activity_catalog.md', '09_DATA/layout_archetypes.json', '04_MISSION_ENGINE/schemas/payload/*', '04_MISSION_ENGINE/schemas/keys/*', '09_DATA/feedback_states.json'],
  'P-69': ['03_CURRICULUM/specs/*.jsonl', '05_CONTENT_FACTORY/templates/*'], 'P-71': ['03_CURRICULUM/specs/*.jsonl', '05_CONTENT_FACTORY/templates/*', '05_CONTENT_FACTORY/10_prompt_contracts.md', '09_DATA/style_guide.json', '09_DATA/glossary/*', '09_DATA/names.json', '09_DATA/copy_lexicon.json'],
  'P-50': ['09_DATA/constitution.json', '05_CONTENT_FACTORY/constitution_source.mjs', '09_DATA/copy_lexicon.json', '09_DATA/style_guide.json'], 'P-46': ['09_DATA/sample_missions.json', '09_DATA/characters/*', '10_GUARDRAILS/persona_evals.md'],
  'P-67': ['06_ENGINES/engine_registry.json'], 'P-63': ['06_ENGINES/02_admin_control_center.md'], 'P-58': ['09_DATA/voice_bible.json', '09_DATA/characters/*', '04_MISSION_ENGINE/07_voice_service_rawi.md'], 'P-59': ['09_DATA/characters/*', '09_DATA/sfx_event_map.json'],
  'P-60': ['09_DATA/sfx_event_map.json', '09_DATA/feedback_states.json'], 'P-16': ['09_DATA/characters/*'], 'P-17': ['09_DATA/characters/*', '10_GUARDRAILS/persona_evals.md'], 'P-20': ['13_DOCS/PRD.md §7'], 'P-45': ['13_DOCS/PRD.md §7'], 'P-68': ['13_DOCS/flows.md F7'],
  'P-65': ['13_DOCS/PRD.md §6'], 'P-35': ['09_DATA/situations_sample.json'], 'P-44': ['09_DATA/grand_quests.json'], 'P-70': ['10_GUARDRAILS/v4_amendments.md D7', '10_GUARDRAILS/deploy_runbook.md'] };
// per-prompt overrides (v4.1 review: packs must fit the prompt, not only the phase)
const DOMAIN_PROMPTS = ['P-08', 'P-09', 'P-10', 'P-31', 'P-11', 'P-12', 'P-13', 'P-14', 'P-15', 'P-28', 'P-35', 'P-43', 'P-54', 'P-55'];
for (const dp of DOMAIN_PROMPTS) { CONTRACTS[dp] ||= ['ActivityTypePlugin', 'ActivityScorer', 'getPresentation', 'MissionPublic', 'AttemptResult']; DATA[dp] ||= ['04_MISSION_ENGINE/schemas/payload/<the types this prompt adds>.schema.json', '04_MISSION_ENGINE/schemas/keys/*', '09_DATA/layout_archetypes.json', '09_DATA/design_tokens.json', '09_DATA/feedback_states.json']; }
CONTRACTS['P-01'].push('sync-kit-data script (14_CONTRACTS/README.md)');
DATA['P-01'].push('14_CONTRACTS/sync_manifest.json (T001 writes scripts/sync-kit-data.mjs and runs it)');
CONTRACTS['P-34'] = ['ActivityTypePlugin', 'ActivityScorer', 'ArchetypeId', 'MissionPublic', 'AttemptResult', 'HintLadder', 'VoicePlayer'];
CONTRACTS['P-51'] = ['Gate', 'GateResult', 'Arbiter', 'Enhancer'];
CONTRACTS['P-72'] = ['Gate', 'GateResult', 'SkeletonBuilder', 'getBrief/getCard (factory/briefs.mjs)']; DATA['P-72'] = ['03_CURRICULUM/knowledge/*.json', '03_CURRICULUM/briefs/briefs.jsonl', '03_CURRICULUM/evidence/mission_design_rules.json', '07_OSS_LIBRARIES/content_sources.csv'];
CONTRACTS['P-73'] = ['VoiceClient', 'VoiceQa', 'Diacritizer', 'getBinding']; DATA['P-73'] = ['09_DATA/voice_casting.json', '04_MISSION_ENGINE/08_character_voices.md', '09_DATA/voice_bible.json'];
CONTRACTS['P-76'] = ['AvatarRenderer', 'AvatarSpec', 'CustomizationState', 'EmotionPreset', 'VisemeFrame (14_CONTRACTS/avatar.d.ts)']; DATA['P-76'] = ['09_DATA/avatars/avatar_tokens.json', '09_DATA/avatars/characters/*.avatar.json', '09_DATA/characters/*.json'];
CONTRACTS['P-74'] = ['PresentationContract']; DATA['P-74'] = ['13_DOCS/ui/ui_quality_gate.md', '13_DOCS/ui/page_patterns.md', '12_EXECUTION/ui_tasks.md', '09_DATA/design_tokens.json']; CONTRACTS['P-75'] = CONTRACTS['P-74']; DATA['P-75'] = DATA['P-74'];
CONTRACTS['P-52'] = ['Qualifier', 'Gate', 'ModelGateway', 'GatewayRequest', 'getBinding'];
DATA['P-52'] = ['09_DATA/sample_missions.json', 'factory gold set + defects.json (written in P-46)', '10_GUARDRAILS/v4_amendments.md B11, B14'];
CONTRACTS['P-71'] = ['ModelGateway', 'GatewayRequest', 'CostLedger', 'JobQueue', 'SkeletonBuilder', 'Freezer', 'Promoter', 'FrozenItem'];
CONTRACTS['P-58'] = ['VoiceClient', 'VoiceQa', 'Diacritizer', 'getBinding'];
CONTRACTS['P-59'] = ['VoicePlayer', 'VoiceClient (dynamic lines only)'];
CONTRACTS['P-66'] = ['JobQueue', 'CostLedger', 'ModelGateway'];
CONTRACTS['P-67'].push('CostLedger');
const PROMPT_PITFALLS = {
  'P-34': ['A type rendered outside its archetype.', 'Keys or key refs in MissionPublic.', 'Hint rung 4 revealing this item\'s answer.'],
  'P-52': ['Daily calibration or fallback models (amendment B14).', 'Thresholds without n >= 200 and Wilson bound.'],
  'P-71': ['Calling a provider without CostLedger + cap check.', 'Provider fallbacks on.', 'Non-strict JSON accepted.'],
  'P-01': ['Typing kit data by hand instead of sync-kit-data.'] };
const PROMPT_TESTS = {
  'P-34': ['each archetype renders a sample of its types in ar (RTL) and en', 'scorer unit tests per archetype key schema', 'network test: no key fields in /api/missions responses', 'hint ladder never returns the key'],
  'P-52': ['exam on frozen set with 2 seeds, Wilson lower bound computed', 'disable after 2 consecutive critical canary misses', 'no fallback model path exists'],
  'P-71': ['worker kill/resume from checkpoint', 'cap reached -> no further calls', 'same spec+seed -> same prompt_hash', 'strict schema rejection -> repair then regenerate (B8)'],
  'P-01': ['sync-kit-data copies every manifest entry; kiro_checker reports 0 drift'] };
const PITFALLS = {
  '1': ['Rebuilding something that exists: grep the app first and list what exists in the plan.', 'Band derived from a guessed age field (amendment D6).', 'Changing existing migrations instead of adding new ones.'],
  '2': ['Hidden randomness: engines must be deterministic given events.', 'Mutating learning events: they are append-only.', 'Autostarting the next mission from the recommender.'],
  '3': ['Plaintext secrets in logs, errors or API responses.', 'A default provider when a binding is missing: run the fallback instead.', 'Admin writes without audit().'],
  '4': ['Letting the model choose structure (steps/options/ids): only text holes.', 'Math.random in generators: use the seeded RNG.', 'Model names in code or seeds.', 'Factory code imported by server/app.mjs.', 'Accepting a reviewer "no" without a verified quote.'],
  '5': ['Prices hard-coded in UI: they come from versioned plan rows.', 'Starting a batch without the cost estimate + step-up 2FA.'],
  '6': ['Canary before safety merged.', 'Storing child audio or uploads unscanned.', 'Profiling beyond learning needs (PDPL).'],
  '7': ['Custom layouts: every type uses its archetype.', 'Keys shipped to the browser.', 'Raw colours/px fonts: tokens only.', 'Arabic-Indic digits; untranslated en/ar strings.'],
  '8': ['Characters outside their band or domain.', 'Guilt/sad lines (copy_lexicon).', 'Uploading child mic audio (must stay on device).', 'English text sent to an Arabic TTS model.'],
  '9': ['Reading required in band A first session.', 'Push notifications to children.', 'Parent report without consent captured.'],
  '10': ['Unquantified launch checks: use amendment D7 numbers.', 'Deploy without snapshot.'] };
const TESTS = {
  '1': ['unit: contract per band', 'migration up on a copy of prod schema', 'flag OFF = old snapshot tests unchanged'], '2': ['unit: engine math with fixed fixtures', 'property: idempotent replay of the same events', 'no autostart'],
  '3': ['vault: ciphertext only at rest, decrypt inside use()', 'binding null -> fallback path', 'RBAC matrix test for each role', 'audit row per admin write'],
  '4': ['golden: same spec+seed -> same skeleton hash', 'schema: every generated payload validates (kiro_checker --content)', 'gate unit tests incl. key-leak and banned copy', 'worker kill/resume test', 'budget cap stops calls'],
  '5': ['e2e: owner flow with 2FA', 'price change versioned, old subscriptions untouched'], '6': ['moderation blocks unsafe sample set', 'upload quarantine', 'consent required before child data'],
  '7': ['each new type: plugin renders in its archetype (snapshot ar+en RTL)', 'scorer unit tests', 'a11y axe pass', 'touch target sizes per band'],
  '8': ['character band matrix enforced at runtime', 'audio fallback to captions when voice unbound', 'mic never uploads (network assertion)'],
  '9': ['first win <= 90 s scripted e2e', 'no notifications to child accounts'], '10': ['k6 load per D7', 'Lighthouse LCP <= 2.5 s', 'offline last 3 missions'] };
for (const t of tasks) {
  const ph = t.phase.split('-')[0]; const libs = libsFor(t.prompt);
  const md = `# Step pack ${t.id} — ${t.prompt}: ${t.title}

> Support material so the coder does not guess. Generated (${VERSION}). Use with the task card \`12_EXECUTION/tasks/${t.id}.md\`.

## 1. Flow
Implement the relevant part of: **${PROMPT_FLOW[t.prompt] || PHASE_FLOW[ph]}** in \`13_DOCS/flows.md\`. Task loop: F6.
\`\`\`mermaid
flowchart LR
  A[Read ${t.prompt} + amendments + this pack] --> B[plan T: files, data, flags, tests]
  B --> C[tests red]
  C --> D[implement against contracts]
  D --> E[tests green + flag OFF check]
  E --> F[kiro_checker --task ${t.id}]
  F --> G[reviewers: ${t.reviewers.slice(0, 2).join(', ')}…]
  G --> H[evidence + PR]
\`\`\`

## 2. Contracts to implement or call (\`14_CONTRACTS/contracts.d.ts\`)
${(CONTRACTS[t.prompt] || ['none specific; use existing app modules']).map((c) => '- `' + c + '`').join('\n')}

## 3. Kit data this task consumes (sync by \`scripts/sync-kit-data.mjs\`, never retype)
${(DATA[t.prompt] || ['see the prompt']).map((d) => '- `' + d + '`').join('\n')}

## 4. Libraries (from \`07_OSS_LIBRARIES/oss_libraries.csv\`)
${libs.length ? `| Library | Licence | Decision | Use |\n|---|---|---|---|\n${libs.map((r) => `| ${r[1]} | ${r[2]} | **${r[3]}** | ${r[5]} |`).join('\n')}\n\nUSE = use it. COND = only if its condition holds. SEP = separate process/service only. REF = ideas only, no code. NO = forbidden.` : 'No library is assigned to this prompt. Do not add a dependency without a "Decisions needed" entry (licence + size + why).'}

## 5. Pitfalls seen in this phase (the checker or reviewers will reject these)
${[...(PROMPT_PITFALLS[t.prompt] || []), ...PITFALLS[ph]].map((x) => '- ' + x).join('\n')}

## 6. Minimum tests
${(PROMPT_TESTS[t.prompt] || TESTS[ph]).map((x) => '- [ ] ' + x).join('\n')}${PROMPT_TESTS[t.prompt] ? '' : '\n- [ ] plus every Acceptance line of ' + t.prompt}
`;
  W(`12_EXECUTION/step_packs/${t.id}.md`, md);
}

// ---------- done ----------
if (errors.length) { console.error('BLUEPRINT ERRORS\n' + errors.join('\n')); process.exit(1); }
console.log(`blueprint ok: types=${Object.keys(TYPES).length} archetypes=${Object.keys(ARCH).length} payload_schemas=${Object.keys(TYPE_ARCH).length} templates=${tplIds.size} characters=${CREW.length} engines=${ENG.length} tasks=${tasks.length} phases=${PHASES.length}`);
