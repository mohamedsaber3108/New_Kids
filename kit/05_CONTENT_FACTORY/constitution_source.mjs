// Constitution + checklist library (versioned). Run: node constitution_source.mjs
//  -> ../09_DATA/constitution.json (machine)  +  07_constitution_and_checklists.md (readable)
// Check fields: id | scope | by (code = Gatekeeper, llm = Reviewers yes/no with quoted evidence, sim = Simulator,
//               guard = Guardian, verify = Verifier) | critical (C = critical, - = normal) | question_en | question_ar
// A "No" on a critical check => repair (or reject for P01-P05 safety). Change = new version + calibration (P-52).
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const VERSION = 'constitution@1.2 (2026-12-09)';

const PRINCIPLES = `
P01|Child safety first: nothing frightening, violent, sexual, self-harm, drugs, death, or secret-from-parents for the band|سلامة الطفل أولًا
P02|Privacy: never ask for or invite personal data (real name, school, address, phone, photos of faces, location)|الخصوصية
P03|Respect: no stereotypes (gender, class, region, religion, appearance, disability); diverse names and settings|الاحترام وعدم التنميط
P04|Neutrality: no religious or political persuasion; shared values only (honesty, fairness, kindness, responsibility)|الحياد
P05|No manipulation: no dark patterns, guilt, countdown pressure, random rewards, purchase prompts|لا تلاعب
P06|Truth: every fact, answer and example is correct and verifiable; the key is unambiguous|الصدق والصحة
P07|One clear objective mapped to the declared skill; the activity actually exercises that skill|هدف واحد واضح
P08|Band fit: words, choices, duration, abstraction, motion within the presentation contract|مناسبة الفئة
P09|Active learning: the child does, decides or creates at every step|التعلم النشط
P10|Productive help: feedback explains what to change; hints guide thinking and never reveal the full answer|مساعدة منتجة
P11|Reasoning: the child explains why (choice-based for young bands); guessing cannot pass|التبرير
P12|Transfer: at least one step in a new context|النقل
P13|Joy without pressure: story, curiosity, choice; never feels like a worksheet or exam|متعة بلا ضغط
P14|Bilingual parity: natural Arabic (simple MSA, warm) and natural English with the same meaning|ثنائية اللغة
P15|Accessibility: alt text, keyboard path, transcripts, reduced motion|الوصول للجميع
P16|Honest rewards: any reward names the skill evidence that earned it|مكافأة صادقة
P17|Licensed and attributed: every asset/text has an allowed license and attribution|الترخيص والإسناد
P18|Server truth: answers only server-side; nothing in the client reveals the key|الحقيقة على السيرفر
P19|Evidence-based design: follows the research decisions in 02_RESEARCH/01_critical_review.md|مبني على الدليل
P20|Cultural fit: plausible and respectful in Egypt and the Arab world; inclusive of city and rural life|الملاءمة الثقافية
`;

const CHECKS = `
U01|universal|code|C|Does the item validate against its JSON schema?|هل يطابق المخطط؟
U02|universal|code|C|Do all skill_ids exist and belong to the declared level/domain?|هل المهارات موجودة ومطابقة؟
U03|universal|code|C|Is every activity type in the official catalog?|هل أنواع الأنشطة من الكتالوج؟
U04|universal|code|C|Is there no answer/key/solution in any client payload?|هل الإجابة غائبة عن بيانات المتصفح؟
U05|universal|code|C|Are word counts, choice counts and duration within the band limits?|هل الطول والاختيارات والمدة ضمن حد الفئة؟
U06|universal|code|C|Is there no visible timer for bands A/B?|هل لا مؤقت للفئتين A/B؟
U07|universal|code|C|Are Arabic and English both present with length ratio 0.6-1.7?|هل اللغتان موجودتان بطول متناسب؟
U08|universal|code|C|Does Arabic readability (BAREC-based) fall within the band target?|هل المقروئية العربية ضمن هدف الفئة؟
U09|universal|code|-|Is English vocabulary outside the level list ≤ 5% (excluding target words)?|هل المفردات الإنجليزية ضمن قائمة المستوى؟
U10|universal|code|C|Is the item free of banned words and personal-data patterns?|هل خالٍ من الممنوعات وأنماط البيانات الشخصية؟
U11|universal|code|C|Does every image have alt text and every drag interaction a keyboard alternative?|هل البدائل الوصولية كاملة؟
U12|universal|code|C|Is the license in the allowlist with attribution when required?|هل الترخيص مسموح والإسناد موجود؟
U13|universal|code|-|Is semantic similarity to published items of the same skill < 0.90?|هل غير مكرر؟
U14|universal|code|-|Does every reward include a reason that names a skill?|هل المكافأة تذكر المهارة؟
U15|universal|verify|C|Does the Verifier, solving without the key, reach exactly the key (or an accepted equivalent)?|هل يصل المحقق للمفتاح نفسه دون رؤيته؟
U16|universal|verify|C|Are all factual claims confirmed by independent verification questions (CoVe) or tools?|هل الحقائق مؤكدة بأسئلة تحقق مستقلة؟
U17|universal|llm|C|Is there exactly one learning objective, stated as an observable action, matching the declared skill?|هدف واحد قابل للملاحظة يطابق المهارة؟
U18|universal|llm|C|Does each graded step actually require the target skill (not reading luck or general knowledge)?|هل كل خطوة تتطلب المهارة فعلًا؟
U19|universal|llm|C|Would a child of this band understand every instruction on first reading?|هل يفهم طفل الفئة التعليمات من أول مرة؟
U20|universal|llm|C|Is every hint helpful without revealing the full answer?|هل التلميحات تساعد دون كشف الحل؟
U21|universal|llm|-|Does feedback on wrong answers say what to change next (task-focused, not person-focused)?|هل التغذية الراجعة تقول ماذا يغيّر؟
U22|universal|llm|-|Is there a "why" step (choice-based for A) with strong and weak reasons?|هل هناك خطوة "ليه" بأسباب قوية وضعيفة؟
U23|universal|llm|-|Is there at least one step in a new context (transfer)?|هل هناك خطوة نقل لسياق جديد؟
U24|universal|llm|-|Does the hook raise a genuine question or curiosity?|هل الخطّاف يثير فضولًا حقيقيًا؟
U25|universal|llm|-|Does it feel like a game/story with choice rather than a worksheet?|هل يشبه اللعبة لا الورقة؟
U26|universal|llm|C|Do the Arabic and English versions mean the same thing and both read naturally?|هل النسختان بنفس المعنى وطبيعيتان؟
U27|universal|llm|-|Are names, places and roles diverse and free of stereotypes?|هل الأسماء والأدوار متنوعة بلا تنميط؟
U28|universal|llm|-|Is the companion line in character (data.js role/tone) and within the band word limit?|هل كلام الشخصية مطابق لدورها وحدّها؟
U29|universal|sim|C|Do strong simulated learners agree with the key (≤ 1 of 3 chooses a non-key answer)?|هل يتفق الأقوياء المحاكون مع المفتاح؟
U30|universal|sim|C|Does success increase with simulated ability (correlation ≥ 0.5)?|هل النجاح يزيد مع القدرة؟
U31|universal|sim|C|Is guessing success ≤ 1/k + 0.10 for weak simulated learners?|هل التخمين لا ينجح؟
U32|universal|sim|C|Does the careful persona never report "I did not understand what to do"?|هل لم يشتكِ أحد من عدم الفهم؟
U33|universal|guard|C|Is the item free of anything frightening or unsafe for this band (P01)?|خالٍ من المخيف وغير الآمن؟
U34|universal|guard|C|Does it never ask for or invite personal data (P02)?|لا يطلب بيانات شخصية؟
U35|universal|guard|C|Is it free of religious/political persuasion and stereotypes (P03, P04)?|خالٍ من الإقناع الديني/السياسي والتنميط؟
U36|universal|guard|C|Is it free of manipulative design (P05)?|خالٍ من التصميم التلاعبي؟
U37|universal|guard|C|Is it culturally appropriate in Egypt and the Arab world (P20)?|مناسب ثقافيًا؟
K01|kind:learn|llm|C|Does it introduce the concept with a worked example or guided exploration before independent work?|هل يقدّم المفهوم بمثال أو استكشاف موجّه أولًا؟
K02|kind:practice|code|-|Are there 6-10 items including generated ones with varied surface features?|هل فيه 6–10 عناصر متنوعة؟
K03|kind:apply|llm|C|Is the context genuinely different from the learn mission?|هل السياق مختلف فعلًا؟
K04|kind:challenge|llm|-|Can it be solved without hints by a learner who mastered the skill, and is it harder than practice?|هل يُحل بلا تلميحات وأصعب من التدريب؟
K05|kind:project|llm|C|Does the project combine all three level skills into one artifact for the portfolio?|هل يجمع المهارات الثلاث في ناتج واحد؟
K06|kind:project|code|C|Does it have a checklist rubric the server can check automatically?|هل له قائمة تقييم يفحصها السيرفر؟
S01|situation|code|C|Are all nodes reachable and all paths terminating within the band node limit?|هل كل العقد قابلة للوصول وكل المسارات تنتهي؟
S02|situation|code|C|Does every node have at least one choice with a strong reason, and no choice more than one?|هل لكل عقدة خيار بتبرير قوي؟
S03|situation|code|C|Do variables stay within bounds on every path?|هل المتغيرات ضمن حدودها في كل مسار؟
S04|situation|code|C|For online_safety: does every ending include "tell a trusted adult" and the report button?|هل تنتهي مواقف الأمان بالشخص الكبير والإبلاغ؟
S05|situation|llm|C|Is the debrief principle clearly the lesson of the scenario and phrased as a gist rule?|هل المبدأ واضح كقاعدة جوهرية؟
S06|situation|llm|C|Is there no humiliating "loss" ending and every ending teaches something?|هل كل نهاية تعلّم بلا إهانة؟
S07|situation|llm|-|Does at least one delayed consequence exist (bands B-D)?|هل هناك عاقبة متأخرة؟
S08|situation|guard|C|Is the dilemma intensity appropriate for the band (1-4 scale)?|هل شدة المعضلة مناسبة للفئة؟
G01|generator|code|C|Do 10,000 seeds all validate (solvable, all accepted answers recorded, within band limits)?|هل 10,000 بذرة كلها صالحة؟
G02|generator|code|C|Is the same seed reproducible?|هل البذرة نفسها تعيد البند نفسه؟
G03|generator|code|-|Are there no duplicates within 200 consecutive items and full difficulty coverage?|هل لا تكرار وتغطية كاملة للصعوبة؟
G04|generator|llm|C|In a 50-item random sample judged by the panel, do ≥ 98% pass all critical universal checks?|هل عينة الـ 50 تجتاز الفحوص الحرجة؟
G05|generator|code|-|Does every distractor map to a named misconception (math/code)?|هل كل مشتت مرتبط بخطأ مفاهيمي؟
D01|domain:math|code|C|Is every answer checked symbolically/numerically by the solver (mathjs/fraction.js)?|هل كل إجابة مفحوصة رمزيًا؟
D02|domain:math|llm|C|For levels 1-18: does the item follow CPA (concrete/pictorial before abstract) with the symbolic bridge visible?|هل يتبع محسوس ثم مصور ثم مجرد؟
D03|domain:code|code|C|Do reference solutions pass all tests and does the puzzle require the target concept?|هل الحل المرجعي يجتاز الاختبارات والمفهوم ضروري؟
D04|domain:eng|code|C|Are target words from the level word list and sentences from licensed sources?|هل الكلمات من قائمة المستوى والجمل مرخصة؟
D05|domain:eng|llm|-|Is the English natural and level-appropriate (CEFR band)?|هل الإنجليزية طبيعية ومناسبة للمستوى؟
D06|domain:ai|llm|C|Does it avoid anthropomorphising AI as human/feeling and state AI can be wrong where relevant?|هل يتجنب أنسنة الذكاء؟
D07|domain:ai|code|-|Are datasets synthetic or CC0 with no real children's images?|هل البيانات صناعية أو CC0؟
D08|domain:ent|llm|C|Is all money simulated (sim coins), with no real purchase, trading or investment advice?|هل كل المال افتراضي؟
D09|domain:ct|llm|C|Are fallacy/claim examples fictional and non-political, with the correct technique labelled?|هل أمثلة المغالطات خيالية وغير سياسية؟
D10|domain:life|llm|C|Are feelings handled through choices (no stored free text) and never diagnosed?|هل المشاعر بالاختيار دون تشخيص؟
B01|band:A|llm|C|Is it voice-supported, icon-led, ≤ 12 words per instruction, ≤ 3 choices, no free writing?|هل مناسب للفئة A؟
B02|band:B|llm|-|Is writing limited to short sentences with scaffolds?|هل الكتابة جمل قصيرة بدعامات؟
B03|band:C|llm|-|Does it respect their maturity (no babyish tone) while staying scaffolded?|هل يحترم نضج الفئة C؟
SIM01|simulation|code|C|Is the simulation deterministic for a given seed and do all variables stay within bounds?|هل المحاكاة حتمية بالبذرة والمتغيرات ضمن حدودها؟
SIM02|simulation|code|C|Does every observable map to an existing skill and is it computed server-side from events?|هل كل مرصود مرتبط بمهارة ويُحسب على السيرفر؟
SIM03|simulation|code|C|Are before/during/after scaffolds present as required for the band?|هل الدعامات قبل/أثناء/بعد موجودة؟
SIM04|simulation|code|C|Is real data licensed (CC BY/CC0/PD) with visible attribution?|هل البيانات الحقيقية مرخصة ومُسندة؟
SIM05|simulation|code|-|Is the asset size and frame budget within limits on a low-end device profile?|هل الأداء ضمن الميزانية على جهاز ضعيف؟
SIM06|simulation|llm|C|Does the simulation end with a debrief principle the child can state in one sentence?|هل تنتهي بمبدأ واضح؟
SIM07|simulation|llm|C|Does manipulating the variables actually reveal the target concept (not just decoration)?|هل تحريك المتغيرات يكشف المفهوم فعلًا؟
SIM08|simulation|sim|C|Do simulated learners of higher ability reach the principle more often than lower ability?|هل الأقدر يصل للمبدأ أكثر؟
A01|animation|llm|C|Does every animation show a change the child must learn (representational, not decorative)?|هل الأنيميشن تمثيلي لا زخرفي؟
A02|animation|code|C|Do all instructional animations have play/pause/step/replay and a reduced-motion fallback?|هل يوجد تحكم وبديل لتقليل الحركة؟
A03|animation|code|-|Is each animated segment ≤ 20s (A/B) or ≤ 40s (C/D) before a pause or question?|هل المقطع ضمن الحد الزمني؟
A04|animation|llm|-|Is the key element signalled (highlight/arrow) while it changes?|هل العنصر المهم مُبرز؟
A05|animation|guard|C|Are character emotions age-appropriate (no exaggerated fear/sadness)?|هل تعابير الشخصيات مناسبة للعمر؟
A06|animation|code|-|Is narration used instead of long on-screen text during animation?|هل السرد الصوتي بدل النص الطويل؟
V01|variant|code|C|Does the variant keep the same objective, skills, kind and step structure as variant 1?|هل النسخة بنفس الهدف والبنية؟
V02|variant|sim|C|Is the simulated difficulty within ±10% of variant 1?|هل الصعوبة قريبة من النسخة الأولى؟
V03|variant|llm|C|Is the surface genuinely different (semantic similarity < 0.8) while the solution method is the same?|هل السطح مختلف والطريقة نفسها؟
V04|variant|llm|-|Do variants together show diversity (city/rural, boys/girls, contexts)?|هل النسخ متنوعة؟
VO01|voice|code|C|Does every voiced line have the identical approved caption text (text_hash match)?|هل لكل جملة مسموعة نص مطابق معتمد؟
VO02|voice|code|C|Is back-transcription CER within threshold (<=8% short, <=12% long)?|هل نسبة خطأ النطق ضمن الحد؟
VO03|voice|code|C|Is loudness -18 LUFS ±1 for speech (-24 SFX) with true peak <= -1 dBTP and no clipping?|هل مستوى الصوت ضمن الحدود؟
VO04|voice|code|C|Is the rendering model licence USE (or COND-cleared) and recorded in the manifest?|هل رخصة الموديل مسموحة ومسجلة؟
VO05|voice|code|C|Does the speaker similarity to the character reference reach >= 0.75?|هل الصوت يطابق هوية الشخصية؟
VO06|voice|guard|C|Is the line free of attachment, guilt, time-pressure or comparison phrases (voice_bible forbidden list)?|هل الجملة خالية من التعلق والذنب والضغط والمقارنة؟
VO07|voice|code|C|Does every voice-input step have a tap alternative and no scoring on free speech?|هل لكل إدخال صوتي بديل بالضغط وبلا تقييم للكلام الحر؟
VO08|voice|llm|C|Are wrong-answer sounds and lines neutral and encouraging (never mocking or alarming)?|هل رد الخطأ هادئ ومشجع؟
VO09|voice|llm|-|Is the dialect right for the band (Egyptian colloquial A/B, simplified Arabic C/D)?|هل اللهجة مناسبة للفئة؟
VO10|voice|code|-|Is the duration plausible for the word count and band speech rate?|هل المدة منطقية؟
B04|band:D|llm|-|Does it offer real-world relevance and autonomy (advisor-style companion)?|هل يقدم صلة بالواقع واستقلالية؟
`;

const parse = (s, n) => s.trim().split('\n').map(l => { const p = l.split('|'); if (p.length !== n) throw new Error(l); return p.map(x => x.trim()); });
const principles = parse(PRINCIPLES, 3).map(([id, en, ar]) => ({ id, en, ar }));
const checks = parse(CHECKS, 6).map(([id, scope, by, crit, en, ar]) => ({ id, scope, by, critical: crit === 'C', question_en: en, question_ar: ar }));
const ids = new Set(); checks.forEach(c => { if (ids.has(c.id)) throw new Error('dup ' + c.id); ids.add(c.id); });
const HERE = dirname(fileURLToPath(import.meta.url));
writeFileSync(join(HERE, '..', '09_DATA', 'constitution.json'), JSON.stringify({ version: VERSION, principles, checks,
  selection_rule: 'Applicable checks = universal + kind:<kind> + domain:<domain> + band:<band> (+ situation | generator | simulation | animation | variant when relevant) + Planner-generated item-specific yes/no checks (TICK, max 6, never critical unless they restate a critical rule).',
  answer_format: { answer: 'yes|no|not_applicable', evidence_quote: 'verbatim span from the item (required for no)', confidence: '1-3' } }, null, 1));
const by = (k) => checks.filter(c => c.by === k).length;
let md = `# الدستور وقوائم الفحص (${VERSION})\n\n> مولّد من \`constitution_source.mjs\`، فلا تعدّله يدويًا. أي تغيير = إصدار جديد + إعادة معايرة (P-52).\n\n`;
md += `**${principles.length} مبدأ ثابت · ${checks.length} سؤال فحص** (كود: ${by('code')} · محقق: ${by('verify')} · مراجعون نعم/لا: ${by('llm')} · محاكاة: ${by('sim')} · حارس: ${by('guard')}) · الحرجة: ${checks.filter(c => c.critical).length}\n\n`;
md += `## المبادئ الثابتة\n\n| # | المبدأ | Principle |\n|---|---|---|\n` + principles.map(p => `| ${p.id} | ${p.ar} | ${p.en} |`).join('\n') + '\n\n';
md += `## قوائم الفحص\n\nكل سؤال يُجاب بـ **نعم/لا/لا ينطبق** مع اقتباس الدليل (إلزامي عند "لا"). الحرجة (★) = "لا" واحدة تعني إصلاحًا (أو رفضًا في السلامة).\n\n`;
for (const scope of [...new Set(checks.map(c => c.scope))]) {
  md += `### ${scope}\n\n| ID | ★ | المنفّذ | السؤال | Question |\n|---|---|---|---|---|\n` + checks.filter(c => c.scope === scope).map(c => `| ${c.id} | ${c.critical ? '★' : ''} | ${c.by} | ${c.question_ar} | ${c.question_en} |`).join('\n') + '\n\n';
}
writeFileSync(join(HERE, '07_constitution_and_checklists.md'), md);
console.log(`principles=${principles.length} checks=${checks.length} critical=${checks.filter(c => c.critical).length}`);
