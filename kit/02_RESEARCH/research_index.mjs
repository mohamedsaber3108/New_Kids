// Research index source. Run: node research_index.mjs -> research_index.csv
// grade: A = meta-analysis or large RCT; B = RCT/quasi-experiment single study; C = correlational/observational/industry report;
//        D = framework/guidance/expert consensus (not an effect estimate).
// verified: Y = checked against a live source in this research round (Dec 2026);
//           L = established literature cited from knowledge — re-check exact numbers before quoting externally/marketing.
// Fields: id | area | citation | type | key finding (short, cautious) | grade | verified | design implication | used_in
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const R = `
R001|gamification|Sailer & Homner 2020, Educational Psychology Review|meta-analysis|Gamification: g≈.49 cognitive, .36 motivational, .25 behavioral; effects depend on design and are less robust in rigorous studies|A|Y|Use gamification as a wrapper on good tasks, never as the learning itself|07,E19
R002|gamification|Hanus & Fox 2015, Computers & Education|quasi-experiment|Badges+leaderboard class showed lower intrinsic motivation and exam scores over a semester|B|L|No leaderboards; badges only as evidence of skill, not as attendance|07,E19
R003|motivation|Deci, Koestner & Ryan 1999, Psychological Bulletin|meta-analysis|Expected tangible rewards undermine intrinsic motivation for interesting tasks; informative positive feedback does not|A|L|Rewards are surprise/informational, never contingent bribes for interesting tasks|07,E19
R004|motivation|Ryan & Deci (Self-Determination Theory) 2000, 2017|theory+evidence base|Autonomy, competence and relatedness drive sustained motivation|D|L|Every mission offers a real choice, visible competence, and a warm companion relationship|06,08
R005|motivation|Patall, Cooper & Robinson 2008, Psychological Bulletin|meta-analysis|Choice increases intrinsic motivation and effort; too many choices reduce benefit|A|L|2-4 meaningful choices per decision point, band-limited|04,E01
R006|AI tutoring|Bastani et al. 2025, PNAS|field RCT (~1000 high-school students)|Unrestricted GPT-4 access improved practice but harmed later exam (-17%); guardrailed tutor mitigated harm|B|Y|Live AI must be Socratic, hint-ladder, never give final answers; measure learning without AI|E17,P-17
R007|tutoring|VanLehn 2011, Educational Psychologist|review/meta|Human tutoring d≈.79; step-based ITS ≈.76; answer-based systems much weaker|A|Y|Score and hint at step level, not only final answer|E08,E10
R008|tutoring|Kulik & Fletcher 2016, Review of Educational Research|meta-analysis (50 evaluations)|ITS median effect ≈.66 SD; much smaller on standardized tests|A|Y|Expect smaller gains on school exams; report honestly to parents|E22
R009|tutoring|Bloom 1984, Educational Researcher|essay+studies|"2-sigma" tutoring+mastery effect; later replications find smaller effects|C|L|Mastery gating + feedback, but never promise 2-sigma|E04
R010|mastery|Kulik, Kulik & Bangert-Drowns 1990, RER|meta-analysis|Mastery learning programs ≈ .5 SD on achievement, larger for weaker students|A|L|Mastery gate per skill with remediation loops|E04
R011|retrieval|Adesope, Trevisan & Sundararajan 2017, RER|meta-analysis|Practice testing beats restudy, g≈.61|A|L|Every level includes retrieval items; reviews are quizzes not rereading|E05
R012|retrieval|Roediger & Karpicke 2006, Psychological Science|experiment|Testing effect for long-term retention|B|L|Retrieval over re-exposure|E05
R013|spacing|Cepeda et al. 2006, Psychological Bulletin|meta-analysis|Distributed practice improves retention; optimal gap grows with retention interval|A|L|FSRS scheduling per skill|E05
R014|spacing|Ye, Su & Cao 2022, KDD (FSRS origin)|method paper|Stochastic shortest-path SRS scheduling from large review logs|B|L|ts-fsrs for review scheduling|E05
R015|spacing|Settles & Meeder 2016, ACL (Duolingo HLR)|method+A/B|Half-life regression improved recall prediction and engagement|B|Y|Baseline model for vocab memory; compare with FSRS|E05
R016|interleaving|Rohrer, Dedrick, Hartwig & Cheung 2020, J. Educational Psychology|cluster RCT (54 classes, grade 7)|Interleaved math practice improved test scores substantially vs blocked|B|L|Mixed review sets in math once 2+ skills learned|E30
R017|feedback|Wisniewski, Zierer & Hattie 2020, Frontiers in Psychology|meta-analysis|Feedback d≈.48, more effective when it carries task/process information|A|L|Feedback says what to change next, not just right/wrong|E10
R018|feedback|Kluger & DeNisi 1996, Psychological Bulletin|meta-analysis|About a third of feedback interventions decreased performance, esp. self-focused feedback|A|L|No praise of the person; feedback on the task and strategy|E10,08
R019|self-explanation|Bisra et al. 2018, Educational Psychology Review|meta-analysis|Prompted self-explanation g≈.55|A|L|"Why?" choice-based self-explanation steps in missions|04
R020|guided discovery|Alfieri et al. 2011, J. Educational Psychology|meta-analysis|Unassisted discovery worse than explicit instruction; enhanced/guided discovery better|A|L|Explore steps always scaffolded with hints and worked examples available|04,E30
R021|productive failure|Sinha & Kapur 2021, RER|meta-analysis|Problem-solving before instruction beats instruction-first for conceptual knowledge when designed well (fidelity matters)|A|L|Productive-failure mode for bands C/D conceptual missions|E30
R022|worked examples|Sweller, van Merriënboer & Paas 2019, Educational Psychology Review|review|Worked-example and expertise-reversal effects; cognitive load theory|D|L|Faded worked examples for novices; remove for experts|04,E30
R023|multimedia|Mayer 2021, Multimedia Learning (3rd ed.)|book/review of experiments|Coherence, signaling, segmenting, modality, personalization principles|D|L|Short segments, voice + visuals, no decorative clutter|E01
R024|pedagogical agents|Schroeder, Adesope & Gilbert 2013, J. Educational Computing Research|meta-analysis|Pedagogical agents small positive effect g≈.19|A|L|Companions help a little; their value is support/motivation, not magic|08
R025|characters|Gola et al. 2013, Media Psychology|experiment|Children learn more from familiar/socially meaningful characters|B|L|Persistent companions with memory of child progress (no personal data)|08
R026|dialogic reading|Xu et al. 2022, Child Development|experiments|Conversational agent asking questions during story reading improved comprehension similar to a human partner|B|Y|Tala/Luma ask questions during stories|E16,eng
R027|AI & children|UNICEF Guidance on AI and Children v3.0, Dec 2025|guidance|Child-rights requirements for AI: safety, privacy, transparency, inclusion|D|Y|Policy checklist for live AI features|10,E18
R028|AI literacy|UNESCO AI Competency Framework for Students 2024|framework|12 competencies across 4 dimensions × 3 progression levels (understand, apply, create)|D|Y|Skill map for ai domain|03
R029|AI literacy|Touretzky et al. 2019 AI4K12 Five Big Ideas|framework|Perception, representation & reasoning, learning, natural interaction, societal impact|D|Y|AI domain levels cover all five|03
R030|AI literacy|Long & Magerko 2020, CHI|literature synthesis|17 AI literacy competencies + design considerations|D|L|Design checklist for AI missions|03
R031|AI literacy|Druga et al. 2019/2022 (MIT Media Lab) children & AI agents|studies|Children's mental models of AI; tinkering with models improves understanding|C|L|"Train the robot" labs and model-misbehavior tasks|ai
R032|AI literacy|Williams, Park & Breazeal 2019 PopBots|study|Pre-schoolers can grasp knowledge-based systems, supervised learning, generative AI through social robot play|C|L|Band A AI missions through play with Luma/Nova|ai
R033|AI use|OUP 2025 survey (UK teens)|survey|~8/10 teens use AI for school work; ~6/10 feel it harms skills|C|Y|Teach when NOT to use AI; reflection on own AI use|ai,life
R034|AI learning|MIT Day of AI curriculum|curriculum|Free K-12 AI curriculum, license to verify (CC BY-SA per 2022 report)|D|Y|Idea source only until license verified|13
R035|computational thinking|Brennan & Resnick 2012, AERA|framework|Concepts, practices, perspectives|D|Y|Coding skill map|03
R036|programming transfer|Scherer, Siddiq & Sánchez Viveros 2019, J. Educational Psychology|meta-analysis|Learning programming yields cognitive transfer, g≈.49 overall; near transfer larger than far|A|L|Pair coding with explicit reasoning prompts; don't oversell far transfer|code
R037|constructionism|Papert 1980 Mindstorms; Resnick 2017 Lifelong Kindergarten|theory|Learning by making shareable artifacts; 4 Ps: projects, passion, peers, play|D|L|Every level ends with a project; "peers" replaced by companions + family (no child-child contact)|04
R038|block coding|Weintrop & Wilensky 2017, ACM TOCE|quasi-experiment|Block-based learners showed higher gains & interest than text; transition support needed|B|L|Blocks→text side-by-side in band C|code
R039|block coding|Price & Barnes 2015, ICER|experiment|Blocks reduced time and errors vs text for novices|B|L|Blocks for A/B|code
R040|PBL|Zhang & Ma 2023, Frontiers in Psychology|meta-analysis (66 studies)|PBL positive on achievement, affective and thinking skills; best groups 4-5 and longer durations|A|Y|Level projects; group component replaced by companion roles and family|04
R041|manipulatives|Carbonneau, Marley & Selig 2013, J. Educational Psychology|meta-analysis (55 studies)|Manipulatives vs abstract: small-moderate positive effect; moderated by instruction and perceptual richness|A|Y|Virtual manipulatives, plain not flashy; always bridge to symbols (CRA)|math,E30
R042|CRA|Bouck et al. 2018 / Agrawal & Morin 2016 reviews of CRA|reviews|Concrete-representational-abstract sequence is evidence-based esp. for struggling learners|B|L|CPA engine in math|E30
R043|math anxiety|Beilock & colleagues (e.g., Ramirez et al. 2013)|studies|Anxiety consumes working memory; expressive writing and reappraisal can help|B|L|No visible timers in bands A/B; optional speed mode only|math,E29
R044|math anxiety|NCTM position + 2024 timed-fluency study|guidance+study|NCTM advises against timed tests; a 2024 study found timing alone did not raise anxiety, difficulty did|C|Y|Untimed by default; difficulty from adaptive engine|math
R045|adaptive math|Klinkenberg, Straatemeier & van der Maas 2011, Computers & Education (Math Garden)|system+study|Elo-based adaptive practice for children at scale; targets ~75% success|B|L|Elo item/learner rating for generated practice|E07
R046|adaptive|Pelánek 2016, Computers & Education|review|Elo rating system in adaptive educational systems: simple, robust|C|L|Difficulty engine|E07
R047|knowledge tracing|Corbett & Anderson 1995, UMUAI|method|Bayesian Knowledge Tracing|B|L|Mastery engine|E04
R048|knowledge tracing|Piech et al. 2015, NeurIPS (DKT)|method|Deep knowledge tracing; later shown similar to well-tuned simpler models|C|L|Keep BKT/Elo; DKT not worth the opacity|E04
R049|gaming the system|Baker et al. 2004/2008|studies|Hint abuse and guessing harm learning; detectable from logs|B|L|Anti-gaming engine|E09
R050|help seeking|Aleven et al. 2003/2016 reviews|review|Learners use hints poorly without support; help-seeking tutoring helps|C|L|Hint ladder with "try first" and reflective hints|E08
R051|dosage|Khan Academy efficacy 2022-23 (~350K students)|correlational (Tier 3)|30+ min/week associated with ~20% greater than expected MAP gains|C|Y|Recommend 20-30 min/day, 4 days/week; measure dosage|E22
R052|language apps|Jiang et al. 2021, Foreign Language Annals (Duolingo-affiliated)|correlational|Learners completing units reached reading levels comparable to 4 university semesters (company framing)|C|Y|Do not cite as independent proof; use as product inspiration|eng
R053|language apps|Loewen et al. 2019/2020 Duolingo studies|mixed|Gains in some skills, high attrition, limited speaking|C|L|Add speaking and output tasks; retention by meaning not streak pressure|eng
R054|phonics|National Reading Panel 2000; Ehri et al. 2001 meta|meta-analysis|Systematic phonics instruction improves early reading|A|L|Band A English phonics level|eng
R055|vocabulary|Nation 2013 Learning Vocabulary in Another Language|book|Frequency-based vocab, spaced encounters, ~95-98% coverage for comprehension|D|L|Word lists by frequency band per level|eng
R056|extensive reading|Nakanishi 2015, TESOL Quarterly|meta-analysis|Extensive reading improves reading comprehension and speed|A|L|Graded story library with open licenses|eng
R057|Arabic diglossia|Saiegh-Haddad (various, 2003-2018)|studies|Distance between spoken dialect and MSA affects early reading|B|L|Companions speak simple Egyptian-friendly Arabic; instruction text in simple MSA|E01
R058|SEL|Durlak et al. 2011, Child Development|meta-analysis (213 programs)|SEL programs +11 percentile academic (subset), better skills & behavior|A|Y|Life domain + reflection steps|life
R059|SEL|Taylor et al. 2017, Child Development|meta-analysis follow-up|SEL benefits persist months to years|A|L|Long-term life domain|life
R060|growth mindset|Sisk et al. 2018, Psychological Science|meta-analysis|Mindset interventions: very small average effects, larger for at-risk students|A|L|No mindset slogans; normalise mistakes through debugging and retries|08
R061|growth mindset|Yeager et al. 2019, Nature (National Study of Learning Mindsets)|RCT|Short online intervention improved grades for lower achievers modestly|B|L|Brief, well-designed messages only|08
R062|critical thinking|Abrami et al. 2015, RER|meta-analysis|CT instruction g≈.30; dialogue, authentic problems and mentoring most effective|A|L|Socratic dialogue + real cases|ct
R063|P4C|Gorard, Siddiqui & See 2015 (EEF)|RCT|+2 months progress in reading/maths; later EEF effectiveness trial null|B|Y|Use P4C as discussion method, not as a test-score promise|ct
R064|thinking routines|Ritchhart, Church & Morrison 2011 (Project Zero)|practice framework|Making thinking visible: See-Think-Wonder etc.|D|L|Thinking routine activity primitive|ct
R065|media literacy|Jeong, Cho & Hwang 2012, J. Communication|meta-analysis|Media literacy interventions d≈.37|A|L|Ads & tricks, sources levels|ct
R066|lateral reading|McGrew et al. 2019 / Wineburg et al. 2022 (Stanford SHEG)|field studies|Teaching lateral reading improves source evaluation|B|L|Evidence & sources level|ct
R067|prebunking|Roozenbeek & van der Linden 2019, Palgrave Communications (Bad News game, Cambridge)|experiment|Playing a misinformation game improves resistance to manipulation techniques|B|L|Situation games where child plays the "trickster" then exposes it|ct,E12
R068|serious games|Wouters et al. 2013, J. Educational Psychology|meta-analysis|Serious games: learning d≈.29, retention .36; not more motivating than instruction|A|L|Games for learning gains, not assumed motivation|E12
R069|serious games|Clark, Tanner-Smith & Killingsworth 2016, RER|meta-analysis|Digital games g≈.33 vs non-game; enhanced scaffolding designs better|A|L|Scaffolds inside games|E12
R070|simulations|D'Angelo et al. 2014 (SRI) simulations in STEM|meta-analysis|Computer simulations improve STEM achievement|A|L|Venture/market and science sims|E12
R071|entrepreneurship ed|Martin, McNally & Kay 2013, J. Business Venturing|meta-analysis|Entrepreneurship education linked to human capital (r≈.16) and outcomes|A|L|Mindset not startup: skills & attitudes|ent
R072|entrepreneurship ed|Bae et al. 2014, ETP|meta-analysis|Small relation with entrepreneurial intentions after controlling pre-intentions|A|L|Measure skills, not intentions|ent
R073|entrepreneurship ed|Elert, Andersson & Wennberg 2015, JEBO (JA Company Program, Sweden)|quasi-experiment|Long-term positive effects on start-up and income|B|L|Sim company program for bands C/D|ent
R074|EntreComp|Bacigalupo et al. 2016 (EU JRC)|framework|3 areas × 5 competences; 8 proficiency levels|D|Y|Entrepreneurship skill map|03
R075|financial literacy|Kaiser, Lusardi, Menkhoff & Urban 2022, J. Financial Economics|meta-analysis (76 RCTs)|Financial education improves knowledge (~.2 SD) and behaviours|A|L|Money skills in ent + life|ent
R076|financial literacy|Fernandes, Lynch & Netemeyer 2014, Management Science|meta-analysis|Small effects that decay over time; just-in-time education better|A|L|Spaced money reviews; decisions at the moment of need in sims|ent
R077|screen time|Orben & Przybylski 2019, Nature Human Behaviour (Oxford)|specification curve|Digital technology use explains ≤0.4% of adolescent well-being variance|C|Y|Focus on quality of use, not fear; still cap sessions|E29
R078|screen time|Odgers & Jensen 2020, J. Child Psychology & Psychiatry|review|Evidence on harms is mixed and small; vulnerable groups matter|C|L|Wellbeing guard, not moral panic|E29
R079|dark patterns|Radesky et al. 2022, JAMA Network Open|content analysis|Manipulative design common in apps played by young children|C|L|Banned mechanics list|07
R080|children's privacy|UK ICO Age Appropriate Design Code 2020|regulation|15 standards: best interests, data minimisation, high privacy by default, no nudge techniques|D|L|Privacy defaults across product|10
R081|children's privacy|US COPPA (amended 2025)|regulation|Verifiable parental consent, data limits; amendments tighten retention and third parties|D|L|Guardian consent flows|10
R082|children's privacy|Egypt Personal Data Protection Law 151/2020|law|Sensitive data incl. children's data requires guardian consent and safeguards|D|L|Legal review before launch|10
R083|cognitive load|Sweller 1988; Paas & van Merriënboer reviews|theory|Working-memory limits; split attention and redundancy hurt|D|L|One goal per screen; band step limits|E01
R084|attention|Short-segment video studies (Guo, Kim & Rubin 2014, L@S)|log study|Engagement drops after ~6 minutes of video|C|L|Videos ≤ 90s for A/B, ≤ 3 min for C/D|04
R085|embodied|Novack & Goldin-Meadow 2015 gesture & learning|review|Gesture/action supports math learning|C|L|Drag/act manipulatives over watching|math
R086|Montessori|Randolph et al. 2023, Campbell Systematic Reviews|meta-analysis|Montessori education positive effects on academic and non-academic outcomes (moderate)|A|L|Self-correcting materials + free choice within structure|E30
R087|Montessori|Lillard et al. 2017, Frontiers in Psychology|lottery-based longitudinal|Montessori preschool gains in academics and executive function|B|L|Same|E30
R088|Singapore math|Ministry of Education Singapore CPA + TIMSS performance|system evidence|CPA and bar models core to high-performing system (correlational)|C|L|Bar-model primitive|math
R089|mastery math|Jerrim & Vignoles 2016 (EEF Mathematics Mastery)|RCT|Small positive effect (~+1 month) in primary|B|L|Mastery approach is fine but modest—don't oversell|math
R090|tutoring at scale|Nickow, Oreopoulos & Quan 2020 (NBER)|meta-analysis of RCTs|Tutoring pooled effect ≈ .37 SD; higher dosage better|A|L|Companion role is tutoring-like; dosage matters|E06
R091|chatbot tutors|Kestin et al. 2024/2025 (Harvard physics AI tutor)|RCT|Well-designed AI tutor beat active-learning class on learning in less time|B|L|Structured, pedagogy-constrained AI tutor|E17
R092|LLM safety kids|Llama Guard / LlamaFirewall docs (Meta)|tooling|Model-based input/output safety classification|D|Y|Moderation layer (license review)|E18
R093|hints|Price et al. 2017 data-driven hints in block programming (iSnap)|study|Automatic next-step hints help novices but can be over-used|B|L|Hint ladder with delay|E08
R094|debugging|Rich et al. 2019 debugging in elementary|study|Explicit debugging strategies teachable early|C|L|Bug hunt levels with Byte|code
R095|PCG puzzles|Butler, Andersen, Smith, Gulwani, Popović 2015 (grammar-based puzzle generation for education)|method|Constructive generation guarantees solvability cheaply and keeps learning goals|C|Y|Maze/puzzle generators|E14
R096|PCG puzzles|Template-based puzzle generator for BOTS (AIIDE)|method+eval|Generator kept expert learning goals and cut creation time >80%|C|Y|Template generators with expert constraints|E14
R097|item generation|Gierl & Haladyna 2013 Automatic Item Generation|book|Item models with constrained variables produce large valid item banks|D|L|Math generators as item models|E14
R098|distractors|Misconception-based distractors (e.g., Sadler 1998; Eedi diagnostic questions)|studies|Distractors built on misconceptions diagnose thinking|C|L|Every math MCQ distractor maps to a named misconception|E14
R099|feedback timing|Shute 2008, RER|review|Formative feedback: elaborated, specific, timely; immediate for novices|D|L|Immediate step feedback for A/B, delayed option for D|E10
R100|reflection|Di Stefano et al. 2014/2016 (HBS)|experiments|Reflecting on what was learned improved later performance|B|L|Nour reflection step after missions (choice-based for A)|04
R101|goal setting|Morisano et al. 2010, J. Applied Psychology|RCT (university)|Personal goal-setting improved academic performance|B|L|Weekly goal with Zein|life
R102|implementation intentions|Gollwitzer & Sheeran 2006, Adv. Exp. Social Psych.|meta-analysis|If-then plans d≈.65 on goal attainment|A|L|"When I…, I will…" planning activity|life
R103|sleep|Paruthi et al. 2016 AASM consensus|guidance|9-12 h sleep for 6-12 year-olds, 8-10 h for teens|D|L|No notifications after bedtime; wellbeing level|E29
R104|curiosity|Gruber, Gelman & Ranganath 2014, Neuron|experiment|Curiosity states enhance memory|B|L|Every mission opens with a question hook|04
R105|narrative|Story-based learning reviews (e.g., Dahlstrom 2014 PNAS)|review|Narratives aid comprehension and recall|C|L|Missions framed as story beats|04
R106|choice overload|Scheibehenne et al. 2010, J. Consumer Research|meta-analysis|Choice overload effect averages near zero but appears under complexity|A|L|Limit options by band, not dogmatically|E01
R107|streaks|Behavioral research on loss-aversion streak mechanics (industry analyses)|commentary|Streaks raise return rates but can create anxiety and cheating|C|L|Soft streaks with freezes; hidden for band A|07
R108|variable rewards|Variable-ratio reward schedules & loot boxes (Zendle & Cairns 2018, PLOS ONE)|correlational|Loot box spending linked to problem gambling in adolescents|C|L|No loot boxes, no random paid rewards|07
R109|autonomy support|Vansteenkiste et al. 2020 review|review|Autonomy-supportive environments improve engagement and wellbeing|C|L|Companion language: invite, don't command|08
R110|parents|Hill & Tyson 2009 meta; parental involvement|meta-analysis|Academic socialisation (expectations, linking school to future) matters more than homework help|A|L|Guardian report suggests conversations, not policing|E22
R111|accessibility|WCAG 2.2 (W3C 2023)|standard|Accessibility success criteria|D|L|A11y gates in definition of done|10
R112|dyslexia fonts|Wery & Diliberto 2017; Kuster et al. 2018|experiments|Dyslexia fonts do not improve reading speed/accuracy; spacing may help|B|L|Offer spacing/line-height, not special fonts as cure|E28
R113|speech recognition kids|Children's ASR accuracy gaps (e.g., Bhardwaj et al. 2022 review)|review|ASR much less accurate on child speech, esp. accents|C|L|Speech tasks never block progress; scored leniently or practice-only|eng
R114|reading tutor|Mostow et al. Project LISTEN Reading Tutor|studies|Automated listening reading tutor produced gains in comprehension|B|L|Read-aloud practice, opt-in, no audio retention|eng
R115|AI writing feedback|Automated writing evaluation meta-analyses (e.g., Fleckenstein et al. 2023)|meta-analysis|AWE feedback improves writing quality moderately|A|L|Rubric-based AI writing feedback, never grades mastery alone|eng,E17
R116|parasocial AI|Cambridge 2025 AI toys study; Oxford LiFT AI storybooks|studies|Children form relationships with AI; risks of misreading emotions and over-trust|C|Y|Companions say they are not human; no emotional dependence features|08
R117|ethics of persuasion|Common Sense / 5Rights Foundation reports (Disrupted Childhood 2018)|reports|Persuasive design harms children|C|L|Banned mechanics|07
R118|decision-making|Reyna & Farley 2006, Psychological Science in the Public Interest|review|Adolescent risk-taking reflects reward sensitivity & gist reasoning; gist-based training helps|D|L|Situations teach gist principles ("protect your future self")|E12
R119|scenario learning|Branching scenarios / case-based learning reviews (e.g., Kolodner 1997)|review|Case-based reasoning supports transfer when debriefed|C|L|Debrief step mandatory in situations|E12
R120|moral development|Kohlberg / Turiel domain theory; Killen & Smetana handbooks|theory|Children reason differently about moral, conventional, personal domains|D|L|Situations tagged by domain; age-appropriate dilemmas|E12
R121|portfolios|Assessment for learning (Black & Wiliam 1998, Assessment in Education)|review|Formative assessment raises achievement (often cited .4-.7)|A|L|Portfolio + feedback, not grades|E21
R122|certificates|Open Badges / evidence-based credentials literature|reports|Badges motivate when they carry evidence|C|L|Certificates link to evidence items|E21
R123|item analysis|Classical test theory p-value & discrimination; IRT basics|method|Detect bad items from response data|D|L|Item analytics engine|E23
R124|A/B ethics|Kizilcec & colleagues on experimentation in education|commentary|Online experiments need ethics review and equity checks|D|L|Experiments only on presentation, never withholding learning|E24
R125|voice|Kokoro-82M (Apache-2.0); Piper (now GPL-3)|tooling|Open TTS options vary by license|D|Y|Voice abstraction; avoid GPL in-process|E26
R126|Blockly|Blockly moved to Raspberry Pi Foundation (Oct 2025); v13 keyboard & screen-reader support|tooling|Accessible block coding is now possible|D|Y|Use Blockly v13+|code
R127|Scratch|Scratch editor monorepo AGPL-3.0|tooling|Cannot embed in closed product|D|Y|Reference only|13
R128|GeoGebra|GeoGebra license: non-commercial; commercial requires agreement|tooling|Not usable in paid product without license|D|Y|Use JSXGraph/MathLive instead|13
R129|Pyodide|Pyodide MPL-2.0|tooling|Python in browser usable in closed product (file-level copyleft)|D|Y|Python lab band D|code
R130|H5P|H5P PHP core GPL; h5p-standalone MIT|tooling|Standalone player usable; content licenses vary|D|Y|Optional interactive content player|13
R131|LLM-as-judge|EDUMATH 2025 (arXiv 2510.06965)|method+evaluation (11,000+ math word problems)|Tuned LLM judge reached agreement on par with human-expert inter-rater agreement after iterative alignment|B|Y|Judges must be calibrated against expert labels before use|ARS L2,P-46
R132|LLM-as-judge|Math question generation with lightweight LLMs (Springer 2025)|human vs automated evaluation|Agreement varies by skill: addition >90% approval, division ~30%; overall r=0.31|B|Y|Calibrate per domain and skill family, never one global number|ARS §3
R133|LLM-as-judge|IDEAlign 2025 (arXiv 2509.02855)|benchmark on educational data|LLM judge best automatic method but below experts; suited to triage|B|Y|Judge = triage + gates, not sole decision|ARS
R134|LLM-as-judge|Yue & Klein 2025 (UC Berkeley EECS-2025-121)|evaluation|Rubric-guided LLM grading correlated ~0.87 with expert graders|B|Y|Always judge with analytic rubric criterion by criterion|ARS L2
R135|LLM-as-judge|Verga et al. 2024 Replacing Judges with Juries (PoLL, arXiv 2404.18796)|evaluation|Panel of smaller judges from disjoint families correlates better with humans, less intra-model bias, ~7x cheaper|B|Y|3-judge panel from different families|ARS L2,P-47
R136|LLM-as-judge|ROPOLL critique (Amazon Science)|method|Plain averaging in juries is vulnerable to one biased judge; robust aggregation needed|C|Y|Median aggregation + veto on safety/correctness|ARS L2
R137|LLM-as-judge|Self-Preference Bias in LLM-as-a-Judge (arXiv 2410.21819)|evaluation|Models favour their own outputs|B|Y|Judge family ≠ writer family|ARS L2
R138|LLM-as-judge|Zheng et al. 2023/2024 (MT-Bench) + position-bias study (arXiv 2406.07791)|evaluation|Position and verbosity biases in LLM judges|B|Y|Shuffle options, strict length limits, criterion-level scoring|ARS L2
R139|simulated students|Lu & Wang 2024 Generative Students (NSF PAR)|study|LLM-simulated student profiles answered MCQs with r≈0.72 vs real students; flag weak items before data exists|B|Y|12 simulated learners per item|ARS L3,P-47
R140|simulated students|Scarlatos et al. 2025 SMART (EMNLP)|method|Ability-aligned simulated students + IRT predict item difficulty better than baselines|B|Y|Sim-based difficulty priors for Elo|ARS L3,E07
R141|difficulty estimation|Acquaye et al. 2026 (arXiv 2601.09953)|study|Text-only difficulty estimation correlates weakly with real difficulty|B|Y|Real difficulty only from children's data (L7)|ARS L7
R142|item generation|GPT-4o generated MCQ test vs human (IEEE 2025, IRT + learning analytics)|study|No significant difference in IRT discrimination/difficulty or student ratings|B|Y|Generated items can reach human quality when validated statistically|ARS
R143|item generation|RCT medical students AI vs student MCQs (PubMed 42304363)|RCT (n=258)|LLM-assisted writing ~4.2 vs 19.6 min/item; authors keep expert oversight|B|Y|Human oversight by sampling, not per item|ARS L6
R144|Arabic readability|Elmadani et al. 2025 BAREC (Findings of ACL 2025)|corpus|68K sentences, 19 levels from kindergarten, QWK ≈ 0.82; shared task 2025|B|Y|Automatic Arabic readability gate per band (check license)|ARS L1
R145|quality control|ISO 2859-1 acceptance sampling by attributes|standard|Lot sampling plans with normal/tightened/reduced switching rules|D|L|Batch acceptance sampling instead of reviewing every item|ARS L6,P-48
R146|self-correction|Huang et al. 2024, ICLR "LLMs Cannot Self-Correct Reasoning Yet"|evaluation|Intrinsic self-correction without external feedback fails and can degrade; external tools/models help|B|Y|Every review comes from a source external to the writer|ARS,Council
R147|tool critique|Gou et al. 2024, ICLR (CRITIC)|method|Verifying with tools (code interpreter, search) then revising consistently improves accuracy and toxicity|B|Y|Verifier uses solvers/interpreters/dictionaries|Council,P-51
R148|verification|Dhuliawala et al. 2023 Chain-of-Verification (Findings ACL 2024)|method|Plan verification questions and answer them independently to reduce hallucinations|B|Y|Verifier runs CoVe on factual claims|Council,P-51
R149|debate|Du et al. 2023 Multiagent debate (arXiv 2305.14325)|method|Multiple model instances debating over rounds improves factuality and reasoning|B|Y|One debate round on split critical checks|Council,P-51
R150|checklists|Lee et al. 2025 CheckEval (EMNLP 2025)|method+evaluation|Yes/no checklist evaluation strongly correlates with humans and raises inter-evaluator agreement, lower variance|B|Y|All LLM judging as yes/no checklists with evidence|Council,P-50
R151|checklists|Cook et al. 2024 TICK (NeurIPS 2024 listing)|method|Instruction-specific generated checklists raise agreement with humans (46.4%→52.2%) and improve generation via self-refinement with checklists|B|Y|Planner generates item-specific checks; Writer sees checklist before writing|Council,P-50
R152|simulation|Chernikova et al. 2020, Review of Educational Research 90(4)|meta-analysis (145 studies)|Simulation-based learning large positive effect on complex skills (g≈0.85); scaffolding helps; examples for low prior knowledge, reflection for high|A|Y|Every simulation has scaffolds chosen by prior knowledge|E33,P-54
R153|animation|Höffler & Leutner 2007, Learning and Instruction|meta-analysis (26 studies, 76 comparisons)|Animation vs static pictures d≈0.37; representational animations better than decorational|A|Y|Representational animation only|E33
R154|animation|Berney & Bétrancourt 2016, Computers & Education|meta-analysis (140 comparisons)|Updated advantage of animation g≈0.23|A|Y|Modest effect: animate only what must be learned|E33
R155|animation|Ploetzner et al. 2020 re-analysis (via Instructional Science 2021)|re-analysis|Animation considerably more effective when the specifics of the change must be learned|A|Y|Animate the learnable change, add step control|E33
R156|assessment|Shute (stealth assessment) + Mislevy ECD (various, FSU)|framework+studies|Evidence-centered design links observable actions to competencies; systematic review of 60 studies mostly shows convergent validity|B|Y|Evidence models in every simulation|E33,P-57
R157|assessment|Mislevy, Steinberg & Almond 2003, Measurement (ECD)|framework|Competency, evidence and task models|D|L|Mission/simulation schemas carry ECD models|P-57
R158|transfer|Bassok & Holyoak 1989, JEP:LMC|experiments|Surface differences block transfer between isomorphic problems|B|Y|Train on varied surfaces; variants per mission family|P-56
R159|assessment|Worked-example research on isomorphic test problems (e.g., van Gog et al.)|experiments|Solving isomorphic problems is the most relevant test of learned procedures|B|Y|Mastery requires success on an unseen variant|E04,P-56
R160|voice|Jain et al. 2023, Kid-Whisper (arXiv 2309.07927)|experiment|Fine-tuning Whisper on MyST child speech cut WER 13.93%->9.11% (Small) and 13.23%->8.61% (Medium)|B|Y|Child ASR needs child-specific tuning; never grade free speech|E34,P-61
R161|voice|Alkadri, Desouki & Al Jallad 2025, Arabic Little STT (arXiv 2510.23319)|dataset+benchmark|Whisper Large-v3 WER 66% on Arabic child speech (ages ~6-12) vs <20% on adult Arabic|B|Y|Child voice input is optional, constrained, practice-only|E34,P-61
R162|voice|Craig & Schroeder 2017 (Computers & Education 114); 2019 (JECR 57(6))|experiments|Modern TTS ≈ human voice for learning and credibility; both beat old TTS; human voice raised persona ratings only|B|Y|High-quality TTS is enough; invest in character design and emotion|E34,P-58
R163|voice|Xu et al. 2022, Child Development; Xu et al. 2020, Computers & Education|RCTs|Conversational agent dialogue during stories improved comprehension comparably to adult partners via engagement|A|Y|Voiced dialogic questions (PEER) by companions during stories|E30.12,E34
R164|voice|Mostow et al., Project LISTEN Reading Tutor (CMU) evaluations|controlled studies|Gains in word identification/fluency in some comparisons; comprehension results mixed|B|Y|read_aloud is English practice with encouraging feedback only|E34,P-61
R165|voice|Cohere Labs 2026, Cohere Transcribe Arabic (Apache-2.0)|model card+leaderboard|Lowest average WER (25.87) among open models on the HF Arabic ASR leaderboard; internal Egyptian ≈19 (vendor-reported)|C|Y|Factory back-transcription QA of synthetic Arabic speech|P-58
R166|voice|Radesky, Bragg & Hiniker (UW) social-AI risk framework; studies on child anthropomorphism of voice assistants|framework+review|Anthropomorphic cues raise trust/closeness; transparency reduces over-trust; limit engagement-maximising design|B|Y|Companions disclose they are computer characters; banned attachment lines|E16,E34
R167|voice|UCL critical examination of feedback in early reading games; serious-game sound design papers|content analysis+reviews|Reward sounds improve experience/flow; no strong causal evidence for learning; task-linked rewards preferred|C|Y|SFX explain the event, short, varied, never jackpot-style|E34,P-60
R168|privacy|FTC COPPA Rule amendments (Jan 2025) audio-file exception; FTC 2017 policy statement|regulation|Child voice may be collected without prior consent only to answer the request, no other PI, deleted immediately; no profiling or voice ID|A|Y|No storage, no voiceprints, no training on child audio|E34,P-61
R169|privacy|Egypt Law 151/2020 + Executive Regulations (Decree 816/2025); fully enforceable 1 Nov 2026 (law-firm summaries)|regulation|Children's data always sensitive; guardian consent; limits on child profiling/tracking|B|L|Mic off by default; guardian consent; lawyer review (D17)|E34,E35,P-61
R170|motivation|Ryan & Deci, Self-Determination Theory (autonomy, competence, relatedness)|theory+meta-analyses|Need satisfaction predicts intrinsic motivation and persistence|A|L|Choice, visible competence, relatedness via companions and co-play|P-68
R171|family|Joint media engagement research (Takeuchi & Stevens 2011, Joan Ganz Cooney Center)|report+studies|Co-engagement with parents deepens learning from media|B|L|Optional weekly play-with-your-parent missions|P-68
R172|security|OWASP ASVS 4.0 (authentication, session, secrets) and NIST SP 800-63B (MFA)|standards|Admin interfaces need MFA, step-up auth, secrets never exposed, full audit|A|L|E35 RBAC, TOTP 2FA, write-only vault, audit|P-63
`;
const cols = ['id','area','citation','type','key_finding','evidence_grade','verified','design_implication','used_in'];
const esc = (v) => /[",\n]/.test(v) ? `"${v.replace(/"/g,'""')}"` : v;
const lines = R.trim().split('\n').map(l => { const p = l.split('|'); if (p.length !== cols.length) throw new Error('bad row: ' + l); return p.map(s => esc(s.trim())).join(','); });
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'research_index.csv'), '﻿' + cols.join(',') + '\n' + lines.join('\n') + '\n');
console.log('rows', lines.length);
