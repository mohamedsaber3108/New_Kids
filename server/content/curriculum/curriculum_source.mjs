// USAM Kids — curriculum source of truth (machine readable).
// Run:  node curriculum_source.mjs   -> regenerates curriculum_matrix.csv, skills.json,
//                                       scope_and_sequence.md, ../05_CONTENT_FACTORY/volume_targets.csv
// Format per level: [title_en, title_ar, [ "skill_en|skill_ar", x3 ]]
// Levels 1-6 = band A (7-8), 7-12 = B (9-10), 13-18 = C (11-12), 19-24 = D (13-15).
// A child ENTERS at the first level of their band (or placement result) and may move up/down freely:
// bands control PRESENTATION, levels control CONTENT.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

export const DOMAINS = {
  ai:   { en: 'Artificial Intelligence', ar: 'الذكاء الاصطناعي', companion: 'nova', world: 'ai (existing)', frameworks: 'AI4K12 Five Big Ideas; UNESCO AI Competency Framework for Students (2024); Long & Magerko 2020' },
  code: { en: 'Coding & Computational Thinking', ar: 'البرمجة والتفكير الحاسوبي', companion: 'codey', world: 'coding (existing)', frameworks: 'Brennan & Resnick 2012 (concepts/practices/perspectives); CSTA K-12 standards' },
  eng:  { en: 'English', ar: 'اللغة الإنجليزية', companion: 'luma', world: 'english (existing)', frameworks: 'CEFR (Pre-A1→B2); Egyptian MoE English grades 2-9' },
  ent:  { en: 'Entrepreneurial Mindset & Money', ar: 'عقلية ريادة الأعمال والمال', companion: 'adam', world: 'entrepreneurship (NEW world)', frameworks: 'EntreComp (3 areas × 5 competences, levels 1-4); OECD PISA financial literacy' },
  ct:   { en: 'Critical Thinking', ar: 'التفكير النقدي', companion: 'faris', world: 'thinking (existing)', frameworks: 'Harvard Project Zero thinking routines; P4C community of inquiry; Paul-Elder; Stanford SHEG civic online reasoning' },
  math: { en: 'Mathematics', ar: 'الرياضيات', companion: 'rex', world: 'math (NEW world)', frameworks: 'Egyptian MoE math grades 2-10; Singapore CPA; NCTM process standards' },
  life: { en: 'Life Skills, Wellbeing & Digital Citizenship', ar: 'مهارات الحياة والرفاه والمواطنة الرقمية', companion: 'zein', world: 'life (NEW world; Byte co-hosts digital-safety levels)', frameworks: 'CASEL 5; UNICEF AI & children guidance v3; Common Sense digital citizenship scope' },
};
// NOTE: companion ids above are DEFAULT hosts and exist in app/src/data.js (azouz is the cross-world journey guide, nour reflection, mira creativity/stories, tala reading, zara design, atlas projects).
// If an id does not exist there, map to the closest existing companion — never invent a new character in code.

const C = {
ai: [
 ['Smart or not?','ذكي ولا لأ؟',['Tell simple tools from smart helpers|يفرّق بين أداة عادية ومساعد ذكي','Explain that robots follow instructions|يشرح أن الروبوت ينفّذ تعليمات','Ask "how does it know?"|يسأل "عرف إزاي؟"']],
 ['Robot senses','حواس الروبوت',['Match sensors to human senses|يطابق الحسّاسات مع حواس الإنسان','Explain a camera sees pixels|يعرف أن الكاميرا ترى نقاطًا ملونة','Explain a microphone hears sound|يعرف أن الميكروفون يلتقط الصوت']],
 ['Sorting like a machine','نفرز زي الآلة',['Sort objects by one feature|يفرز بخاصية واحدة','Sort by two features|يفرز بخاصيتين','Explain a sorting rule|يشرح قاعدة الفرز']],
 ['Teach by examples','نعلّم بالأمثلة',['Know that examples teach patterns|يعرف أن الأمثلة تعلّم الأنماط','Choose varied examples|يختار أمثلة متنوعة','Spot a wrong example that confuses|يكتشف المثال الخاطئ']],
 ['Talking machines','آلات بتتكلم',['Know voice helpers listen for words|يعرف أن المساعد الصوتي يلتقط الكلمات','Notice machines can mishear|يلاحظ أن الآلة قد تسيء الفهم','Give clear spoken commands|يعطي أوامر واضحة']],
 ['Kind & safe with AI','لطيف وآمن مع الذكاء',['Know AI can be wrong|يعرف أن الذكاء قد يخطئ','Never share private info with apps|لا يشارك معلوماته الخاصة','Ask a trusted adult when unsure|يسأل كبيرًا يثق به']],
 ['Data is everywhere','البيانات حوالينا',['Collect simple data|يجمع بيانات بسيطة','Organize data in labeled tables|ينظم البيانات في جدول','Know data describes only part of reality|يعرف أن البيانات جزء من الواقع']],
 ['Decision trees','شجرة القرار',['Classify with yes/no questions|يصنّف بأسئلة نعم/لا','Build a 3-question tree|يبني شجرة من 3 أسئلة','Test a tree on new items|يختبر الشجرة على عناصر جديدة']],
 ['Train a classifier','ندرّب مصنِّف',['Train a 2-class image model|يدرّب نموذج صور بفئتين','Test with unseen images|يختبر بصور جديدة','Count accuracy|يحسب الدقة']],
 ['Bias in data','تحيّز البيانات',['Show missing groups cause errors|يبيّن أن غياب فئات يسبب أخطاء','Fix by balancing data|يصلح بموازنة البيانات','Ask fairness questions|يطرح أسئلة العدالة']],
 ['Generative AI basics','الذكاء التوليدي',['Explain AI predicts the next word|يشرح أن النموذج يتوقع الكلمة التالية','Spot confident but wrong answers|يكتشف الإجابة الواثقة الخاطئة','Check facts with sources|يتحقق من المصادر']],
 ['AI helper project','مشروع مساعد ذكي',['Define a problem AI can help with|يحدد مشكلة يساعد فيها الذكاء','Design inputs and outputs|يصمم المدخلات والمخرجات','Present limits honestly|يعرض الحدود بصدق']],
 ['Features & patterns','الخصائص والأنماط',['Choose useful features|يختار خصائص مفيدة','Tell feature from label|يفرّق بين الخاصية والتسمية','Remove noisy features|يستبعد الخصائص المشوشة']],
 ['How models learn','كيف يتعلم النموذج',['Split train and test data|يقسم بيانات التدريب والاختبار','Recognize overfitting|يتعرف على الحفظ الزائد','Use an error-improve loop|يستخدم حلقة الخطأ والتحسين']],
 ['Language models up close','النماذج اللغوية عن قرب',['Explain tokens|يشرح الرموز (tokens)','Explain next-token probability|يشرح احتمال الرمز التالي','Explain hallucination and grounding|يشرح الهلوسة والتأريض']],
 ['Prompting as thinking','كتابة الأوامر كتفكير',['Write prompts with clear goals|يكتب أوامر بهدف واضح','Iterate with feedback|يحسّن بالتغذية الراجعة','Evaluate output with a rubric|يقيّم المخرج بمعيار']],
 ['AI and society','الذكاء والمجتمع',['Discuss automation and work|يناقش الأتمتة والعمل','Explain privacy and data rights|يشرح الخصوصية وحقوق البيانات','Detect deepfakes and check media|يكشف التزييف ويتحقق من الوسائط']],
 ['Build an AI mini-app','نبني تطبيق ذكاء صغير',['Build a no-code classifier app|يبني تطبيق تصنيف بلا كود','Run user testing|يجري اختبار مستخدمين','Write a model card|يكتب بطاقة النموذج']],
 ['Data science basics','أساسيات علم البيانات',['Clean a dataset|ينظف مجموعة بيانات','Summarize with statistics|يلخص بالإحصاء','Visualize and interpret|يرسم ويفسر']],
 ['Machine learning in Python','تعلم الآلة ببايثون',['Train a simple model in Python|يدرّب نموذجًا ببايثون','Read a confusion matrix|يقرأ مصفوفة الالتباس','Trade off precision and recall|يوازن بين الدقة والاستدعاء']],
 ['Neural networks intuition','حدس الشبكات العصبية',['Model a neuron as weighted sum|يمثل الخلية كمجموع موزون','Explain layers learn features|يشرح تعلم الطبقات للخصائص','Explain gradient descent as hill-walking|يشرح الانحدار كنزول التل']],
 ['LLM apps responsibly','تطبيقات النماذج بمسؤولية',['Ground answers with retrieval|يؤرض الإجابات بالاسترجاع','Add guardrails and red-team|يضيف حواجز ويختبرها هجوميًا','Weigh cost and latency|يوازن التكلفة والسرعة']],
 ['Ethics & governance','الأخلاقيات والحوكمة',['Apply child-rights AI principles|يطبق مبادئ حقوق الطفل في الذكاء','Audit a system for fairness|يدقق نظامًا للعدالة','Write a policy proposal|يكتب مقترح سياسة']],
 ['Capstone AI product','مشروع تخرج ذكاء',['Discover a real problem|يكتشف مشكلة حقيقية','Build and test a prototype|يبني ويختبر نموذجًا أوليًا','Pitch impact and risks|يعرض الأثر والمخاطر']],
],
code: [
 ['Step by step','خطوة بخطوة',['Sequence instructions|يرتب التعليمات','Know order matters|يعرف أن الترتيب مهم','Give directions on a grid|يوجّه على شبكة']],
 ['Repeat it','كرّر',['Spot repeating patterns|يلاحظ التكرار','Use a repeat block|يستخدم قطعة التكرار','Count loop iterations|يعد مرات التكرار']],
 ['Bug hunt','صيد الأخطاء',['Find the wrong step|يجد الخطوة الخاطئة','Test one step at a time|يختبر خطوة خطوة','Fix and retry calmly|يصلح ويعيد بهدوء']],
 ['If this, then that','لو كده يبقى كده',['Use events to trigger actions|يستخدم الأحداث','Use an if-block with a sensor|يستخدم شرطًا مع حساس','Choose between two paths|يختار بين مسارين']],
 ['Make it move','خليه يتحرك',['Animate a character|يحرك شخصية','Combine loops and events|يجمع التكرار والأحداث','Use timing and waits|يضبط التوقيت']],
 ['My first story app','أول قصة تفاعلية',['Plan a story in scenes|يخطط القصة مشاهد','Code characters to talk|يبرمج الحوار','Remix own project|يعيد مزج مشروعه']],
 ['Loops inside loops','تكرار جوه تكرار',['Use nested loops|يستخدم التكرار المتداخل','Draw patterns with nested loops|يرسم أنماطًا متداخلة','Predict program output|يتوقع المخرج']],
 ['If-else decisions','قرارات لو-وإلا',['Use if-else|يستخدم لو-وإلا','Use comparison operators|يستخدم المقارنات','Combine conditions with and/or|يجمع الشروط و/أو']],
 ['Variables','المتغيرات',['Store a score|يخزن النقاط','Change a variable|يغيّر المتغير','Display a variable|يعرض المتغير']],
 ['Functions','الدوال',['Make your own block|يصنع قطعته','Use parameters|يستخدم المعاملات','Reuse code|يعيد استخدام الكود']],
 ['Game mechanics','آليات الألعاب',['Detect collisions|يكتشف التصادم','Track score and lives|يتتبع النقاط والأرواح','Program win/lose states|يبرمج الفوز والخسارة']],
 ['Game jam project','مشروع لعبة',['Write a design doc|يكتب وثيقة تصميم','Build a playable game|يبني لعبة قابلة للعب','Playtest and iterate|يختبر ويحسّن']],
 ['Blocks to text','من القطع للنص',['Read blocks beside JS/Python|يقرأ القطع بجانب الكود','Follow syntax rules|يلتزم بقواعد الكتابة','Translate small programs|يترجم برامج صغيرة']],
 ['Lists','القوائم',['Create lists|ينشئ قوائم','Loop over a list|يمر على القائمة','Search in a list|يبحث في القائمة']],
 ['Algorithms','الخوارزميات',['Sort by hand|يرتب يدويًا','Compare search strategies|يقارن استراتيجيات البحث','Count steps for efficiency|يعد الخطوات للكفاءة']],
 ['Debugging like a pro','تصحيح كالمحترفين',['Read error messages|يقرأ رسائل الخطأ','Debug with prints|يصحح بالطباعة','Explain code aloud (rubber duck)|يشرح الكود بصوت عالٍ']],
 ['Web making','صناعة الويب',['Structure with HTML|يبني بـ HTML','Style with CSS|ينسق بـ CSS','Add JS interactivity|يضيف تفاعلًا بـ JS']],
 ['Interactive project','مشروع تفاعلي',['Write requirements|يكتب المتطلبات','Write modular code|يكتب كودًا منظمًا','Use user feedback|يستخدم آراء المستخدم']],
 ['Python fundamentals','أساسيات بايثون',['Use types and variables|يستخدم الأنواع والمتغيرات','Use control flow|يستخدم التحكم','Write functions with return|يكتب دوالًا ترجع قيمًا']],
 ['Problem solving','حل المشكلات',['Decompose problems|يجزئ المشكلة','Write pseudo-code|يكتب شبه كود','Write test cases first|يكتب الاختبارات أولًا']],
 ['Data & files','البيانات والملفات',['Use dictionaries|يستخدم القواميس','Read and write JSON|يتعامل مع JSON','Process a dataset|يعالج بيانات']],
 ['Objects & APIs','الكائنات والواجهات',['Write classes|يكتب الأصناف','Call a (sandboxed) API|يستدعي واجهة آمنة','Handle errors|يعالج الأخطاء']],
 ['Software craft','حرفة البرمجيات',['Explain version control|يشرح التحكم بالإصدارات','Review code with a checklist|يراجع الكود بقائمة','Write readable code|يكتب كودًا مقروءًا']],
 ['Capstone app','مشروع تخرج برمجة',['Write a spec|يكتب المواصفات','Build and test|يبني ويختبر','Demo and document|يعرض ويوثق']],
],
eng: [
 ['Hello world','أهلًا يا عالم',['Greet and introduce self|يحيّي ويعرّف بنفسه','Numbers 1-20|الأرقام 1-20','Colors|الألوان']],
 ['My things','حاجاتي',['Classroom objects|أدوات الفصل','Use this/that|يستخدم this/that','Make plurals|يجمع الأسماء']],
 ['My family & me','عيلتي وأنا',['Family words|كلمات العائلة','Use I am / he is|يستخدم I am/he is','Name feelings|يسمي المشاعر']],
 ['Action words','كلمات الحركة',['Common verbs|أفعال شائعة','Use can / can\'t|يستخدم can/can\'t','Follow simple commands|ينفذ أوامر بسيطة']],
 ['Phonics power','قوة الأصوات',['Letter sounds|أصوات الحروف','Blend CVC words|يدمج كلمات CVC','Read sight words|يقرأ كلمات البصر']],
 ['Tiny stories','قصص صغيرة',['Listen to a picture story|يستمع لقصة مصورة','Sequence pictures|يرتب الصور','Retell with three words|يعيد الحكي بثلاث كلمات']],
 ['Daily routines','روتيني اليومي',['Present simple|المضارع البسيط','Tell the time|يقول الوقت','Days and months|الأيام والشهور']],
 ['Describe it','صِفها',['Adjectives|الصفات','Comparatives|المقارنة','There is / there are|There is/are']],
 ['Past adventures','مغامرات فاتت',['Past simple regular|الماضي المنتظم','Common irregular verbs|الأفعال الشاذة الشائعة','First/then/finally stories|قصة بأول/ثم/أخيرًا']],
 ['Questions','الأسئلة',['Wh-questions|أسئلة Wh','Yes/no questions|أسئلة نعم/لا','Interview a character|يحاور شخصية']],
 ['Reading for meaning','القراءة للفهم',['Find the main idea|يحدد الفكرة الرئيسية','Find details|يجد التفاصيل','Guess words from context|يخمن من السياق']],
 ['Write a short text','اكتب نصًا قصيرًا',['Build paragraphs from sentence puzzles|يبني فقرة من بازل الجمل','Capitals and punctuation|الحروف الكبيرة والترقيم','Write a postcard/email|يكتب بطاقة/رسالة']],
 ['Tenses toolkit','صندوق الأزمنة',['Present continuous vs simple|المستمر مقابل البسيط','Future will / going to|المستقبل','Present perfect intro|المضارع التام']],
 ['Opinion language','لغة الرأي',['I think ... because|أعتقد ... لأن','Agree/disagree politely|يوافق ويختلف بأدب','Linking words|أدوات الربط']],
 ['Reading nonfiction','قراءة المعلومات',['Use text features|يستخدم عناصر النص','Summarize|يلخص','Fact vs opinion in texts|الحقيقة والرأي']],
 ['Narrative writing','الكتابة القصصية',['Story structure|بنية القصة','Write dialogue|يكتب حوارًا','Descriptive vocabulary|مفردات وصفية']],
 ['Listening & speaking','الاستماع والتحدث',['Listen for gist|يستمع للفكرة العامة','Word stress|نبر الكلمات','Give a short talk|يقدم عرضًا قصيرًا']],
 ['Project: guide book','مشروع: دليل سياحي',['Research a topic|يبحث موضوعًا','Draft and revise|يكتب ويراجع','Publish a bilingual guide|ينشر دليلًا ثنائي اللغة']],
 ['Argumentative English','الإنجليزية الجدلية',['Claims and evidence|الادعاء والدليل','Counterarguments|الحجة المضادة','Formal register|الأسلوب الرسمي']],
 ['Advanced grammar','قواعد متقدمة',['Conditionals|الجمل الشرطية','Passive voice|المبني للمجهول','Relative clauses|جمل الوصل']],
 ['Critical reading','القراءة الناقدة',['Author purpose|غرض الكاتب','Bias in texts|التحيز في النصوص','Compare two sources|يقارن مصدرين']],
 ['Academic vocabulary','المفردات الأكاديمية',['Word families|عائلات الكلمات','Collocations|المتلازمات','Paraphrase|يعيد الصياغة']],
 ['Debate & pitch','المناظرة والعرض',['Structure a speech|يبني خطابًا','Rebut politely|يرد بأدب','Use persuasive techniques ethically|يقنع بأخلاق']],
 ['Capstone: publish','مشروع تخرج: انشر',['Write a long-form article|يكتب مقالًا طويلًا','Revise from rubric feedback|يراجع بمعيار','Curate a portfolio|ينظم ملف أعماله']],
],
ent: [
 ['Spot a problem','لاحظ مشكلة',['Notice small problems|يلاحظ المشكلات الصغيرة','Ask who has the problem|يسأل مين متضايق','Describe it in a sentence|يصفها في جملة']],
 ['Idea factory','مصنع الأفكار',['Generate many ideas fast|يولد أفكارًا كثيرة','Combine ideas|يدمج الأفكار','Pick one with a reason|يختار بسبب']],
 ['Helping people','نساعد الناس',['Imagine how others feel|يتخيل شعور الآخرين','Ask good questions|يسأل أسئلة جيدة','Listen fully|ينصت جيدًا']],
 ['Money basics','أساسيات الفلوس',['Recognize coins and notes|يعرف العملات','Needs vs wants|الاحتياج والرغبة','Save in a jar|يدخر في حصالة']],
 ['Make & share','اصنع وشارك',['Make a paper prototype|يصنع نموذجًا ورقيًا','Show it to family|يعرضه على العائلة','Improve after feedback|يحسّن بعد الرأي']],
 ['Juice stand sim','محاكاة كشك العصير',['Know cost|يعرف التكلفة','Set a price|يحدد السعر','Compute profit in sim coins|يحسب الربح بعملات المحاكاة']],
 ['Opportunity spotting','اصطياد الفرص',['Observe the neighborhood|يراقب حيه','Notice trends|يلاحظ الاتجاهات','Turn problems into opportunities|يحوّل المشكلة لفرصة']],
 ['Design thinking','التفكير التصميمي',['Empathy interviews|مقابلات التعاطف','Define the problem|يعرّف المشكلة','Ideate solutions|يولد حلولًا']],
 ['Prototype & test','نموذج واختبار',['Low-fi prototypes|نماذج بسيطة','Test with users|يختبر مع مستخدمين','Iterate|يكرر التحسين']],
 ['Value & customers','القيمة والعملاء',['Identify the customer|يحدد العميل','Write a value proposition|يكتب عرض القيمة','Run a simple survey|يجري استبيانًا بسيطًا']],
 ['Money in a project','الفلوس في المشروع',['Make a budget|يعمل ميزانية','Revenue vs cost|الإيراد والتكلفة','Simple break-even|نقطة التعادل']],
 ['Mini venture sim','محاكاة مشروع صغير',['Run a sim market week|يدير أسبوع سوق','Decide under trade-offs|يقرر مع المقايضات','Reflect on failure|يتأمل الفشل']],
 ['Business model canvas','نموذج العمل',['Customers and value|العملاء والقيمة','Channels and relationships|القنوات والعلاقات','Costs and revenue|التكاليف والإيرادات']],
 ['Market research','بحث السوق',['Design a survey|يصمم استبيانًا','Analyze responses|يحلل الردود','Study competitors|يدرس المنافسين']],
 ['Team roles (sim)','أدوار الفريق (محاكاة)',['Assign roles|يوزع الأدوار','Negotiate in a sim|يتفاوض في محاكاة','Resolve conflict|يحل الخلاف']],
 ['Financial literacy','الثقافة المالية',['Interest and saving|الفائدة والادخار','Budget for a goal|يخطط ميزانية لهدف','Recognize risk and scams|يكتشف المخاطر والاحتيال']],
 ['Social entrepreneurship','الريادة الاجتماعية',['Link to SDGs|يربط بأهداف التنمية','Measure impact|يقيس الأثر','Social vs business value|القيمة الاجتماعية والتجارية']],
 ['Venture sprint','سباق المشروع',['Idea to prototype|من الفكرة للنموذج','Build a pitch deck|يبني عرضًا','Answer questions|يجيب الأسئلة']],
 ['Lean startup','الشركة الناشئة المرنة',['Form hypotheses|يصوغ فرضيات','Define an MVP|يحدد أقل منتج','Pivot or persevere|يغيّر أو يستمر']],
 ['Unit economics','اقتصاديات الوحدة',['Simple CAC/LTV|تكلفة العميل وقيمته','Margins|الهوامش','Pricing strategies|استراتيجيات التسعير']],
 ['Marketing & storytelling','التسويق والحكي',['Tell a brand story|يحكي قصة العلامة','Market ethically online|يسوق رقميًا بأخلاق','Plan content|يخطط المحتوى']],
 ['Leadership & ethics','القيادة والأخلاق',['Make ethical business decisions|يتخذ قرارات أخلاقية','Lead a (sim) team|يقود فريقًا في محاكاة','Bounce back from failure|ينهض بعد الفشل']],
 ['Investing literacy (no trading)','ثقافة الاستثمار (بدون تداول)',['Compound growth|النمو المركب','Diversification concept|مفهوم التنويع','Spot investment scams|يكتشف احتيال الاستثمار']],
 ['Capstone venture','مشروع تخرج ريادي',['Write a full plan|يكتب خطة كاملة','Launch in simulation|يطلق في المحاكاة','Pitch to (sim) investors|يعرض على مستثمرين افتراضيين']],
],
ct: [
 ['Look closely','بص كويس',['Notice details|يلاحظ التفاصيل','Describe what you see|يصف ما يراه','See-Think-Wonder|أرى-أفكر-أتساءل']],
 ['Same & different','شبه ومختلف',['Compare two things|يقارن شيئين','Group by attributes|يجمّع بالخصائص','Find the odd one out|يجد المختلف']],
 ['Why & because','ليه ولأن',['Give a reason|يعطي سببًا','Build "because" sentences|يبني جمل "لأن"','Tell good from weak reasons|يفرّق بين السبب القوي والضعيف']],
 ['Patterns & predictions','أنماط وتوقعات',['Continue patterns|يكمل الأنماط','Predict outcomes|يتوقع النتائج','Check predictions|يتحقق من التوقع']],
 ['Is it true?','هل ده حقيقي؟',['Real vs pretend|حقيقي أم خيالي','Ask "how do we know?"|يسأل "عرفنا إزاي؟"','Use trusted sources|يرجع لمصادر موثوقة']],
 ['Think together','نفكر سوا',['Listen to others\' ideas|يستمع لأفكار الآخرين','Build on an idea|يبني على فكرة','Disagree respectfully|يختلف باحترام']],
 ['Fact or opinion','حقيقة أم رأي',['Distinguish fact and opinion|يميز الحقيقة والرأي','Spot signal words|يلاحظ الكلمات الدالة','Support opinions with facts|يدعم الرأي بالحقائق']],
 ['Cause and effect','السبب والنتيجة',['Identify causes|يحدد الأسباب','Identify effects|يحدد النتائج','Trace chains|يتتبع السلاسل']],
 ['Logic puzzles','ألغاز المنطق',['If-then logic|منطق لو-إذن','Elimination grids|شبكات الاستبعاد','Truth-teller puzzles|ألغاز الصادق والكاذب']],
 ['Ads & tricks','الإعلانات والحيل',['Spot persuasion techniques|يكتشف أساليب الإقناع','Recognize clickbait|يتعرف على الطُعم','Spot exaggeration|يكتشف المبالغة']],
 ['Problem-solving strategies','استراتيجيات الحل',['Work backwards|يعمل بالعكس','Draw it|يرسم المسألة','Try a simpler case|يجرب حالة أبسط']],
 ['Mystery case','قضية غامضة',['Collect clues|يجمع الأدلة','Form hypotheses|يكوّن فرضيات','Conclude with evidence|يستنتج بالأدلة']],
 ['Arguments','الحجج',['Premise and conclusion|المقدمة والنتيجة','Assemble an argument puzzle|يركب بازل الحجة','Valid vs strong|الصحيح والقوي']],
 ['Fallacies','المغالطات',['Name common fallacies|يسمي المغالطات الشائعة','Spot fallacies in media|يكتشفها في الإعلام','Rewrite an argument fairly|يعيد صياغة الحجة بإنصاف']],
 ['Evidence & sources','الأدلة والمصادر',['Read laterally|القراءة الجانبية','Check images|يتحقق من الصور','Recognize misinformation|يتعرف على المعلومات المضللة']],
 ['Perspectives','وجهات النظر',['Circle of viewpoints|دائرة وجهات النظر','Steelman the other side|يقوّي رأي الآخر','Notice own bias|يلاحظ تحيزه']],
 ['Systems thinking','التفكير المنظومي',['Parts and interactions|الأجزاء والتفاعلات','Feedback loops|حلقات التغذية الراجعة','Unintended consequences|العواقب غير المقصودة']],
 ['Investigation project','مشروع تحقيق',['Ask a research question|يطرح سؤال بحث','Gather and assess sources|يجمع ويقيّم المصادر','Present findings|يعرض النتائج']],
 ['Formal logic','المنطق الصوري',['Propositions and connectives|القضايا والروابط','Truth tables|جداول الصدق','Syllogisms|القياس']],
 ['Statistical thinking','التفكير الإحصائي',['Correlation vs causation|الارتباط والسببية','Sampling bias|تحيز العينة','Misleading graphs|الرسوم المضللة']],
 ['Cognitive biases','التحيزات المعرفية',['Confirmation bias|تحيز التأكيد','Anchoring|الإرساء','Availability|الإتاحة']],
 ['Ethical reasoning','الاستدلال الأخلاقي',['Analyze dilemmas|يحلل المعضلات','Use ethical lenses|يستخدم عدسات أخلاقية','Justify a position|يبرر موقفه']],
 ['Socratic dialogue','الحوار السقراطي',['Question assumptions|يسائل الافتراضات','Clarify concepts|يوضح المفاهيم','Hold a dialogue with the AI coach|يحاور المدرب الذكي']],
 ['Capstone: op-ed','مشروع تخرج: مقال رأي',['Thesis with evidence|أطروحة بالأدلة','Anticipate objections|يتوقع الاعتراضات','Publish to portfolio|ينشر في ملفه']],
],
math: [
 ['Number sense to 100','حس الأعداد حتى 100',['Count and skip-count|يعد ويقفز','Place value tens/ones|القيمة المكانية','Compare numbers|يقارن الأعداد']],
 ['Add & subtract','جمع وطرح',['Add/subtract within 100 with models|يجمع ويطرح بالنماذج','Number bonds|روابط الأعداد','Word problems|مسائل لفظية']],
 ['Shapes & space','الأشكال والفراغ',['2D shapes|الأشكال المستوية','3D shapes|المجسمات','Symmetry|التماثل']],
 ['Measure it','نقيس',['Length in cm|الطول بالسنتيمتر','Time to the half hour|الوقت لنصف الساعة','Money|النقود']],
 ['Multiplication meaning','معنى الضرب',['Equal groups|المجموعات المتساوية','Arrays|المصفوفات','Skip counting to multiply|العد القفزي للضرب']],
 ['Data & patterns','بيانات وأنماط',['Pictographs|التمثيل بالصور','Bar charts|الأعمدة البيانية','Number patterns|أنماط الأعداد']],
 ['Big numbers','أعداد كبيرة',['Place value to millions|القيمة المكانية للملايين','Rounding|التقريب','Estimation|التقدير']],
 ['Multiply & divide','ضرب وقسمة',['Multi-digit multiplication|ضرب متعدد الأرقام','Long division|القسمة المطولة','Remainders in context|الباقي في سياق']],
 ['Fractions','الكسور',['Equivalent fractions|الكسور المتكافئة','Compare fractions|مقارنة الكسور','Add/subtract like denominators|جمع وطرح بنفس المقام']],
 ['Decimals','الكسور العشرية',['Tenths and hundredths|الأعشار والأجزاء من مئة','Fraction-decimal link|الربط بالكسور','Money calculations|حسابات النقود']],
 ['Geometry & measurement','الهندسة والقياس',['Angles|الزوايا','Perimeter and area|المحيط والمساحة','Volume|الحجم']],
 ['Problem solving','حل المسائل',['Multi-step problems|مسائل متعددة الخطوات','Bar models|نماذج الأشرطة','Check reasonableness|يتحقق من المعقولية']],
 ['Ratios & rates','النسب والمعدلات',['Ratios|النسب','Unit rate|معدل الوحدة','Percent|النسبة المئوية']],
 ['Integers & rationals','الأعداد الصحيحة والنسبية',['Negative numbers|الأعداد السالبة','Operations on the number line|العمليات على خط الأعداد','Order of operations|ترتيب العمليات']],
 ['Algebra start','بداية الجبر',['Expressions|المقادير','One/two-step equations|معادلات بخطوة أو خطوتين','Patterns to rules|من النمط للقاعدة']],
 ['Geometry','الهندسة',['Area of triangles and circles|مساحة المثلث والدائرة','Angle relationships|علاقات الزوايا','Coordinate plane|المستوى الإحداثي']],
 ['Statistics & probability','الإحصاء والاحتمال',['Mean/median/mode|المتوسط والوسيط والمنوال','Simple probability|الاحتمال البسيط','Run experiments|يجري تجارب']],
 ['Math modeling project','مشروع نمذجة',['Pose a real problem|يطرح مشكلة حقيقية','Build a model|يبني نموذجًا','Communicate results|يعرض النتائج']],
 ['Linear relationships','العلاقات الخطية',['Slope|الميل','Linear equations|المعادلات الخطية','Systems of equations|أنظمة المعادلات']],
 ['Functions','الدوال',['Function concept|مفهوم الدالة','Read graphs|يقرأ الرسوم','Transformations|التحويلات']],
 ['Exponents & growth','الأسس والنمو',['Laws of exponents|قوانين الأسس','Scientific notation|الصيغة العلمية','Exponential growth|النمو الأسي']],
 ['Geometry & proof','الهندسة والبرهان',['Pythagoras|فيثاغورس','Similarity|التشابه','Proof reasoning|الاستدلال بالبرهان']],
 ['Data & probability','البيانات والاحتمال',['Compound probability|الاحتمال المركب','Data analysis|تحليل البيانات','Sampling|المعاينة']],
 ['Capstone: math for decisions','مشروع تخرج: رياضيات القرار',['Financial math|الرياضيات المالية','Optimization|التحسين','Write a modeling report|يكتب تقرير نمذجة']],
],
life: [
 ['My feelings','مشاعري',['Name emotions|يسمي المشاعر','Use calm-down strategies|يستخدم طرق التهدئة','Ask for help|يطلب المساعدة']],
 ['Safe online','آمن على النت',['Keep private info private|يحفظ معلوماته','Know trusted adults|يعرف الكبار الموثوقين','Balance screen time|يوازن وقت الشاشة']],
 ['Friends & kindness','الصحاب واللطف',['Share and take turns|يشارك ويتبادل الأدوار','Use kind words|يستخدم كلمات لطيفة','Include others|يشرك الآخرين']],
 ['Healthy habits','عادات صحية',['Sleep routines|روتين النوم','Food choices|اختيارات الطعام','Daily movement|الحركة اليومية']],
 ['Making choices','نختار',['Choose between two options|يختار بين اثنين','Think of consequences|يفكر في العواقب','Own your choice|يتحمل اختياره']],
 ['My community','مجتمعي',['Community helpers|مساعدو المجتمع','Rules and why|القواعد وأسبابها','Care for the environment|يهتم بالبيئة']],
 ['Digital footprint','البصمة الرقمية',['Posts can stay forever|المنشور يبقى','Strong passwords|كلمات سر قوية','App permissions|أذونات التطبيقات']],
 ['Handling conflict','حل الخلافات',['Use I-messages|يستخدم رسائل "أنا"','Find win-win|يبحث عن حل يرضي الطرفين','Know when to walk away|يعرف متى ينسحب']],
 ['Goal setting','تحديد الأهداف',['Set small goals|يحدد أهدافًا صغيرة','Plan steps|يخطط الخطوات','Track progress|يتابع تقدمه']],
 ['Cyberbullying','التنمر الإلكتروني',['Recognize it|يتعرف عليه','Respond safely|يتصرف بأمان','Report it|يبلّغ عنه']],
 ['Time & attention','الوقت والانتباه',['Focus techniques|طرق التركيز','Beat procrastination|يتغلب على التسويف','Balance games and tasks|يوازن اللعب والمهام']],
 ['Decision lab','معمل القرارات',['Weigh trade-offs|يوازن المقايضات','Consider others|يراعي الآخرين','Reflect on outcomes|يتأمل النتائج']],
 ['Identity & strengths','الهوية ونقاط القوة',['Know own strengths|يعرف نقاط قوته','Learn from mistakes|يتعلم من الأخطاء','Handle social-media comparison|يتعامل مع المقارنة']],
 ['Privacy & data','الخصوصية والبيانات',['How apps collect data|كيف تجمع التطبيقات البيانات','Review permissions|يراجع الأذونات','Use privacy settings|يستخدم إعدادات الخصوصية']],
 ['Media & algorithms','الإعلام والخوارزميات',['How feeds recommend|كيف تقترح الخلاصات','Filter bubbles|فقاعات الترشيح','Healthy use plan|خطة استخدام صحي']],
 ['Responsibility','المسؤولية',['Keep commitments|يفي بالتزاماته','Make ethical choices|يختار بأخلاق','Consider impact on others|يراعي أثره على الآخرين']],
 ['Stress & resilience','الضغط والمرونة',['Recognize stress signals|يتعرف على علامات الضغط','Cope healthily|يتأقلم بصحة','Seek support|يطلب الدعم']],
 ['Community project','مشروع مجتمعي',['Identify a need|يحدد احتياجًا','Plan action|يخطط للتنفيذ','Reflect on impact|يتأمل الأثر']],
 ['Career exploration','استكشاف المهن',['Map interests|يرسم اهتماماته','Map skills|يرسم مهاراته','Imagine futures with AI|يتخيل مستقبل المهن مع الذكاء']],
 ['Digital security','الأمان الرقمي',['Spot phishing|يكتشف التصيد','Explain two-factor authentication|يشرح التحقق الثنائي','Avoid scams|يتجنب الاحتيال']],
 ['Civic & global','المواطنة والعالم',['Rights and responsibilities|الحقوق والواجبات','Sustainable development goals|أهداف التنمية المستدامة','Constructive dialogue|الحوار البنّاء']],
 ['Wellbeing & tech','الرفاه والتقنية',['Sleep and screens|النوم والشاشات','The attention economy|اقتصاد الانتباه','Personal tech plan|خطة تقنية شخصية']],
 ['Complex decisions','قرارات مركبة',['Multi-stakeholder dilemmas|معضلات متعددة الأطراف','Assess risk|يقيّم المخاطر','Think long-term|يفكر على المدى البعيد']],
 ['Capstone: life design','مشروع تخرج: تصميم حياتي',['Personal roadmap|خريطة شخصية','Portfolio reflection|تأمل في ملف الإنجاز','Mentor-style review|مراجعة بأسلوب الموجّه']],
],
};

// ---------- per-band production defaults ----------
export const BANDS = {
  A: { key: 'explorer', ages: '7-8',   levels: [1, 6],   minutes: '5-8',   steps: '4-6',  choicesMax: 3, egyptGrades: '2-3' },
  B: { key: 'maker',    ages: '9-10',  levels: [7, 12],  minutes: '8-12',  steps: '6-8',  choicesMax: 4, egyptGrades: '4-5' },
  C: { key: 'inventor', ages: '11-12', levels: [13, 18], minutes: '12-18', steps: '7-10', choicesMax: 5, egyptGrades: '6-7' },
  D: { key: 'pioneer',  ages: '13-15', levels: [19, 24], minutes: '15-25', steps: '8-12', choicesMax: 6, egyptGrades: '8-10' },
};
const bandOf = (lvl) => (lvl <= 6 ? 'A' : lvl <= 12 ? 'B' : lvl <= 18 ? 'C' : 'D');

// Per level: 12 core authored missions (4 per skill: learn, practice, apply, challenge),
// 1 level project ("boss"), 2 decision situations, unlimited generated practice, spaced reviews.
// SCALE: 1 = agreed targets; 2 = doubled library (same pipeline, just more batches). Set via env CURRICULUM_SCALE.
export const SCALE = Number(process.env.CURRICULUM_SCALE || 1);
export const PER_LEVEL = { coreMissions: 12 * SCALE, projects: 1, situations: 2 * SCALE, simulations: 1 * SCALE };
// Each core mission and situation is authored as a FAMILY with isomorphic variants (same deep structure, new surface):
// used for retries, spaced reviews and the 'unseen variant' mastery check (see 05_CONTENT_FACTORY/08_capacity_and_variants.md).
export const VARIANTS_PER_FAMILY = 3;

export const ACTIVITY_MIX = { // which activity primitive families dominate each domain (ids from 04_MISSION_ENGINE/02_activity_catalog.md)
  ai:   'choose,sort,train_model,explore_sim,situation,reflect,create_artifact',
  code: 'block_puzzle,predict_output,debug_fix,run_code,create_project,order',
  eng:  'listen_choose,sentence_puzzle,match,cloze,speak_record(opt-in),write_short,read_story',
  ent:  'venture_sim,situation,budget_build,survey_build,pitch_build,upload_prototype',
  ct:   'argument_puzzle,logic_grid,spot_flaw,claim_check,thinking_routine,socratic_dialogue',
  math: 'manipulative_cra,number_line,equation_build,graph_plot,word_problem,estimate',
  life: 'situation,choose_with_reason,sort,plan_builder,reflect,family_mission',
};
export const GENERATORS = {
  ai: 'gen.ai.dataset_sort (synthetic labelled sets with controllable bias)',
  code: 'gen.code.maze (constructive + BFS-verified, concept-constrained), gen.code.predict_output',
  eng: 'gen.eng.vocab_review (FSRS), gen.eng.sentence_puzzle (from licensed corpus), gen.eng.cloze',
  ent: 'gen.ent.market_scenario (parameterised demand/cost), gen.ent.budget',
  ct: 'gen.ct.logic_grid (unique-solution check), gen.ct.pattern, gen.ct.syllogism',
  math: 'gen.math.* (one generator per skill family, misconception-based distractors, symbolic check)',
  life: 'gen.life.scenario_variant (template + parameters, human-approved templates only)',
};

const rows = [];
const skills = [];
let prevSkillIds = {};
for (const [d, levels] of Object.entries(C)) {
  if (levels.length !== 24) throw new Error(`${d} must have 24 levels, has ${levels.length}`);
  levels.forEach(([ten, tar, sk], i) => {
    const lvl = i + 1, band = bandOf(lvl);
    if (sk.length !== 3) throw new Error(`${d} L${lvl} needs 3 skills`);
    const ids = sk.map((s, j) => `${d}.L${String(lvl).padStart(2, '0')}.s${j + 1}`);
    sk.forEach((s, j) => {
      const [en, ar] = s.split('|');
      if (!en || !ar) throw new Error(`bad skill ${d} L${lvl}: ${s}`);
      skills.push({ id: ids[j], domain: d, band, level: lvl, name_en: en, name_ar: ar,
        prerequisites: prevSkillIds[d] ? [prevSkillIds[d][j] || prevSkillIds[d][0]] : [],
        framework_ref: DOMAINS[d].frameworks,
        evidence_rule: 'mastered = BKT p>=0.95 AND >=3 independent correct across >=2 activity kinds AND >=2 sessions >=24h apart AND >=1 independent success on an UNSEEN variant (see 06_ENGINES, 05_CONTENT_FACTORY/08)' });
    });
    prevSkillIds[d] = ids;
    const B = BANDS[band];
    rows.push({ domain: d, band, ages: B.ages, level: lvl, level_in_band: ((lvl - 1) % 6) + 1,
      title_en: ten, title_ar: tar, skill_ids: ids.join(' '),
      core_missions: PER_LEVEL.coreMissions, projects: PER_LEVEL.projects, situations: PER_LEVEL.situations, simulations: PER_LEVEL.simulations,
      playable_variants: (PER_LEVEL.coreMissions + PER_LEVEL.situations) * VARIANTS_PER_FAMILY + PER_LEVEL.projects + PER_LEVEL.simulations,
      minutes_per_mission: B.minutes, steps_per_mission: B.steps, max_choices: B.choicesMax,
      activity_mix: ACTIVITY_MIX[d], generators: GENERATORS[d], host_companion: DOMAINS[d].companion, world: DOMAINS[d].world,
      egypt_grade_alignment: (d === 'math' || d === 'eng') ? B.egyptGrades : '',
      production_wave: ((lvl - 1) % 6) < 2 ? 1 : ((lvl - 1) % 6) < 4 ? 2 : 3 });
  });
}

const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCsv = (arr) => [Object.keys(arr[0]).join(','), ...arr.map(r => Object.values(r).map(esc).join(','))].join('\n') + '\n';

writeFileSync(join(HERE, 'curriculum_matrix.csv'), '﻿' + toCsv(rows));
writeFileSync(join(HERE, 'skills.json'), JSON.stringify({ version: '2026-12-08', count: skills.length, skills }, null, 1));

// cross-domain grand quests (authored list lives in 09_DATA/grand_quests.json) – 12 per band
const GRAND_QUESTS_PER_BAND = 12;

// volume targets
const vt = [];
for (const band of Object.keys(BANDS)) for (const d of Object.keys(C)) {
  vt.push({ band, domain: d, levels: 6, core_missions: 6 * PER_LEVEL.coreMissions, projects: 6 * PER_LEVEL.projects,
    situations: 6 * PER_LEVEL.situations, simulations: 6 * PER_LEVEL.simulations,
    playable_variants: 6 * ((PER_LEVEL.coreMissions + PER_LEVEL.situations) * VARIANTS_PER_FAMILY + PER_LEVEL.projects + PER_LEVEL.simulations),
    generated_practice: 'unlimited (generators)',
    wave1_core: 2 * PER_LEVEL.coreMissions, wave2_core: 2 * PER_LEVEL.coreMissions, wave3_core: 2 * PER_LEVEL.coreMissions });
}
const tot = vt.reduce((a, r) => ({ core: a.core + r.core_missions, proj: a.proj + r.projects, sit: a.sit + r.situations, sim: a.sim + r.simulations, play: a.play + r.playable_variants }), { core: 0, proj: 0, sit: 0, sim: 0, play: 0 });
vt.push({ band: 'ALL', domain: 'ALL', levels: 24 * 7, core_missions: tot.core, projects: tot.proj, situations: tot.sit,
  simulations: tot.sim, playable_variants: tot.play, generated_practice: 'unlimited', wave1_core: tot.core / 3, wave2_core: tot.core / 3, wave3_core: tot.core / 3 });
vt.push({ band: 'ALL', domain: 'grand_quests (cross-domain)', levels: '', core_missions: 4 * GRAND_QUESTS_PER_BAND, projects: '', situations: '',
  simulations: '', playable_variants: 4 * GRAND_QUESTS_PER_BAND, generated_practice: '', wave1_core: 8, wave2_core: 20, wave3_core: 20 });
writeFileSync(join(HERE, '..', '05_CONTENT_FACTORY', 'volume_targets.csv'), '﻿' + toCsv(vt));

// readable scope & sequence
let md = `# Scope & Sequence — 7 domains × 24 levels × 3 skills (generated from curriculum_source.mjs, do not hand-edit)\n\n`;
md += `Totals (scale ${SCALE}): ${rows.length} levels, ${skills.length} skills, ${tot.core} core mission families, ${tot.proj} level projects, ${tot.sit} decision situations, ${tot.sim} simulations, ${tot.play} playable variants, ${4 * GRAND_QUESTS_PER_BAND} grand quests, unlimited generated practice.\n\n`;
for (const [d, meta] of Object.entries(DOMAINS)) {
  md += `## ${meta.en} — ${meta.ar}\n\nFrameworks: ${meta.frameworks}. Default host companion: ${meta.companion}. World: ${meta.world}. Generators: ${GENERATORS[d]}.\n\n`;
  md += `| Lvl | Band | Title | العنوان | Skills |\n|---|---|---|---|---|\n`;
  for (const r of rows.filter(x => x.domain === d)) {
    const s = skills.filter(x => x.level === r.level && x.domain === d).map(x => `${x.name_en} / ${x.name_ar}`).join('<br>');
    md += `| ${r.level} | ${r.band} (${r.ages}) | ${r.title_en} | ${r.title_ar} | ${s} |\n`;
  }
  md += '\n';
}
writeFileSync(join(HERE, 'scope_and_sequence.md'), md);
console.log(`scale=${SCALE} levels=${rows.length} skills=${skills.length} core=${tot.core} projects=${tot.proj} situations=${tot.sit} simulations=${tot.sim} playable_variants=${tot.play}`);
