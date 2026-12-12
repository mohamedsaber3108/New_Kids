# كتالوج الأنشطة: 66 نوعًا يستخدمها كل المحتوى

كل نشاط في أي مهمة هو **واحد من هذه الأنواع فقط**. أي نوع جديد يُضاف هنا أولًا، ثم في سجل الأنواع على السيرفر (`server/engines/activities/registry.mjs`، المهمة P-34)، مع:
- مدقق ومقيّم على السيرفر،
- بديل وصولي،
- اختبار.

**طرق التقييم:**
- `exact`: مقارنة بمفتاح.
- `set`: مجموعة أو ترتيب.
- `solver`: مُحلّل يتحقق من صحة أي حل، لا حل واحد فقط.
- `tests`: تشغيل اختبارات على كود الطفل في صندوق معزول.
- `rubric`: معيار من مستويات، يقترح فيه الذكاء الدرجة، والإتقان لا يعتمد عليه وحده.
- `completion`: إكمال فقط، بلا صح وخطأ.
- `reasoning`: تقييم جودة التبرير المختار.

**وزن الدليل:** `strong` يحسب للإتقان بالكامل، `medium` بنصف الوزن، `none` للتسجيل فقط.

## A. اختيار (Choose)

| المعرّف | ماذا يفعل الطفل | الفئات | التقييم | الدليل | البديل الوصولي |
|---|---|---|---|---|---|
| `choose_one` | يختار إجابة واحدة (نص أو صورة أو صوت) | A–D | exact | strong | قراءة صوتية + لوحة مفاتيح |
| `choose_many` | يختار كل الإجابات الصحيحة | B–D | set | strong | نفس السابق |
| `odd_one_out` | يختار المختلف ويبرر | A–D | exact + reasoning | strong | |
| `true_false_why` | صح/خطأ + اختيار السبب | A–D | exact + reasoning | strong | |
| `choose_with_reason` | يختار قرارًا، ثم يختار سببه من 3 أسباب | A–D | reasoning | strong | |
| `listen_choose` | يسمع كلمة أو جملة ويختار الصورة | A–C | exact | strong | نص مكتوب بديل |
| `estimate` | يقدّر على مقياس (منزلق) | A–D | tolerance | medium | إدخال رقم |

## B. ترتيب وتصنيف (Order & Sort)

| المعرّف | ماذا يفعل | الفئات | التقييم | الدليل | البديل |
|---|---|---|---|---|---|
| `order` | يرتب خطوات أو أحداثًا أو أرقامًا | A–D | set (order) | strong | أزرار أعلى/أسفل |
| `sort` | يفرز بطاقات في 2–4 مجموعات | A–D | set | strong | قائمة منسدلة لكل بطاقة |
| `match` | يوصل أزواجًا | A–D | set | strong | قوائم اختيار |
| `rank` | يرتب حسب الأهمية، بلا إجابة واحدة، مع تبرير | B–D | reasoning | medium | |
| `timeline` | يضع أحداثًا على خط زمني | B–D | set | strong | |
| `categorize_table` | يملأ جدولًا (خاصية × عنصر) | B–D | set | strong | |

## C. بناء بالقطع (Puzzle Build): قلب التجربة

| المعرّف | ماذا يفعل | الفئات | التقييم | الدليل | المكتبة |
|---|---|---|---|---|---|
| `block_puzzle` | يركب قطع كود بأشكال تتعشق؛ القطعة الخطأ لا تركب (ذاتية التصحيح) | A–C | tests/solver | strong | Blockly v13 + جسم قطع مخصص |
| `sentence_puzzle` | يركب جملة إنجليزية بقطع ملونة حسب نوع الكلمة | A–C | exact/set (عدة ترتيبات صحيحة) | strong | dnd-kit |
| `argument_puzzle` | يركب حجة: ادعاء + دليل + ربط + اعتراض | B–D | set + reasoning | strong | dnd-kit |
| `equation_build` | يبني معادلة بقطع أرقام وعمليات | B–D | solver (مكافئ رمزي) | strong | mathjs |
| `circuit_logic` | يبني بوابات منطق (و/أو/لا) | C–D | solver (جدول صدق) | strong | مخصص |
| `pattern_build` | يكمل أو يصمم نمطًا | A–C | solver (قاعدة) | strong | |

## D. أدوات رياضيات محسوسة (Manipulatives, CPA)

| المعرّف | ماذا يفعل | الفئات | التقييم | الدليل | المكتبة |
|---|---|---|---|---|---|
| `base_ten_blocks` | مكعبات عشرية: تجميع وتفكيك | A–B | solver | strong | Konva/SVG |
| `fraction_bars` | أشرطة كسور للمقارنة والتكافؤ | B–C | solver | strong | |
| `number_line` | يضع رقمًا أو يقفز على خط الأعداد | A–D | tolerance | strong | |
| `bar_model` | نموذج أشرطة سنغافوري لمسألة لفظية | B–C | solver | strong | |
| `area_model` | نموذج مساحة للضرب | B–C | solver | strong | |
| `graph_plot` | يرسم نقاطًا أو خطوطًا أو دوال | C–D | tolerance | strong | JSXGraph (LGPL/MIT) |
| `geometry_construct` | ينشئ أشكالًا ويقيس زوايا | B–D | solver | strong | JSXGraph |
| `math_input` | يكتب تعبيرًا رياضيًا بلوحة رياضيات | C–D | solver (تكافؤ رمزي) | strong | MathLive + mathjs |

## E. برمجة وتشغيل (Run)

| المعرّف | ماذا يفعل | الفئات | التقييم | الدليل | المكتبة |
|---|---|---|---|---|---|
| `predict_output` | يتوقع ناتج كود قبل تشغيله | B–D | exact | strong | |
| `debug_fix` | يجد الخطأ ويصلحه | A–D | tests | strong | |
| `run_code` | يكتب كودًا ويشغله على اختبارات | C–D | tests | strong | JS-Interpreter، Pyodide (Worker) |
| `parsons` | يرتب أسطر كود مبعثرة (Parsons problem) | B–D | tests/order | strong | |
| `maze_program` | يبرمج شخصية لتعبر متاهة مولّدة | A–C | solver (محاكاة) | strong | مولّد gen.code.maze |

## F. ذكاء اصطناعي (AI Labs)

| المعرّف | ماذا يفعل | الفئات | التقييم | الدليل | المكتبة |
|---|---|---|---|---|---|
| `train_model` | يدرّب مصنّفًا بأمثلة يختارها (صور من مكتبة آمنة، لا كاميرا افتراضيًا) | A–D | completion + quiz | medium | TensorFlow.js / ml5 (KNN على embeddings) |
| `test_model` | يختبر النموذج ويكتشف أخطاءه وتحيزه | B–D | exact + reasoning | strong | |
| `decision_tree_build` | يبني شجرة قرار تصنف بيانات | B–C | solver (دقة على بيانات اختبار) | strong | مخصص |
| `prompt_lab` | يحسّن طلبًا لنموذج **محاكى** (ردود مسبقة الإعداد) ويقيّم الناتج بمعيار | B–D | rubric | medium | بلا LLM حي افتراضيًا |
| `spot_ai_error` | يكتشف خطأ في إجابة "ذكاء" محاكاة | A–D | exact | strong | |

## G. إنتاج وتسليم (Produce & Submit)

راجع سياسة الرفع في `04_submissions_and_uploads.md`.

| المعرّف | ماذا يفعل | الفئات | التقييم | الدليل | ملاحظات |
|---|---|---|---|---|---|
| `write_short` | يكتب جملة أو فقرة | B–D | rubric + فحوص آلية (طول، كلمات مفتاحية، نحو بسيط) | medium | ماسح بيانات شخصية قبل الحفظ |
| `cloze` | يكمل فراغات في نص | A–D | exact (قائمة مقبولة) | strong | |
| `speak_record` | يسجل نطقًا (اختياري، بموافقة الأهل) | A–D | completion، تدريب فقط | none | المعالجة محلية، ولا يُحفظ الصوت |
| `draw_canvas` | يرسم (فكرة منتج، شخصية، خريطة) | A–D | completion | none | لا رفع صور من الكاميرا افتراضيًا |
| `upload_artifact` | يرفع صورة لشيء صنعه بيده (نموذج ورقي، رسم) | A–D | completion + مراجعة الأهل اختيارية | medium | **بلا وجوه**، حذف EXIF، فحص |
| `submit_project` | يسلّم مشروعًا رقميًا مصنوعًا داخل المنصة (لعبة، تطبيق، دليل) | A–D | rubric + checklist آلية | strong | يبقى داخل المنصة |
| `create_artifact` | يصنع عنصرًا في عالمه (أداة، مبنى) كمكافأة على مهارة | A–D | completion | none | يربط التلعيب بالمهارة |
| `plan_builder` | يبني خطة (أهداف وخطوات وتوقيت) | B–D | rubric/checklist | medium | |
| `budget_build` | يوزع ميزانية افتراضية | A–D | solver (قيود) + reasoning | strong | |
| `survey_build` | يصمم استبيانًا (أسئلة جيدة وسيئة) | B–D | rubric | medium | لا يُرسل لأشخاص حقيقيين |
| `pitch_build` | يبني عرضًا من شرائح قوالب | C–D | rubric | medium | |

## H. محاكاة ومواقف (Simulate)

| المعرّف | ماذا يفعل | الفئات | التقييم | الدليل |
|---|---|---|---|---|
| `situation` | موقف قرار متفرع بعواقب (محرك E12) | A–D | reasoning | strong |
| `venture_sim` | يدير مشروعًا افتراضيًا لأيام محاكاة | A–D | reasoning + مؤشرات | medium |
| `explore_sim` | يحرّك منزلقات ويلاحظ الأثر (نظام، بيانات) | B–D | quiz بعدها | medium |
| `claim_check` | يفحص ادعاء أو صورة أو منشورًا بأدوات تحقق محاكاة | B–D | reasoning | strong |
| `trickster_mode` | يصمم خدعة تسويقية بقوالب ثم يكشفها | C–D | rubric | medium |

## I. تفكير وحوار (Think & Talk)

| المعرّف | ماذا يفعل | الفئات | التقييم | الدليل |
|---|---|---|---|---|
| `thinking_routine` | روتين Project Zero (أرى-أفكر-أتساءل…) | A–D | completion + rubric | medium |
| `logic_grid` | شبكة استبعاد (لغز منطقي) | B–D | solver (حل وحيد) | strong |
| `spot_flaw` | يحدد الخلل في حجة أو كود أو خطة | B–D | exact | strong |
| `socratic_dialogue` | حوار مع شخصية: قواعدي، أو ذكاء حي إن كان مفعّلًا | B–D | rubric، لا يحسب للإتقان | none |
| `inquiry_circle` | "دائرة P4C": يقرأ آراء 3 شخصيات ويبني على رأي | B–D | reasoning | medium |
| `reflect` | تأمل (وجه، اختيار، جملة) | A–D | completion | none |
| `family_mission` | مهمة خارج الشاشة مع الأسرة، يؤكدها الولي | A–D | completion (تأكيد الولي) | none |

## K. محاكاة متقدمة (v2.3, E33)

| المعرّف | ماذا يفعل الطفل | الفئات | التقييم | الدليل | المكتبة |
|---|---|---|---|---|---|
| `story_sim` | موقف متحرك بشخصيات Rive وسرد ink متفرع وعدادات حالة | A–D | reasoning + evidence model | strong | inkjs + Rive |
| `physics_sim` | يجرب ويبرمج أجسامًا فيزيائية (زاوية، قوة، جاذبية) | B–D | solver + evidence model | medium | Matter.js / planck.js |
| `data_explore` | يستكشف بيانات حقيقية مرخصة ويرسمها ويستنتج | B–D | exact + reasoning | strong | Observable Plot + OWID/World Bank |

## L. صوت تفاعلي (v3.0, E34). كلها لها بديل بالضغط إجباريًا، والميكروفون مغلق افتراضيًا

| المعرّف | ماذا يفعل الطفل | الفئات | التقييم | الدليل | المكتبة |
|---|---|---|---|---|---|
| `voice_choice` | يقول اختياره بصوته من 2 إلى 4 خيارات معروفة (تعرّف مقيد + عتبة ثقة، وإلا يضغط) | A–D | exact على الخيار المطابق | strong (نفس وزن الضغط) | sherpa-onnx + Silero VAD |
| `read_aloud` | يقرأ كلمة أو جملة إنجليزي بصوت عالٍ، والشخصية تشجعه وتعيد الصعب | A–D | completion، تدريب فقط | none | sherpa-onnx (على الجهاز) |
| `voice_roleplay` | يلعب دورًا في حوار مسموع (بائع، عميل، مكالمة)، ويرد بالصوت أو بالضغط على خيارات | A–D | reasoning على الخيار المطابق | strong | محرك المواقف + E34 |

---

## J. توزيع الأنواع على المحاور (الحد الأدنى في كل مستوى)

| المحور | أنواع إلزامية في كل مستوى |
|---|---|
| ai | `train_model` أو `decision_tree_build`، `spot_ai_error`، `situation` |
| code | `block_puzzle` أو `run_code` حسب الفئة، `debug_fix`، `predict_output` (B–D) |
| eng | `listen_choose`، `sentence_puzzle` أو `write_short`، `cloze` |
| ent | `venture_sim` أو `situation`، `budget_build`، `upload_artifact` أو `pitch_build` |
| ct | `argument_puzzle` أو `logic_grid`، `claim_check` (B–D)، `thinking_routine` |
| math | أداة محسوسة واحدة على الأقل (CPA)، `math_input` (C–D)، مسألة لفظية بـ `bar_model` (B–C) |
| life | `situation` ×2، `choose_with_reason`، `plan_builder` (B–D) |

**قاعدة التنوع للإتقان:** لا تُعتبر المهارة متقنة إلا بأدلة من **نوعين مختلفين على الأقل** من هذا الكتالوج. هذا يمنع "الحفظ الشكلي" لنوع واحد.
