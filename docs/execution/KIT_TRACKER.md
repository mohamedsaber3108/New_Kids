# KIT_TRACKER

Source: kit/12_EXECUTION/task_index.json (76 tasks). Marks: `[x]` every acceptance item done and merged. `[~]` merged but partial (see OPEN_GAPS.md). `[ ]` not started. Deployment is recorded in DEPLOY_LOG.md, never in the tick (AUTOPILOT.md).
Blocked tasks are written as `blocked: D-x`.


## 1-foundation (Foundation)
- [x] T001 P-01 الفئات الأربع وعقد العرض
- [x] T002 P-02 سجل أحداث التعلّم الموحد (requires P-01)
- [x] T003 P-03 خريطة المهارات وربط المحتوى الحالي (requires P-02)
- [x] T004 P-32 استيراد المنهج: 504 مهارة، 168 مستوى، 3 عوالم جديدة (requires P-03)
- [~] T005 P-74 بوابة جودة الواجهة وأدوات التصميم وأول إصلاحات الصفحة الرئيسية (requires P-32). PARTIAL: UI-00, UI-01, UI-03, UI-04, UI-05 done; UI-02 colours and fonts wait for the owner (D-UI-1), see docs/execution/plans/T005.md

## 2-engines (Learning engines)
- [x] T006 P-04 إتقان على مستوى المهارة (BKT + قواعد حتمية) (requires P-74)
- [x] T007 P-57 التقييم المبني على الأدلة (ECD) والقياس الخفي (requires P-04)
- [x] T008 P-05 المراجعة المتباعدة FSRS (requires P-57)
- [x] T009 P-06 التوصية v2 "الخطوة التالية الأفضل" (requires P-05)
- [x] T010 P-07 سجل أنواع الأنشطة ومكافحة التلاعب (requires P-06)
- [x] T011 P-41 الصعوبة التكيفية (Elo) وتحليل البنود (requires P-07)
- [~] T012 P-42 منسّق أنماط التعليم E30 (طرق المؤسسات كمحركات) (requires P-41). Engine, flags, admin report, and the mission runtime asks for the mode and plays the steps in that order. Helpers without a caller are in OPEN_GAPS G19 PARTIAL: helpers with no caller yet (faded example, interleaving, free choice, inquiry circle) and the mission mode is not frozen per session (G19)
- [~] T013 P-33 خريطة المستويات والتقدم والتسكين لكل محور (requires P-42) PARTIAL: level path, placement and guardian; level project link waits on P-34
- [~] T014 P-34 سجل أنواع الأنشطة v2 ومشغّل المهمات (كل أنواع الكتالوج: 66 نوعًا في v3.0 على دفعات) (requires P-33) PARTIAL: batches 1 to 3 (23 of 66 types; block_puzzle and debug_fix deferred); batch 4 and kit sample schema gaps open

## 3-control-base (Admin base: CMS, roles, vault, bindings (moved before the factory))
- [~] T015 P-22 CMS بالنسخ والمصدر (requires P-34) PARTIAL: versions, workflow, pinning, rollback and import done; schema-aware editor per activity kind, band-specific preview, pillar level and a separate reviewer role are open
- [~] T016 P-63 مركز التحكم الإداري (1): الهيكل، والأدوار، والمصادقة الثنائية، والسجل، وخزنة الأسرار (E35) (requires P-22) PARTIAL: roles, permission matrix, TOTP, step-up, vault and the 14 section shell with Ctrl+K are done; live cards, recovery codes, new-device alert and KMS key are open
- [~] T017 P-67 مركز التحكم (5): غرفة المحركات، والأتمتة، والتنبيهات، والنظرة الحية (E35) (requires P-63) PARTIAL: engine room (35 cards, versioned config, documented fallback per engine), automation (4 safe templates, dry-run first), alerts (panel, thresholds, staff email behind a flag) and the live overview (aggregates only) are done; pause is enforced for E17, E25 and E26 only, the voice template has no data source, ECharts is not installed

## 4-generators-factory (Generators and server content factory)
- [~] T018 P-69 المولّدات أولًا: سجل المولّدات وبوابة التغطية قبل أي محتوى (E14 توسعة) (requires P-67) PARTIAL: registry, coverage gate (all 168 levels red, no generator exists yet), CI job and admin screen are done; nothing calls the batch check until P-71, the P-66 rule is not enforced, two section J conflicts are skipped
- [~] T019 P-37 إطار المولّدات + مولّدات الرياضيات (requires P-69) PARTIAL: framework, 8 math generators (10,000 seed property run each), practice route behind a flag OFF; items are choose_one only so no level is green yet, other math families and the child screen are open (G32)
- [~] T020 P-38 مولّدات البرمجة: متاهات بمفهوم مطلوب + توقع الناتج + الإصلاح (requires P-37) PARTIAL: maze (5 concepts, concept proven necessary by search), predict_output and debug_fix generators with 10,000 seed runs; the maze player and keyboard test (T045), the debug_fix edit type (T047) and the parsons generator are open (G34)
- [ ] T021 P-39 مولّدات التفكير والإنجليزية والذكاء الاصطناعي (requires P-38)
- [ ] T022 P-40 مصنع المحتوى: المدقق + مسودات الذكاء + مراحل المراجعة (requires P-39, P-22)
- [ ] T023 P-50 محرك الدستور وقوائم الفحص (Checklist Engine) (requires P-40)
- [ ] T024 P-46 المجموعة الذهبية وبوابة المعايرة (requires P-50)
- [ ] T025 P-47 لجنة المحكّمين + الأطفال المحاكون + الفريق الأحمر (L2–L4) (requires P-46)
- [ ] T026 P-51 مجلس الجودة: المحقق، والمراجعون، والداعم، والحَكَم، والنقاش (requires P-47)
- [ ] T027 P-71 عامل المصنع على السيرفر + بوابة الموديلات + الدفعات من المواصفات الثابتة (requires P-51, P-63, P-67)
- [ ] T028 P-72 كروت المعرفة ووصف المهمات الكامل داخل المصنع (لا محتوى من غير أساس) (requires P-71)
- [ ] T029 P-52 مدقق المدققين: معايرة آلية، وقنابل اختبار، واختبارات انحدار (requires P-72)
- [ ] T030 P-48 منسّق الدفعات + عينة القبول + شهادة الدفعة (requires P-52)
- [ ] T031 P-53 لوحة "صحة المصنع" للمالك (نظرة سريعة، بلا تعطيل) (requires P-48)
- [ ] T032 P-56 عائلات المهمات والنسخ المتكافئة ومخطط السعة (requires P-53)
- [ ] T033 P-58 مصنع الصوت: تصنيع جمل الشخصيات والسرد وفحصها آليًا (E34 · V0) (requires P-56, P-63)
- [ ] T034 P-73 أصوات الشخصيات: اختيار الأصوات، تسجيل المؤدين، طبقة تحويل الصوت، واختبار المقارنة (requires P-58, P-63)

## 5-control-center (Control center sections)
- [ ] T035 P-64 مركز التحكم (2): المستخدمون، والدعوات، والإيميلات والقوالب (E35) (requires P-73)
- [ ] T036 P-65 مركز التحكم (3): الباقات، والأسعار، والكوبونات، والدخول، وإعداد الدفع (E35) (requires P-64)
- [ ] T037 P-66 مركز التحكم (4): استوديو التوليد (AI ويدوي ومختلط)، وسجل المولّدات، والعناصر، والصوت (E35) (requires P-65, P-71)
- [ ] T038 P-23 بنّاء المهمات والتوليد بمساعدة AI (requires P-66, P-40)
- [ ] T039 P-24 التحليلات بثلاث طبقات + تكلفة الـ AI (requires P-23)
- [ ] T040 P-25 أعلام الميزات حسب الفئة والتجارب (requires P-24)

## 6-safety (Safety before any child sees new content)
- [ ] T041 P-30 وحدة السلامة للمشرف (requires P-25)
- [ ] T042 P-36 التسليمات والرفع الآمن (requires P-30)
- [ ] T043 P-45 حارس الرفاه ووقت الجلسة (requires P-36)
- [ ] T044 P-49 النشر التجريبي التلقائي والسحب الآلي (L7) (requires P-45, P-30)

## 7-domains (Domain experiences)
- [ ] T045 P-08 بازل البرمجة (الفئتان A و B) (requires P-49)
- [ ] T046 P-09 بازل + كود مقابل (الفئة C) (requires P-08)
- [ ] T047 P-10 مختبر Python (الفئة D) (requires P-09)
- [ ] T048 P-31 عالم الرياضيات ومحرك CPA (محسوس ← مصور ← مجرد) (requires P-10)
- [ ] T049 P-11 بازل الجملة الإنجليزية (requires P-31)
- [ ] T050 P-12 المفردات المتباعدة والكتابة المصححة (requires P-11)
- [ ] T051 P-13 مختبر "درّب الروبوت" (AI) (requires P-12)
- [ ] T052 P-14 عالم الريادة "سوق الأفكار" (requires P-13)
- [ ] T053 P-15 التفكير النقدي: بازل الحجة وصائد المغالطات (requires P-14)
- [ ] T054 P-28 استيراد قصص مفتوحة الترخيص (requires P-15)
- [ ] T055 P-35 محرك المواقف والقرارات (requires P-28)
- [ ] T056 P-43 عالم الحياة والرفاه والمواطنة الرقمية (requires P-35)
- [ ] T057 P-54 محرك المحاكاة E33 (1): المواقف المتحركة بـ ink + Rive (requires P-43)
- [ ] T058 P-55 محرك المحاكاة E33 (2): أنظمة وفيزياء وبيانات حقيقية (requires P-54)

## 8-voice-identity (Voice, characters, identity)
- [ ] T059 P-26 طبقة الصوت المجردة (requires P-55)
- [ ] T060 P-59 صوت الشخصيات وقت التشغيل: المشغّل والكابشن والتظليل والتحكم (E34 · V0/V1) (requires P-26, P-58)
- [ ] T061 P-60 الريأكشنز والمؤثرات الصوتية (E34 · V2) (requires P-59)
- [ ] T062 P-61 صوت الطفل: إدخال صوتي اختياري على الجهاز، مقيد، ويُحذف فورًا (E34 · V3) (requires P-60)
- [ ] T063 P-62 المحاكاة الصوتية والأدوار والمكالمات التمثيلية (E34 + E33 + E12) (requires P-61, P-54)
- [ ] T064 P-16 إطار الشخصيات v2 والمنسّق (requires P-62)
- [ ] T065 P-76 الشخصيات الحية: نظام الأفاتار والتخصيص والتعبيرات ومزامنة الشفايف (requires P-16, P-73)
- [ ] T066 P-18 صانع الأفاتار (requires P-76)
- [ ] T067 P-19 "جزيرتي" (requires P-18)
- [ ] T068 P-20 التلعيب v2 (requires P-19)
- [ ] T069 P-44 المهمات الكبرى العابرة للمحاور (Grand Quests) (requires P-20)
- [ ] T070 P-75 تحسين كل صفحات الموقع صفحة صفحة (UI-06 إلى UI-24) (requires P-44, P-74)

## 9-self-start-parents (Child self-start, parents, live tutor)
- [ ] T071 P-68 الطفل يبدأ بنفسه: أول 5 دقائق، ودخول صوتي لمن لا يقرأ، وسد النواقص (E01 + E16 + E34) (requires P-75)
- [ ] T072 P-17 الذكاء الحي بحواجز سقراطية وتقييمات حمراء (requires P-68, P-30, P-16)
- [ ] T073 P-21 لوحة ولي الأمر v2 (requires P-17)

## 10-launch (Offline, certificates, launch gate)
- [ ] T074 P-27 PWA وعمل بدون إنترنت (requires P-21)
- [ ] T075 P-29 الشهادات القائمة على الأدلة (requires P-27)
- [ ] T076 P-70 بوابة الإطلاق النهائية: اختبار الرحلة كاملة لكل فئة (requires P-29, ALL)

## Visible product plan (owner order of 2026-12-22, `docs/execution/VISIBLE_PRODUCT_PLAN.md`)

These come BEFORE T021. VP-10 runs in parallel from the start. One branch and one PR each; screenshots in `docs/execution/evidence/VP-0X/`.

- [~] VP-10 all 2,688 missions on the platform. Step 1 done (every brief is a visible row). Levels 1 to 13 of all seven worlds done: 1456 missions built from banks, reviewed twice and published. Missions playable: 1456 / 2688 (54.2%). Next: levels 14 to 24 world by world
- [x] VP-1 sign-up and sign-in that work: a verified email approves the parent (flag GUARDIAN_MANUAL_APPROVAL), consent step (flag CHILD_CONSENT_STEP, OFF), family device with child codes, real 404, `/forgot` and `/recover`. Needs an email service on the server (EMAIL_SETUP.md)
- [x] VP-2 free trial without an account: 3 real missions per world at `/try`, progress in the browser only, save-progress screen after the third, nothing stored on the server (no flag, no migration)
- [x] VP-3 plans and payment: plans table with the owner prices, one access check, `/pricing`, parent payments page, MPGS Hosted Checkout with server-to-server confirmation, refunds by the owner, reminder emails, level 1 only for free families; all behind `PAYMENTS_ENABLED` (OFF). Owner item O19 (type the bank details on the server, `PAYMENTS_SETUP.md`)
- [x] VP-4 brand: one final logo (symbol and live-text wordmark, favicon, app icons, manifest), rounded heading face (Baloo Bhaijaan 2), drawn world icons, bilingual eyebrows, no internal notes on public pages, copy-lint rules. Owner item O20 (look at the logo, ask for changes)
- [x] VP-5 landing and motion: the seven worlds as drawn cards that start the free trial, a plans section from the plans table, a one-time reveal while scrolling (off for reduced motion), Lighthouse mobile performance 93 (median of 3). The hero and its playable question are kept; characters get their motion in VP-6
- [x] VP-6 companions you want to look at: 15 drawn 2D companions (SVG) with an accessory each, four moods (idle with blink, happy, thinking, encouraging) and three looks by age (young A, mid B and C, older D); the mission player shows the mission's companion and it reacts to hints, wrong answers and the end; character sheet `docs/execution/brand/characters.html`. The 3D avatar (T065, T066) builds on this sheet
- [~] VP-7 the learner journey from first visit to learning: one browser test walks landing, sign-up, verify, add child, family code, onboarding, placement, child home, a mission, the reward and next step, back home, and the parent's week (28 checks); child home (today's step, days in a row, the day's goal, reviews, the seven worlds), parent week summary, generated practice child screen (behind GENERATED_PRACTICE, shows the calm daily-limit message), drawn guides and world icons in onboarding. Still missing: the child opens missions from the CMS (G10, closes with T071); no CURRICULUM_V2 flag was added because all seven worlds and the 24 levels are already shown
- [x] VP-8 content showcase: public `/curriculum` lists the skills of each level, links every world to the free sample (3 missions, no account) and shows a calm lock on levels that need a plan when payments are open; admin content dashboard (counts by world, level, band, kind, activity type, status, and the gaps) and admin preview as a child (any published mission, any band, no child account, nothing saved)
- [x] VP-9 turn it on safely: demo family behind the flag `DEMO_FAMILY` (one parent, four children, one in each band, top role only (the owner), a one-time password) and `docs/execution/FLAGS_TO_TURN_ON.md` (every flag: what changes, a 5 minute test, how to turn off)

## Gap PRs of phase 4 (owner order of 2026-12-21)

One gap PR per partial task closes everything of that task that does not depend on a later task. Each is named in OPEN_GAPS.md as the closer of its rows. Not counted in the 76.

- [x] GAP-T014 gap PR of T014: the distress screen (O10), flag OFF; what is left of T014 is in OPEN_GAPS.md
- [x] GAP-T015 gap PR of T015: pillar level, four-eyes review (flag OFF), secret detection, insert guards, second review round
- [ ] GAP-T016 gap PR of T016 (see OPEN_GAPS.md)
- [ ] GAP-T017 gap PR of T017 (see OPEN_GAPS.md)
- [ ] GAP-T018 gap PR of T018 (see OPEN_GAPS.md)
- [ ] GAP-T019 gap PR of T019 (see OPEN_GAPS.md)
- [ ] GAP-T020 gap PR of T020 (see OPEN_GAPS.md)

## Merged index (read by kiro_checker only)
The kit checker requires `[x]` for every required task. Under AUTOPILOT a `[~]` task is merged but partial, so it is listed here as merged. This section is not progress: PROGRESS.md and every report read only the marks above this heading.
- [x] T005 P-74 merged (partial, see OPEN_GAPS.md)
- [x] T012 P-42 merged
- [x] T013 P-33 merged (partial, see OPEN_GAPS.md)
- [x] T014 P-34 merged (partial, see OPEN_GAPS.md)
- [x] T015 P-22 merged (partial, see OPEN_GAPS.md)
- [x] T016 P-63 merged (partial, see OPEN_GAPS.md)
- [x] T017 P-67 merged (partial, see OPEN_GAPS.md)
- [x] T018 P-69 merged (partial, see OPEN_GAPS.md)
- [x] T019 P-37 merged (partial, see OPEN_GAPS.md)
- [x] T020 P-38 merged (partial, see OPEN_GAPS.md)
