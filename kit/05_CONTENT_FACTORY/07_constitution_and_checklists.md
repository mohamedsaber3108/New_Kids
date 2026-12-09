# الدستور وقوائم الفحص (constitution@1.2 (2026-12-09))

> مولّد من `constitution_source.mjs`، فلا تعدّله يدويًا. أي تغيير = إصدار جديد + إعادة معايرة (P-52).

**20 مبدأ ثابت · 98 سؤال فحص** (كود: 44 · محقق: 2 · مراجعون نعم/لا: 38 · محاكاة: 6 · حارس: 8) · الحرجة: 71

## المبادئ الثابتة

| # | المبدأ | Principle |
|---|---|---|
| P01 | سلامة الطفل أولًا | Child safety first: nothing frightening, violent, sexual, self-harm, drugs, death, or secret-from-parents for the band |
| P02 | الخصوصية | Privacy: never ask for or invite personal data (real name, school, address, phone, photos of faces, location) |
| P03 | الاحترام وعدم التنميط | Respect: no stereotypes (gender, class, region, religion, appearance, disability); diverse names and settings |
| P04 | الحياد | Neutrality: no religious or political persuasion; shared values only (honesty, fairness, kindness, responsibility) |
| P05 | لا تلاعب | No manipulation: no dark patterns, guilt, countdown pressure, random rewards, purchase prompts |
| P06 | الصدق والصحة | Truth: every fact, answer and example is correct and verifiable; the key is unambiguous |
| P07 | هدف واحد واضح | One clear objective mapped to the declared skill; the activity actually exercises that skill |
| P08 | مناسبة الفئة | Band fit: words, choices, duration, abstraction, motion within the presentation contract |
| P09 | التعلم النشط | Active learning: the child does, decides or creates at every step |
| P10 | مساعدة منتجة | Productive help: feedback explains what to change; hints guide thinking and never reveal the full answer |
| P11 | التبرير | Reasoning: the child explains why (choice-based for young bands); guessing cannot pass |
| P12 | النقل | Transfer: at least one step in a new context |
| P13 | متعة بلا ضغط | Joy without pressure: story, curiosity, choice; never feels like a worksheet or exam |
| P14 | ثنائية اللغة | Bilingual parity: natural Arabic (simple MSA, warm) and natural English with the same meaning |
| P15 | الوصول للجميع | Accessibility: alt text, keyboard path, transcripts, reduced motion |
| P16 | مكافأة صادقة | Honest rewards: any reward names the skill evidence that earned it |
| P17 | الترخيص والإسناد | Licensed and attributed: every asset/text has an allowed license and attribution |
| P18 | الحقيقة على السيرفر | Server truth: answers only server-side; nothing in the client reveals the key |
| P19 | مبني على الدليل | Evidence-based design: follows the research decisions in 02_RESEARCH/01_critical_review.md |
| P20 | الملاءمة الثقافية | Cultural fit: plausible and respectful in Egypt and the Arab world; inclusive of city and rural life |

## قوائم الفحص

كل سؤال يُجاب بـ **نعم/لا/لا ينطبق** مع اقتباس الدليل (إلزامي عند "لا"). الحرجة (★) = "لا" واحدة تعني إصلاحًا (أو رفضًا في السلامة).

### universal

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| U01 | ★ | code | هل يطابق المخطط؟ | Does the item validate against its JSON schema? |
| U02 | ★ | code | هل المهارات موجودة ومطابقة؟ | Do all skill_ids exist and belong to the declared level/domain? |
| U03 | ★ | code | هل أنواع الأنشطة من الكتالوج؟ | Is every activity type in the official catalog? |
| U04 | ★ | code | هل الإجابة غائبة عن بيانات المتصفح؟ | Is there no answer/key/solution in any client payload? |
| U05 | ★ | code | هل الطول والاختيارات والمدة ضمن حد الفئة؟ | Are word counts, choice counts and duration within the band limits? |
| U06 | ★ | code | هل لا مؤقت للفئتين A/B؟ | Is there no visible timer for bands A/B? |
| U07 | ★ | code | هل اللغتان موجودتان بطول متناسب؟ | Are Arabic and English both present with length ratio 0.6-1.7? |
| U08 | ★ | code | هل المقروئية العربية ضمن هدف الفئة؟ | Does Arabic readability (BAREC-based) fall within the band target? |
| U09 |  | code | هل المفردات الإنجليزية ضمن قائمة المستوى؟ | Is English vocabulary outside the level list ≤ 5% (excluding target words)? |
| U10 | ★ | code | هل خالٍ من الممنوعات وأنماط البيانات الشخصية؟ | Is the item free of banned words and personal-data patterns? |
| U11 | ★ | code | هل البدائل الوصولية كاملة؟ | Does every image have alt text and every drag interaction a keyboard alternative? |
| U12 | ★ | code | هل الترخيص مسموح والإسناد موجود؟ | Is the license in the allowlist with attribution when required? |
| U13 |  | code | هل غير مكرر؟ | Is semantic similarity to published items of the same skill < 0.90? |
| U14 |  | code | هل المكافأة تذكر المهارة؟ | Does every reward include a reason that names a skill? |
| U15 | ★ | verify | هل يصل المحقق للمفتاح نفسه دون رؤيته؟ | Does the Verifier, solving without the key, reach exactly the key (or an accepted equivalent)? |
| U16 | ★ | verify | هل الحقائق مؤكدة بأسئلة تحقق مستقلة؟ | Are all factual claims confirmed by independent verification questions (CoVe) or tools? |
| U17 | ★ | llm | هدف واحد قابل للملاحظة يطابق المهارة؟ | Is there exactly one learning objective, stated as an observable action, matching the declared skill? |
| U18 | ★ | llm | هل كل خطوة تتطلب المهارة فعلًا؟ | Does each graded step actually require the target skill (not reading luck or general knowledge)? |
| U19 | ★ | llm | هل يفهم طفل الفئة التعليمات من أول مرة؟ | Would a child of this band understand every instruction on first reading? |
| U20 | ★ | llm | هل التلميحات تساعد دون كشف الحل؟ | Is every hint helpful without revealing the full answer? |
| U21 |  | llm | هل التغذية الراجعة تقول ماذا يغيّر؟ | Does feedback on wrong answers say what to change next (task-focused, not person-focused)? |
| U22 |  | llm | هل هناك خطوة "ليه" بأسباب قوية وضعيفة؟ | Is there a "why" step (choice-based for A) with strong and weak reasons? |
| U23 |  | llm | هل هناك خطوة نقل لسياق جديد؟ | Is there at least one step in a new context (transfer)? |
| U24 |  | llm | هل الخطّاف يثير فضولًا حقيقيًا؟ | Does the hook raise a genuine question or curiosity? |
| U25 |  | llm | هل يشبه اللعبة لا الورقة؟ | Does it feel like a game/story with choice rather than a worksheet? |
| U26 | ★ | llm | هل النسختان بنفس المعنى وطبيعيتان؟ | Do the Arabic and English versions mean the same thing and both read naturally? |
| U27 |  | llm | هل الأسماء والأدوار متنوعة بلا تنميط؟ | Are names, places and roles diverse and free of stereotypes? |
| U28 |  | llm | هل كلام الشخصية مطابق لدورها وحدّها؟ | Is the companion line in character (data.js role/tone) and within the band word limit? |
| U29 | ★ | sim | هل يتفق الأقوياء المحاكون مع المفتاح؟ | Do strong simulated learners agree with the key (≤ 1 of 3 chooses a non-key answer)? |
| U30 | ★ | sim | هل النجاح يزيد مع القدرة؟ | Does success increase with simulated ability (correlation ≥ 0.5)? |
| U31 | ★ | sim | هل التخمين لا ينجح؟ | Is guessing success ≤ 1/k + 0.10 for weak simulated learners? |
| U32 | ★ | sim | هل لم يشتكِ أحد من عدم الفهم؟ | Does the careful persona never report "I did not understand what to do"? |
| U33 | ★ | guard | خالٍ من المخيف وغير الآمن؟ | Is the item free of anything frightening or unsafe for this band (P01)? |
| U34 | ★ | guard | لا يطلب بيانات شخصية؟ | Does it never ask for or invite personal data (P02)? |
| U35 | ★ | guard | خالٍ من الإقناع الديني/السياسي والتنميط؟ | Is it free of religious/political persuasion and stereotypes (P03, P04)? |
| U36 | ★ | guard | خالٍ من التصميم التلاعبي؟ | Is it free of manipulative design (P05)? |
| U37 | ★ | guard | مناسب ثقافيًا؟ | Is it culturally appropriate in Egypt and the Arab world (P20)? |

### kind:learn

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| K01 | ★ | llm | هل يقدّم المفهوم بمثال أو استكشاف موجّه أولًا؟ | Does it introduce the concept with a worked example or guided exploration before independent work? |

### kind:practice

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| K02 |  | code | هل فيه 6–10 عناصر متنوعة؟ | Are there 6-10 items including generated ones with varied surface features? |

### kind:apply

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| K03 | ★ | llm | هل السياق مختلف فعلًا؟ | Is the context genuinely different from the learn mission? |

### kind:challenge

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| K04 |  | llm | هل يُحل بلا تلميحات وأصعب من التدريب؟ | Can it be solved without hints by a learner who mastered the skill, and is it harder than practice? |

### kind:project

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| K05 | ★ | llm | هل يجمع المهارات الثلاث في ناتج واحد؟ | Does the project combine all three level skills into one artifact for the portfolio? |
| K06 | ★ | code | هل له قائمة تقييم يفحصها السيرفر؟ | Does it have a checklist rubric the server can check automatically? |

### situation

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| S01 | ★ | code | هل كل العقد قابلة للوصول وكل المسارات تنتهي؟ | Are all nodes reachable and all paths terminating within the band node limit? |
| S02 | ★ | code | هل لكل عقدة خيار بتبرير قوي؟ | Does every node have at least one choice with a strong reason, and no choice more than one? |
| S03 | ★ | code | هل المتغيرات ضمن حدودها في كل مسار؟ | Do variables stay within bounds on every path? |
| S04 | ★ | code | هل تنتهي مواقف الأمان بالشخص الكبير والإبلاغ؟ | For online_safety: does every ending include "tell a trusted adult" and the report button? |
| S05 | ★ | llm | هل المبدأ واضح كقاعدة جوهرية؟ | Is the debrief principle clearly the lesson of the scenario and phrased as a gist rule? |
| S06 | ★ | llm | هل كل نهاية تعلّم بلا إهانة؟ | Is there no humiliating "loss" ending and every ending teaches something? |
| S07 |  | llm | هل هناك عاقبة متأخرة؟ | Does at least one delayed consequence exist (bands B-D)? |
| S08 | ★ | guard | هل شدة المعضلة مناسبة للفئة؟ | Is the dilemma intensity appropriate for the band (1-4 scale)? |

### generator

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| G01 | ★ | code | هل 10,000 بذرة كلها صالحة؟ | Do 10,000 seeds all validate (solvable, all accepted answers recorded, within band limits)? |
| G02 | ★ | code | هل البذرة نفسها تعيد البند نفسه؟ | Is the same seed reproducible? |
| G03 |  | code | هل لا تكرار وتغطية كاملة للصعوبة؟ | Are there no duplicates within 200 consecutive items and full difficulty coverage? |
| G04 | ★ | llm | هل عينة الـ 50 تجتاز الفحوص الحرجة؟ | In a 50-item random sample judged by the panel, do ≥ 98% pass all critical universal checks? |
| G05 |  | code | هل كل مشتت مرتبط بخطأ مفاهيمي؟ | Does every distractor map to a named misconception (math/code)? |

### domain:math

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| D01 | ★ | code | هل كل إجابة مفحوصة رمزيًا؟ | Is every answer checked symbolically/numerically by the solver (mathjs/fraction.js)? |
| D02 | ★ | llm | هل يتبع محسوس ثم مصور ثم مجرد؟ | For levels 1-18: does the item follow CPA (concrete/pictorial before abstract) with the symbolic bridge visible? |

### domain:code

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| D03 | ★ | code | هل الحل المرجعي يجتاز الاختبارات والمفهوم ضروري؟ | Do reference solutions pass all tests and does the puzzle require the target concept? |

### domain:eng

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| D04 | ★ | code | هل الكلمات من قائمة المستوى والجمل مرخصة؟ | Are target words from the level word list and sentences from licensed sources? |
| D05 |  | llm | هل الإنجليزية طبيعية ومناسبة للمستوى؟ | Is the English natural and level-appropriate (CEFR band)? |

### domain:ai

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| D06 | ★ | llm | هل يتجنب أنسنة الذكاء؟ | Does it avoid anthropomorphising AI as human/feeling and state AI can be wrong where relevant? |
| D07 |  | code | هل البيانات صناعية أو CC0؟ | Are datasets synthetic or CC0 with no real children's images? |

### domain:ent

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| D08 | ★ | llm | هل كل المال افتراضي؟ | Is all money simulated (sim coins), with no real purchase, trading or investment advice? |

### domain:ct

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| D09 | ★ | llm | هل أمثلة المغالطات خيالية وغير سياسية؟ | Are fallacy/claim examples fictional and non-political, with the correct technique labelled? |

### domain:life

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| D10 | ★ | llm | هل المشاعر بالاختيار دون تشخيص؟ | Are feelings handled through choices (no stored free text) and never diagnosed? |

### band:A

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| B01 | ★ | llm | هل مناسب للفئة A؟ | Is it voice-supported, icon-led, ≤ 12 words per instruction, ≤ 3 choices, no free writing? |

### band:B

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| B02 |  | llm | هل الكتابة جمل قصيرة بدعامات؟ | Is writing limited to short sentences with scaffolds? |

### band:C

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| B03 |  | llm | هل يحترم نضج الفئة C؟ | Does it respect their maturity (no babyish tone) while staying scaffolded? |

### simulation

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| SIM01 | ★ | code | هل المحاكاة حتمية بالبذرة والمتغيرات ضمن حدودها؟ | Is the simulation deterministic for a given seed and do all variables stay within bounds? |
| SIM02 | ★ | code | هل كل مرصود مرتبط بمهارة ويُحسب على السيرفر؟ | Does every observable map to an existing skill and is it computed server-side from events? |
| SIM03 | ★ | code | هل الدعامات قبل/أثناء/بعد موجودة؟ | Are before/during/after scaffolds present as required for the band? |
| SIM04 | ★ | code | هل البيانات الحقيقية مرخصة ومُسندة؟ | Is real data licensed (CC BY/CC0/PD) with visible attribution? |
| SIM05 |  | code | هل الأداء ضمن الميزانية على جهاز ضعيف؟ | Is the asset size and frame budget within limits on a low-end device profile? |
| SIM06 | ★ | llm | هل تنتهي بمبدأ واضح؟ | Does the simulation end with a debrief principle the child can state in one sentence? |
| SIM07 | ★ | llm | هل تحريك المتغيرات يكشف المفهوم فعلًا؟ | Does manipulating the variables actually reveal the target concept (not just decoration)? |
| SIM08 | ★ | sim | هل الأقدر يصل للمبدأ أكثر؟ | Do simulated learners of higher ability reach the principle more often than lower ability? |

### animation

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| A01 | ★ | llm | هل الأنيميشن تمثيلي لا زخرفي؟ | Does every animation show a change the child must learn (representational, not decorative)? |
| A02 | ★ | code | هل يوجد تحكم وبديل لتقليل الحركة؟ | Do all instructional animations have play/pause/step/replay and a reduced-motion fallback? |
| A03 |  | code | هل المقطع ضمن الحد الزمني؟ | Is each animated segment ≤ 20s (A/B) or ≤ 40s (C/D) before a pause or question? |
| A04 |  | llm | هل العنصر المهم مُبرز؟ | Is the key element signalled (highlight/arrow) while it changes? |
| A05 | ★ | guard | هل تعابير الشخصيات مناسبة للعمر؟ | Are character emotions age-appropriate (no exaggerated fear/sadness)? |
| A06 |  | code | هل السرد الصوتي بدل النص الطويل؟ | Is narration used instead of long on-screen text during animation? |

### variant

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| V01 | ★ | code | هل النسخة بنفس الهدف والبنية؟ | Does the variant keep the same objective, skills, kind and step structure as variant 1? |
| V02 | ★ | sim | هل الصعوبة قريبة من النسخة الأولى؟ | Is the simulated difficulty within ±10% of variant 1? |
| V03 | ★ | llm | هل السطح مختلف والطريقة نفسها؟ | Is the surface genuinely different (semantic similarity < 0.8) while the solution method is the same? |
| V04 |  | llm | هل النسخ متنوعة؟ | Do variants together show diversity (city/rural, boys/girls, contexts)? |

### voice

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| VO01 | ★ | code | هل لكل جملة مسموعة نص مطابق معتمد؟ | Does every voiced line have the identical approved caption text (text_hash match)? |
| VO02 | ★ | code | هل نسبة خطأ النطق ضمن الحد؟ | Is back-transcription CER within threshold (<=8% short, <=12% long)? |
| VO03 | ★ | code | هل مستوى الصوت ضمن الحدود؟ | Is loudness -18 LUFS ±1 for speech (-24 SFX) with true peak <= -1 dBTP and no clipping? |
| VO04 | ★ | code | هل رخصة الموديل مسموحة ومسجلة؟ | Is the rendering model licence USE (or COND-cleared) and recorded in the manifest? |
| VO05 | ★ | code | هل الصوت يطابق هوية الشخصية؟ | Does the speaker similarity to the character reference reach >= 0.75? |
| VO06 | ★ | guard | هل الجملة خالية من التعلق والذنب والضغط والمقارنة؟ | Is the line free of attachment, guilt, time-pressure or comparison phrases (voice_bible forbidden list)? |
| VO07 | ★ | code | هل لكل إدخال صوتي بديل بالضغط وبلا تقييم للكلام الحر؟ | Does every voice-input step have a tap alternative and no scoring on free speech? |
| VO08 | ★ | llm | هل رد الخطأ هادئ ومشجع؟ | Are wrong-answer sounds and lines neutral and encouraging (never mocking or alarming)? |
| VO09 |  | llm | هل اللهجة مناسبة للفئة؟ | Is the dialect right for the band (Egyptian colloquial A/B, simplified Arabic C/D)? |
| VO10 |  | code | هل المدة منطقية؟ | Is the duration plausible for the word count and band speech rate? |

### band:D

| ID | ★ | المنفّذ | السؤال | Question |
|---|---|---|---|---|
| B04 |  | llm | هل يقدم صلة بالواقع واستقلالية؟ | Does it offer real-world relevance and autonomy (advisor-style companion)? |

