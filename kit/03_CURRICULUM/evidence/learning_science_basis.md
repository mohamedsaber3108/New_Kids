# Learning-science basis for USAM Kids missions

> **ملخص بالعربية:** هذا الملف يربط كل قاعدة في تصميم المهمات بمصدر علمي حقيقي يمكن التحقق منه. لكل مبدأ: الادعاء، والمصادر، وقوة الدليل وحدوده، ثم القاعدة الرقمية لكل فئة (A–D)، والمحرك الذي يطبقها. النسخة الآلية في `mission_design_rules.json`.

**Status:** planning deliverable, 2026-12-09. Machine-readable twin: `mission_design_rules.json` (rule ids MDR-xx). Source ids `Sxx` are local to this folder. Where an older kit id exists in `02_RESEARCH/research_index.csv`, it is shown as (=Rxxx).

## 0. How this review was done (search boundaries)

```text
RESEARCH QUESTION: For children aged 7-15 learning in a self-paced app (Arabic-first, Egypt),
which instructional design rules have evidence of improving learning or wellbeing,
how strong is it, and what numeric parameters can be defended?
========================================
Sources searched:   Web search (Dec 2026) of publisher/DOI pages, PubMed, ERIC records, university
                    repositories (ORA Oxford, UCL Discovery, Durham DRO), EEF, OECD, UNESCO,
                    Council of Europe. Each citation below was checked or is a landmark work
                    with a stable DOI. Anything I could not confirm was left out or marked "unverified".
Search terms:       principle name + "meta-analysis" / "systematic review" / "children" / "classroom";
                    author + year + venue for citation checks.
Date range:         landmark works from 1959 onward; preference for meta-analyses and RCTs from 2000-2025.
Inclusion:          peer-reviewed meta-analyses, large RCTs, government or intergovernmental frameworks,
                    and authoritative guidance (EEF, AAP, CASEL, OECD, UNESCO).
Exclusion:          vendor white papers, single small lab studies (unless they are a classic),
                    blogs, and any claim whose primary source could not be found.
Language:           English sources. The Arabic-language literature on Arabic literacy was NOT searched.
                    This is a known gap (see section 30).
```

**Evidence grades used:**
- **A:** multiple meta-analyses or large RCTs that agree.
- **B:** one meta-analysis, or several consistent RCTs or quasi-experiments.
- **C:** a few studies, observational evidence, or mostly lab studies with adults.
- **D:** a framework, a consensus or expert guidance, or theory, with no outcome evidence.

**Parameter basis:**
- **evidence:** the number comes from the cited research.
- **design default:** the number is a reasoned engineering choice that the research permits but does not fix. Tune it with E24 experiments and E23 item analytics.

> Effect sizes come mostly from school settings, not self-paced apps for children. Lab effects (often with university students) usually shrink in classrooms and shrink again in apps. Nothing below guarantees a learning gain. Each rule is a bet with good odds, and E23/E24 should check it.

---

## 1. Retrieval practice (the testing effect)

**Claim.** Recalling information from memory strengthens long-term retention more than re-reading or re-watching. This holds in real classrooms too.

**Sources**
- S01 Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. *Psychological Science*, 17(3), 249–255. doi:10.1111/j.1467-9280.2006.01693.x (=R012)
- S02 Adesope, O. O., Trevisan, D. A., & Sundararajan, N. (2017). Rethinking the use of tests: A meta-analysis of practice testing. *Review of Educational Research*, 87(3), 659–701. doi:10.3102/0034654316689306 (=R011)
- S03 Rowland, C. A. (2014). The effect of testing versus restudy on retention: A meta-analytic review of the testing effect. *Psychological Bulletin*, 140(6), 1432–1463. doi:10.1037/a0037559
- S04 Agarwal, P. K., Nunes, L. D., & Blunt, J. R. (2021). Retrieval practice consistently benefits student learning: A systematic review of applied research in schools and classrooms. *Educational Psychology Review*, 33, 1409–1453. doi:10.1007/s10648-021-09595-9
- S05 Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques. *Psychological Science in the Public Interest*, 14(1), 4–58. doi:10.1177/1529100612453266

**Strength: A.**
- Adesope 2017 reports g ≈ 0.61 overall. The effect is smaller against restudy than against no-activity controls.
- Rowland 2014 reports g ≈ 0.50 against restudy.
- Dunlosky 2013 rates practice testing "high utility".
- Agarwal 2021 found benefits across ages and subjects in classroom studies, including primary and middle school.

**Caveats:**
- Benefits depend on retrieval succeeding, or on feedback following it.
- High-stakes or anxious testing can undo the benefit.
- Most studies test facts and concepts. Evidence for complex skills is thinner.

**USAM rules**
- **MDR-01 Session-opening retrieval.** Each session starts with retrieval of due items (E05) before any new content.
  - Count by band: A 2, B 3, C 3, D 4 items. *(design default)*
  - These items never cost stars or progress (low stakes).
  - Over a level, at least 25% of scored items are retrieval of earlier content. *(design default)*
  - Enforced by: E06 picks, E05 supplies the due list, E10 sequences.
- **MDR-02 Recall over recognition.** Once a skill is "learned" (not yet mastered), its retrieval items move from recognition (pick) toward production (type, build, say, order).
  - Share of production items by band: A 0%, B ≥33%, C ≥50%, D ≥60%. *(design default; the direction is evidence: S02 and S05 favour recall formats)*
  - Every retrieval item gets feedback (see §6).
  - Enforced by: E11 (activity kind), E14 (variant generation), E15 (rejects a review set that breaks the mix).

## 2. Spacing (distributed practice)

**Claim.** The same practice time spread over sessions beats massed practice. The best gap grows with how long the learner needs to remember.

**Sources**
- S06 Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. *Psychological Bulletin*, 132(3), 354–380. doi:10.1037/0033-2909.132.3.354 (=R013)
- S07 Cepeda, N. J., Vul, E., Rohrer, D., Wixted, J. T., & Pashler, H. (2008). Spacing effects in learning: A temporal ridgeline of optimal retention. *Psychological Science*, 19(11), 1095–1102. doi:10.1111/j.1467-9280.2008.02209.x
- S120 Kang, S. H. K. (2016). Spaced repetition promotes efficient and effective learning: Policy implications for instruction. *Policy Insights from the Behavioral and Brain Sciences*, 3(1), 12–19. doi:10.1177/2372732215624708
- S08 Ye, J., Su, J., & Cao, Y. (2022). A stochastic shortest path algorithm for optimizing spaced repetition scheduling. *Proc. KDD 2022*. doi:10.1145/3534678.3539081 (FSRS origin, =R014)

**Strength: A** for the spacing effect itself.
- Optimal gap: Cepeda 2008 found it is a *fraction* of the retention interval. The fraction is roughly 10–30% for intervals of weeks and falls to about 5–10% at one year.
- Scheduler: **C**. FSRS fits large adult flashcard logs. It has not been validated on children or on skills (as opposed to facts).

**Caveats:**
- Most spacing studies use verbal material.
- For procedural and maths skills, evidence comes mainly from Rohrer and colleagues (see §3).

**USAM rules**
- **MDR-03 Spacing.**
  - No skill counts as mastered from one session. This is the existing rule: two sessions at least 24 h apart.
  - After first learning, the first review is due ≥1 day later.
  - The FSRS desired retention is 0.90 for every band. *(design default; FSRS convention)*
  - Interval caps: A 30 d, B 45 d, C 60 d, D 90 d. *(design default; young learners and school terms; the cap keeps mastered skills alive across a year)*
  - Enforced by: E05, E04.
- **MDR-03b Cross-level revisits.** Key concepts flagged `revisit:true` in `skills.json` come back as review inside later levels' missions at least 3 times, spread over at least 8 weeks.
  - This applies to financial-literacy concepts in particular (see §20: the effects decay).
  - Enforced by: E05, E06. *(design default)*

## 3. Interleaving

**Claim.** Mixing problem types makes learners choose the method, not just run it. This helps with *confusable* categories and problem types.

**Sources**
- S09 Rohrer, D., Dedrick, R. F., Hartwig, M. K., & Cheung, C.-N. (2020). A randomized controlled trial of interleaved mathematics practice. *Journal of Educational Psychology*, 112(1), 40–52. doi:10.1037/edu0000367 (=R016)
- S10 Brunmair, M., & Richter, T. (2019). Similarity matters: A meta-analysis of interleaved learning and its moderators. *Psychological Bulletin*, 145(11), 1029–1052. doi:10.1037/bul0000209

**Strength: B.**
- Rohrer 2020 was a 7th-grade RCT across 54 classes. It found a large benefit on a delayed, unannounced test (d ≈ 0.83).
- Brunmair & Richter 2019 found g ≈ 0.42 overall. The benefit is largest for similar-looking categories. **The effect is near zero or negative for word lists and expository text.**

**Caveats:**
- Learners and teachers *feel* interleaving is harder and rate it as less effective (a desirable difficulty).
- Watch completion rates.

**USAM rules**
- **MDR-04 Interleaving.**
  - When it applies: only after ≥2 related skills in a domain reach "learned". This is E30.4. Never in the Learn step of a new skill, and never for vocabulary-list or reading-text practice.
  - Mixed review sets draw from ≥3 skills.
  - No more than 2 consecutive items from the same skill.
  - Interleaved share of review items: A 30%, B 50%, C 60%, D 60%. *(design default)*
  - Targets: maths procedures (MDR-18), code constructs, grammar forms, AI concept pairs (feature/label, train/test).
  - Enforced by: E30.4, E06, E14.

## 4. Worked examples, fading, and the expertise-reversal effect

**Claim.** Novices learn procedures faster by studying worked examples than by solving problems unaided. Support should fade as competence grows. For more expert learners, examples become redundant and can hurt (expertise reversal).

**Sources**
- S12 Sweller, J., van Merriënboer, J. J. G., & Paas, F. (2019). Cognitive architecture and instructional design: 20 years later. *Educational Psychology Review*, 31, 261–292. doi:10.1007/s10648-019-09465-5 (=R022)
- S13 Renkl, A., & Atkinson, R. K. (2003). Structuring the transition from example study to problem solving in cognitive skill acquisition: A cognitive load perspective. *Educational Psychologist*, 38(1), 15–22. doi:10.1207/S15326985EP3801_3
- S14 Kalyuga, S., Ayres, P., Chandler, P., & Sweller, J. (2003). The expertise reversal effect. *Educational Psychologist*, 38(1), 23–31. doi:10.1207/S15326985EP3801_4
- S15 Barbieri, C. A., Miller-Cotto, D., Clerjuste, S. N., & Chawla, K. (2023). A meta-analysis of the worked examples effect on mathematics performance. *Educational Psychology Review*. doi:10.1007/s10648-023-09745-1
- S118 Sinha, T., & Kapur, M. (2021). When problem solving followed by instruction works: Evidence for productive failure. *Review of Educational Research*, 91(5), 761–798. doi:10.3102/00346543211019105 (=R021)

**Strength: A/B.**
- Barbieri 2023 found g ≈ 0.48 in maths, mostly in middle and high school algebra and geometry. Correct examples did better than incorrect-only or mixed examples.
- **Surprise:** adding self-explanation prompts to worked examples *reduced* the effect in that meta-analysis.
- Fading (Renkl & Atkinson) has B-level support.
- Productive failure (Sinha & Kapur 2021) helps *conceptual* knowledge when implemented faithfully. The evidence comes mostly from secondary school.

**USAM rules**
- **MDR-05 Example-to-problem fading** for every new *procedural* skill. Fading is *backward* (S13): the last step is blanked first.

  | Band | Fading stages | Count |
  |---|---|---|
  | A | full → full → fade-1 → fade-2 → solo | 5 |
  | B | full → fade-1 → fade-2 → solo | 4 |
  | C | full → fade-1 → solo | 3 |
  | D | full (skippable) → solo | 2 |

  - Each "full" example is paired with a similar problem (example-problem pair).
  - Only correct examples go in the Learn step. "Find the bug" examples come later (Challenge step, or `debug_fix` in code).
  - *(Stage counts are a design default. Backward fading and pairing are evidence.)*
  - Enforced by: E30.1, E10, E14.
- **MDR-05b Expertise reversal.** Skip the worked-example stages when either of these holds:
  - the learner's BKT p(L) ≥ 0.60 for the skill, or
  - the first 2 items are correct on the first try without hints.

  The learner jumps straight to solo or Challenge. *(threshold is a design default)* Enforced by: E04, E30.1.
- **MDR-06 Productive failure only in C/D**, and only for *conceptual* skills tagged `pf_ok`.
  - 2 solution attempts at most.
  - Then consolidation that compares the learner's attempts with the canonical solution.
  - Never in A/B.
  - Enforced by: E30.2.

## 5. Cognitive load theory (CLT) and working memory

**Claim.** Working memory holds only a few new interacting elements at once, and it grows through childhood. Design should cut extraneous load (split attention, redundancy, decoration) and control intrinsic load (the number of new interacting elements).

**Sources**
- S11 Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. *Cognitive Science*, 12(2), 257–285. doi:10.1207/s15516709cog1202_4 (=R083)
- S16 Cowan, N. (2001). The magical number 4 in short-term memory: A reconsideration of mental storage capacity. *Behavioral and Brain Sciences*, 24(1), 87–114. doi:10.1017/S0140525X01003922
- S17 Gathercole, S. E., Pickering, S. J., Ambridge, B., & Wearing, H. (2004). The structure of working memory from 4 to 15 years of age. *Developmental Psychology*, 40(2), 177–190. doi:10.1037/0012-1649.40.2.177
- S18 de Jong, T. (2010). Cognitive load theory, educational research, and instructional design: Some food for thought. *Instructional Science*, 38, 105–134. doi:10.1007/s11251-009-9110-0
- S112 Center on the Developing Child at Harvard University (2011). *Building the Brain's "Air Traffic Control" System: How Early Experiences Shape the Development of Executive Function* (Working Paper No. 11). https://developingchild.harvard.edu

**Strength:**
- **A** that working-memory capacity is limited and develops with age (S16, S17).
- **B** for the CLT design effects.
- **D** for any exact per-age element count. CLT is criticised for its load measures (S18), and no study gives "N elements per screen at age X".

**Correction to the kit.** `01_MASTER_BLUEPRINT.md` §4.2 states "D: 5–7 elements" and cites Gathercole 2004. Cowan 2001 puts adult capacity at about 4 chunks, and Gathercole shows children's capacity is lower and rising. Treat **new interacting elements** as no more than 4 even in band D. More *familiar* elements may be on screen.

**USAM rules**
- **MDR-07 New-element budget per step** (new concepts, symbols, or rules the learner must hold together):
  - Budget: A 2, B 3, C 4, D 4.
  - One new concept per step.
  - Visible interactive targets per step ≤ max_choices + 2 (A 5, B 6, C 7, D 8).
  - *(design default inside evidence-based limits)*
  - Enforced by: E15 (validator counts tagged `new_elements` per step), E01.
- **MDR-07b No split attention.**
  - Labels sit next to the thing they label. Inside a single step, the learner never needs information from another screen.
  - Decorative animation stays off during explanation steps.
  - Enforced by: E15 lint, E01.

## 6. Multimedia learning principles (Mayer)

**Claim.** People learn more from words plus pictures than from words alone, when the design follows evidence-based principles:
- coherence: cut extras
- signalling
- redundancy: don't add on-screen text that duplicates narration over a graphic
- spatial and temporal contiguity
- segmenting
- pre-training
- modality
- personalisation: conversational style
- voice
- embodiment

**Sources**
- S19 Mayer, R. E. (2021). *Multimedia Learning* (3rd ed.). Cambridge University Press. doi:10.1017/9781316941355 (=R023)
- S20 Noetel, M., Griffith, S., Delaney, O., Harris, N. R., Sanders, T., Parker, P., del Pozo Cruz, B., & Lonsdale, C. (2022). Multimedia design for learning: An overview of reviews with meta-meta-analysis. *Review of Educational Research*, 92(3), 413–454. doi:10.3102/00346543211052329
- S21 Guo, P. J., Kim, J., & Rubin, R. (2014). How video production affects student engagement: An empirical study of MOOC videos. *Proc. ACM Learning@Scale*. doi:10.1145/2556325.2566239 (=R084)

**Strength: A/B.**
- Noetel 2022 pooled 29 reviews covering 1,189 studies. Eleven principles had significant positive effects. Design mattered more for complex material and system-paced media.
- **Caveat:** most of Mayer's experiments are short lab studies with university students.
- Redundancy has known boundary conditions: captions *help* second-language video (the largest effect in Noetel 2022), and on-screen text helps when there is no graphic.
- Guo 2014 is observational, with adult MOOC learners: engagement fell after about 6 minutes.

**USAM rules**
- **MDR-08 Segmenting and pacing.**
  - Every explanation is learner-paced: a "next" control, never an auto-advance timer for A/B.
  - Narrated explanation segments are at most A 45 s, B 60 s, C 90 s, D 120 s.
  - Any continuous video is at most 3 min for A/B and 6 min for C/D (S21).
  - *(design default; segmenting is evidence)*
  - Enforced by: E10, E33, E15.
- **MDR-09 Narration plus graphics; text minimal while narrating.**
  - During a narrated animation or diagram, on-screen text is limited to labels: A ≤3 words, B ≤5, C/D ≤7.
  - No background music under narration (coherence).
  - The element being talked about is highlighted (signalling).
  - Second-person, conversational scripts (personalisation).
  - Natural, human-sounding voice (voice principle; E26).
  - **Exceptions:**
    - Reading-practice activities show full text with word highlighting synced to the audio. This is a reading task, not an explanation.
    - English videos for L2 learners show **English captions** (S20 boundary condition).
  - Enforced by: E01, E26, E33, E15.
- **MDR-09b Pre-training.** Before a complex simulation (E33), give a ≤30 s "meet the parts" step that names its components. Enforced by: E10, E33.

## 7. Rosenshine's Principles of Instruction

**Claim.** Ten research-based principles of effective explicit instruction:
- daily review
- small steps
- many questions
- models
- guided practice
- check for understanding
- high success rate
- scaffolds
- independent practice
- weekly and monthly review

**Source**
- S22 Rosenshine, B. (2012). Principles of instruction: Research-based strategies that all teachers should know. *American Educator*, 36(1), 12–19, 39. https://www.aft.org/ae/spring2012/rosenshine

**Strength: B/D.** It is a narrative synthesis of process-product, cognitive-science, and cognitive-support research, not a meta-analysis. Its overlap with S01–S15 is the point: it converges with them.

Rosenshine's "high success rate" of about 80% during guided practice matches adaptive-system practice:
- S113 Klinkenberg, S., Straatemeier, M., & van der Maas, H. L. J. (2011). Computer adaptive practice of maths ability using a new item response model for on-the-fly ability and difficulty estimation. *Computers & Education*, 57(2), 1813–1824. doi:10.1016/j.compedu.2011.02.003 (Math Garden, =R045)
- S114 Pelánek, R. (2016). Applications of the Elo rating system in adaptive educational systems. *Computers & Education*, 98, 169–179. doi:10.1016/j.compedu.2016.03.017 (=R046)
- S115 Wilson, R. C., Shenhav, A., Straccia, M., & Cohen, J. D. (2019). The eighty five percent rule for optimal learning. *Nature Communications*, 10, 4646. doi:10.1038/s41467-019-12552-4. This is a theoretical, machine-learning result, so its grade for children is C.

**USAM rules**
- **MDR-10 Small steps plus checks.** After every 1–2 presentation or modelling steps, a scored check-for-understanding item follows. Enforced by: E10, E15.
- **MDR-11 Target success rate.** E07 picks generated items so the predicted first-attempt success is:
  - Practice: A 0.80, B 0.80, C 0.75, D 0.75.
  - Challenge items: 0.60–0.70.
  - If a learner's rolling success over the last 10 items falls below 0.60, E06 inserts a re-teach or easier item.
  - *(design default inside the evidence range 0.75–0.85)*
  - Enforced by: E07, E06.

## 8. Formative assessment and feedback

**Claim.** Frequent assessment *used to adjust teaching*, together with feedback about the task, the process, and self-regulation, improves learning. Feedback aimed at the self ("you're clever") does not, and a sizeable minority of feedback interventions make things worse.

**Sources**
- S23 Black, P., & Wiliam, D. (1998). Assessment and classroom learning. *Assessment in Education: Principles, Policy & Practice*, 5(1), 7–74. doi:10.1080/0969595980050102 (=R121)
- S24 Kingston, N., & Nash, B. (2011). Formative assessment: A meta-analysis and a call for research. *Educational Measurement: Issues and Practice*, 30(4), 28–37. doi:10.1111/j.1745-3992.2011.00220.x
- S25 Bennett, R. E. (2011). Formative assessment: A critical review. *Assessment in Education*, 18(1), 5–25. doi:10.1080/0969594X.2010.513678
- S26 Hattie, J., & Timperley, H. (2007). The power of feedback. *Review of Educational Research*, 77(1), 81–112. doi:10.3102/003465430298487
- S27 Wisniewski, B., Zierer, K., & Hattie, J. (2020). The power of feedback revisited: A meta-analysis of educational feedback research. *Frontiers in Psychology*, 10, 3087. doi:10.3389/fpsyg.2019.03087 (=R017)
- S28 Kluger, A. N., & DeNisi, A. (1996). The effects of feedback interventions on performance. *Psychological Bulletin*, 119(2), 254–284. doi:10.1037/0033-2909.119.2.254 (=R018)
- S29 Shute, V. J. (2008). Focus on formative feedback. *Review of Educational Research*, 78(1), 153–189. doi:10.3102/0034654307313795 (=R099)
- S30 Kamins, M. L., & Dweck, C. S. (1999). Person versus process praise and criticism: Implications for contingent self-worth and coping. *Developmental Psychology*, 35(3), 835–847. doi:10.1037/0012-1649.35.3.835

**Strength: A that feedback matters. Contested on how much.**
- Black & Wiliam's often-quoted 0.4–0.7 SD came from a narrative review.
- Kingston & Nash 2011 found a much smaller weighted mean, about 0.20.
- Bennett 2011 argues the large figures are not supported.
- Wisniewski 2020 found d ≈ 0.48, with very high heterogeneity. Feedback about task, process, and self-regulation beat praise, rewards, and punishment.
- Kluger & DeNisi found roughly a third of feedback interventions *reduced* performance.

**Honest summary:** the direction is well established, but the size is not. Self-level praise is the most consistently ineffective form.

**USAM rules**
- **MDR-12 Feedback timing.**
  - Practice items (all bands): immediate correctness feedback.
  - After the first error: elaborated feedback, meaning *why* plus a *next step*, not just the right answer (S29: immediate, elaborated feedback for novices and procedures).
  - Challenge items in C/D and level projects: feedback after the whole attempt is submitted (delayed). The exception is a safety stop if the learner has made the same error 3 times.
  - Enforced by: E10, E08.
- **MDR-13 Feedback content.**
  - Every feedback string is tagged task, process, or self-regulation.
  - Self-level ability praise ("you're a genius", "you're smart") is banned in all character lines (E16) and generated text (E15 lint list).
  - Praise names the strategy or effort used (S30).
  - Wrong-answer feedback never shames: no buzzer for A/B, a neutral tone in every band.
  - Enforced by: E15, E16, E26.

## 9. Mastery learning, knowledge tracing, and tutoring

**Claim.**
- **Mastery learning:** learners move on only after showing mastery, with corrective instruction when they fall short. This raises achievement.
- **Bayesian Knowledge Tracing (BKT):** estimates mastery from response sequences.
- **Step-based intelligent tutoring systems:** come close to human tutoring.

**Sources**
- S31a Bloom, B. S. (1968). Learning for mastery. *Evaluation Comment*, 1(2). UCLA CSEIP.
- S31b Bloom, B. S. (1984). The 2 sigma problem: The search for methods of group instruction as effective as one-to-one tutoring. *Educational Researcher*, 13(6), 4–16. doi:10.3102/0013189X013006004 (=R009)
- S32 Kulik, C.-L. C., Kulik, J. A., & Bangert-Drowns, R. L. (1990). Effectiveness of mastery learning programs: A meta-analysis. *Review of Educational Research*, 60(2), 265–299. doi:10.3102/00346543060002265 (=R010)
- S33 Slavin, R. E. (1987). Mastery learning reconsidered. *Review of Educational Research*, 57(2), 175–213. doi:10.3102/00346543057002175
- S34 Corbett, A. T., & Anderson, J. R. (1994). Knowledge tracing: Modeling the acquisition of procedural knowledge. *User Modeling and User-Adapted Interaction*, 4, 253–278. doi:10.1007/BF01099821. The kit's R047 says "1995"; the volume is dated 1994/95.
- S35 Baker, R. S. J. d., Corbett, A. T., & Aleven, V. (2008). More accurate student modeling through contextual estimation of slip and guess probabilities in Bayesian knowledge tracing. *Intelligent Tutoring Systems (ITS 2008)*, LNCS 5091, 406–415. doi:10.1007/978-3-540-69132-7_44
- S36 Pelánek, R. (2017). Bayesian knowledge tracing, logistic models, and beyond: An overview of learner modeling techniques. *User Modeling and User-Adapted Interaction*, 27, 313–350. doi:10.1007/s11257-017-9193-2
- S37 VanLehn, K. (2011). The relative effectiveness of human tutoring, intelligent tutoring systems, and other tutoring systems. *Educational Psychologist*, 46(4), 197–221. doi:10.1080/00461520.2011.611369 (=R007)
- S119 Kulik, J. A., & Fletcher, J. D. (2016). Effectiveness of intelligent tutoring systems: A meta-analytic review. *Review of Educational Research*, 86(1), 42–78. doi:10.3102/0034654315581420 (=R008)

**Strength: B.**
- Kulik 1990 found about 0.5 SD for mastery programmes.
- **Contested:** Slavin 1987 found much smaller effects on standardised (non-experimenter) tests and over longer durations.
- Bloom's "2 sigma" has not been reproduced at that size. Treat it as an aspiration, not a forecast.
- VanLehn 2011 found step-based ITS d ≈ 0.76 against no tutoring, close to human tutoring at d ≈ 0.79.
- BKT is a measurement model. Its parameters can be degenerate (S35, S36).

**USAM rules**
- **MDR-14 Mastery evidence rule.** This is the existing rule in `skills.json`, kept as is. A skill is mastered when all of these hold:
  - BKT p(L) ≥ 0.95
  - ≥3 independent correct responses across ≥2 activity kinds
  - ≥2 sessions at least 24 h apart
  - ≥1 success on an unseen variant

  Responses that used hints are not "independent". Enforced by: E04.
- **MDR-15 BKT parameter guards.**
  - P(guess) ≤ min(0.30, 1/max_choices) for selection items.
  - P(slip) ≤ 0.10.
  - P(L0) comes from placement and is clamped to 0.05–0.40.
  - P(T) is fitted from data and clamped to 0.02–0.30.
  - Any fitted skill that breaks these bounds, or shows "mastery falls after a correct answer", is flagged in E23.
  - *(guard values are a design default; the need for guards is evidence: S35, S36)*
  - Enforced by: E04, E23.
- **MDR-16 Correctives, not repetition.** After a failed mastery gate or two failed Challenge attempts, the next attempt must differ:
  - a different activity kind,
  - a re-teach with a different representation (e.g., the CRA stage below), and
  - a new variant, never the same item.

  This is Bloom's correctives. Level gate E30.13 is unchanged: 2 of 3 skills mastered, or a passed project. Enforced by: E06, E30.13, E14.

## 10. Hints, help-seeking, and gaming the system

**Sources**
- S116 Aleven, V., Roll, I., McLaren, B. M., & Koedinger, K. R. (2016). Help helps, but only so much: Research on help seeking with intelligent tutoring systems. *International Journal of Artificial Intelligence in Education*, 26, 205–223. doi:10.1007/s40593-015-0089-1 (=R050)
- S117 Baker, R. S., Corbett, A. T., Koedinger, K. R., & Wagner, A. Z. (2004). Off-task behavior in the cognitive tutor classroom: When students "game the system". *Proc. CHI 2004*, 383–390. doi:10.1145/985692.985741 (=R049)

**Strength: B.**
- Learners overuse bottom-out hints and underuse useful ones.
- Gaming (rapid guessing, hint abuse) is common and is linked to lower learning.

**USAM rules**
- **MDR-17 Hint ladder.** Four rungs:
  1. attention cue
  2. strategy hint
  3. worked step
  4. bottom-out answer with an explanation

  - Rung 1 is offered after: A 10 s, B 15 s, C 20 s, D 30 s of inactivity, or after a wrong attempt.
  - Rungs 2–4 each need a further click, at least 5 s apart.
  - Any hint makes the response non-independent for MDR-14.
  - *(times are a design default)*
  - Enforced by: E08.
- **MDR-17b Gaming detection.** Answers faster than the item's 5th-percentile response time, 3 or more times in a row, or reaching the bottom-out hint on more than 50% of items in a session, trigger:
  - lower evidence weight, and
  - an "explain it to me" (`choose_with_reason`) item next.

  No punishment and no shaming message. *(design default)* Enforced by: E09.

## 11. Self-explanation

**Source**
- S45 Bisra, K., Liu, Q., Nesbit, J. C., Salimi, F., & Winne, P. H. (2018). Inducing self-explanation: A meta-analysis. *Educational Psychology Review*, 30, 703–725. doi:10.1007/s10648-018-9434-x (=R019)

**Strength: A/B** (g ≈ 0.55). **But** see S15: stacking self-explanation prompts onto worked examples reduced the worked-example benefit in maths.

**USAM rule**
- **MDR-18x Self-explanation dose.**
  - One self-explanation prompt per mission, placed *after* the worked-example or solo stage, not on every example step.
  - Format: A uses `choose_with_reason` (pick the reason among 3); B–D may use a sentence stem.
  - Enforced by: E11, E15.

## 12. Growth mindset (honest reading of the evidence)

**Claim tested.** Teaching children that ability can grow raises achievement.

**Sources**
- S38 Sisk, V. F., Burgoyne, A. P., Sun, J., Butler, J. L., & Macnamara, B. N. (2018). To what extent and under which circumstances are growth mind-sets important to academic achievement? Two meta-analyses. *Psychological Science*, 29(4), 549–571. doi:10.1177/0956797617739704 (=R060)
- S39 Yeager, D. S., et al. (2019). A national experiment reveals where a growth mindset improves achievement. *Nature*, 573, 364–369. doi:10.1038/s41586-019-1466-y (=R061)
- S40 Macnamara, B. N., & Burgoyne, A. P. (2023). Do growth mindset interventions impact students' academic achievement? A systematic review and meta-analysis with recommendations for best practices. *Psychological Bulletin*, 149(3–4), 133–173. doi:10.1037/bul0000352
- S41 Burnette, J. L., Billingsley, J., Banks, G. C., Knouse, L. E., Hoyt, C. L., Pollack, J. M., & Simon, S. (2023). A systematic review and meta-analysis of growth mindset interventions: For whom, how, and why might such interventions work? *Psychological Bulletin*, 149(3–4), 174–205. doi:10.1037/bul0000368
- S42 Foliano, L., Rolfe, H., Buzzeo, J., Runge, J., & Wilkinson, D. (2019). *Changing Mindsets: Effectiveness trial.* Education Endowment Foundation / NIESR. https://educationendowmentfoundation.org.uk/projects-and-evaluation/projects/changing-mindsets

**Strength: contested, and the effects are small at best.**
- Sisk 2018: average intervention effect on achievement d ≈ 0.08.
- Yeager 2019: a short online intervention raised grades for *lower-achieving* US 9th graders by about 0.1 GPA points.
- Macnamara & Burgoyne 2023: the small overall effect shrank toward zero in high-quality, low-bias studies.
- Burnette 2023, analysing the same literature differently: d ≈ 0.14 for academic outcomes in targeted subgroups with high-fidelity implementation, and wide prediction intervals that include zero.
- EEF effectiveness RCT, 101 schools and 5,018 pupils in England: **no evidence of impact on attainment**. The EEF advises against using mindset as a standalone attainment strategy.

**USAM rules**
- **MDR-19 No mindset lessons and no mindset claims.**
  - No standalone "your brain is a muscle" modules.
  - No parent-report statements claiming mindset raises grades (E22).
  - Keep only low-cost practices that are defensible on other grounds:
    - process praise (S30)
    - normalising errors and debugging ("bug hunt")
    - the "not yet" status label instead of "failed"
  - Never label a child's ability as fixed or as "talent".
  - Enforced by: E16, E22, E15.

## 13. Metacognition and self-regulation

**Sources**
- S43 Education Endowment Foundation (2021). *Metacognition and Self-Regulated Learning: Guidance Report* (2nd ed.; Quigley, A., Muijs, D., & Stringer, E.). https://educationendowmentfoundation.org.uk/education-evidence/guidance-reports/metacognition
- S44 EEF Teaching and Learning Toolkit: *Metacognition and self-regulation*. https://educationendowmentfoundation.org.uk/education-evidence/teaching-learning-toolkit/metacognition-and-self-regulation

**Strength: A** for the approach as rated by the EEF Toolkit, which says **+7 months**, very high impact, very low cost, extensive evidence. This followed the May 2025 update, which lowered the figure from +8.

**Caveat:** the Toolkit pools mostly teacher-led classroom studies. Evidence for app-delivered prompts aimed at 7-year-olds is much thinner. The guidance report stresses explicit teaching of *planning, monitoring, and evaluating*, modelled by the teacher, and dialogue.

**USAM rules**
- **MDR-20 Plan, monitor, evaluate** in every mission.
  - **Plan:** C/D missions open with a 1-tap goal or strategy choice. A/B get a companion who "thinks aloud" a plan (modelling).
  - **Monitor:** in C/D, the learner gives a confidence rating (3-point) before feedback on Challenge items. E22 shows calibration, not raw confidence.
  - **Evaluate:** an end-of-mission reflection of ≤60 s.
    - A: emoji plus one tap or voice
    - B: choose a sentence stem
    - C/D: sentence stem plus a short free text, which goes through E18 moderation
  - Enforced by: E10, E30, Nour (E16).

## 14. Concrete–Representational–Abstract (CRA/CPA) in mathematics

**Sources**
- S46 Witzel, B. S., Mercer, C. D., & Miller, M. D. (2003). Teaching algebra to students with learning difficulties: An investigation of an explicit instruction model. *Learning Disabilities Research & Practice*, 18(2), 121–131. doi:10.1111/1540-5826.00068
- S47 Bouck, E. C., Satsangi, R., & Park, J. (2018). The concrete–representational–abstract approach for students with learning disabilities: An evidence-based practice synthesis. *Remedial and Special Education*, 39(4), 211–228. doi:10.1177/0741932517721712 (=R042)
- S48 Carbonneau, K. J., Marley, S. C., & Selig, J. P. (2013). A meta-analysis of the efficacy of teaching mathematics with concrete manipulatives. *Journal of Educational Psychology*, 105(2), 380–400. doi:10.1037/a0031084 (=R041)
- S49 Fyfe, E. R., McNeil, N. M., Son, J. Y., & Goldstone, R. L. (2014). Concreteness fading in mathematics and science instruction: A systematic review. *Educational Psychology Review*, 26, 9–25. doi:10.1007/s10648-014-9249-3
- S50 Nunes, T., Bryant, P., Barros, R., & Sylva, K. (2012). The relative importance of two different mathematical abilities to mathematical achievement. *British Journal of Educational Psychology*, 82(1), 136–156. doi:10.1111/j.2044-8279.2011.02033.x (**University of Oxford**, Department of Education; ALSPAC cohort)
- S123 Education Endowment Foundation (2017). *Improving Mathematics in Key Stages Two and Three: Guidance Report.* https://educationendowmentfoundation.org.uk

**Strength: B.**
- Manipulatives give small-to-moderate benefits that depend on instruction (Carbonneau 2013).
- CRA is an evidence-based practice for students with learning disabilities (Bouck 2018). Evidence for typical learners comes mostly from concreteness fading (S49).
- Nunes et al. (Oxford), with about 2,500 children followed over 5 years: **mathematical reasoning predicted later achievement far more strongly than arithmetic skill**.

**Caveat:** *virtual* manipulatives are less studied than physical ones. Decorative manipulatives add load (§5).

**USAM rules**
- **MDR-21 CRA sequence** for maths L1–18 (E30.3).
  - Each new concept goes concrete (draggable manipulative) → representational (bar, area, or number-line model) → abstract (symbols).
  - The learner moves up a stage after 2 consecutive correct first attempts at the current stage.
  - The learner moves back down a stage after 2 errors in a row at a new stage.
  - At the transition, the step shows both representations side by side and links them (concreteness fading).
  - Manipulatives are plain: no faces or decoration.
  - Enforced by: E30.3, E01.
- **MDR-22 Reasoning in every maths mission.** At least 1 item asks the learner to compare, explain, or justify (`choose_with_reason`, `true_false_why`, `odd_one_out`) (S50). Enforced by: E15.

## 15. Early reading in English: systematic phonics

**Sources**
- S51 National Reading Panel (2000). *Teaching Children to Read: An Evidence-Based Assessment of the Scientific Research Literature on Reading and Its Implications for Reading Instruction.* NICHD. (=R054)
- S52 Ehri, L. C., Nunes, S. R., Stahl, S. A., & Willows, D. M. (2001). Systematic phonics instruction helps students learn to read: Evidence from the National Reading Panel's meta-analysis. *Review of Educational Research*, 71(3), 393–447. doi:10.3102/00346543071003393
- S53 Castles, A., Rastle, K., & Nation, K. (2018). Ending the reading wars: Reading acquisition from novice to expert. *Psychological Science in the Public Interest*, 19(1), 5–51. doi:10.1177/1529100618772271
- S54 Torgerson, C., Brooks, G., Gascoine, L., & Higgins, S. (2019). Phonics: Reading policy and the evidence of effectiveness from a systematic 'tertiary' review. *Research Papers in Education*, 34(2), 208–238. doi:10.1080/02671522.2017.1420816
- S55 Department for Education (England) (2023). *The reading framework.* https://www.gov.uk/government/publications/the-reading-framework-teaching-the-foundations-of-literacy (OGL)

**Strength: A** for systematic phonics in early reading. Ehri 2001 found d ≈ 0.41, larger when it starts early.

**Caveat:** Torgerson 2019 found the evidence does not settle *which* phonics approach is best, and does not support a "phonics only" policy. Effects on comprehension and in the long term are less certain.

**The key transfer problem for USAM:** almost all of this evidence is about L1 English readers. USAM children learn English as a *foreign* language, and Arabic is their first literacy. Phonics for EFL must come with oral vocabulary, so children decode words they already know the meaning of.

**USAM rules**
- **MDR-23 Phonics for eng L5 and remediation.**
  - Grapheme–phoneme correspondences (GPCs) are taught explicitly in a fixed published-style sequence (s a t p i n …).
  - Practice blends taught GPCs only.
  - Decodable texts for A: ≥90% of words decodable from taught GPCs, the rest from taught "tricky words". *(design default)*
  - Every decodable word must already be in the learner's oral vocabulary list (heard ≥3 times earlier).
  - Phonics practice is a short daily slot of ≤8 min in-session for A.
  - Enforced by: E14 (decodability constraint), E15 (validator), E05.

## 16. Arabic literacy and diglossia (Egypt)

**Claim.**
- Egyptian children speak Egyptian Arabic but learn to read in Modern Standard Arabic (MSA, فصحى). The linguistic distance between the two, in phonology, lexicon, and morphosyntax, makes early reading harder.
- MSA phonemes that are absent from the child's spoken dialect are harder to process.
- Vowel diacritics (tashkeel, حركات) support word reading accuracy in early grades.
- Early exposure to MSA (e.g., stories read aloud) supports later reading comprehension.

**Sources**
- S56 Ferguson, C. A. (1959). Diglossia. *Word*, 15(2), 325–340. doi:10.1080/00437956.1959.11659702
- S57 Saiegh-Haddad, E. (2003). Linguistic distance and initial reading acquisition: The case of Arabic diglossia. *Applied Psycholinguistics*, 24(3), 431–451. doi:10.1017/S0142716403000225 (=R057)
- S58 Saiegh-Haddad, E. (2004). The impact of phonemic and lexical distance on the phonological analysis of words and pseudowords in a diglossic context. *Applied Psycholinguistics*, 25(4), 495–512. doi:10.1017/S0142716404001249
- S59 Saiegh-Haddad, E., & Schiff, R. (2016). The impact of diglossia on voweled and unvoweled word reading in Arabic: A developmental study from childhood to adolescence. *Scientific Studies of Reading*, 20(4), 311–324. doi:10.1080/10888438.2016.1180526
- S60 Abu-Rabia, S. (2000). Effects of exposure to literary Arabic on reading comprehension in a diglossic situation. *Reading and Writing*, 13, 147–157. doi:10.1023/A:1008133701024
- S61 Abu-Rabia, S. (2001). The role of vowels in reading Semitic scripts: Data from Arabic and Hebrew. *Reading and Writing*, 14, 39–59. doi:10.1023/A:1008147606320
- S62 Saiegh-Haddad, E., & Joshi, R. M. (Eds.) (2014). *Handbook of Arabic Literacy: Insights and Perspectives.* Springer. doi:10.1007/978-94-017-8545-7

**Strength: B.** The findings are consistent, but most studies come from Arabic-speaking children in Israel (Palestinian Arabic dialects) and are small to medium in size.

**Evidence gap:** no RCT of a diglossia-aware *digital* intervention for **Egyptian** children was found in this search. The Arabic-language literature was not searched. Generalising to Egyptian Arabic is reasonable but not tested.

**USAM rules**
- **MDR-24 Arabic text and voice by band.**
  - **Reading text is MSA**, with tashkeel by band:
    - A: full tashkeel
    - B: full tashkeel
    - C: tashkeel only on ambiguous words and new vocabulary, with tap-to-show-all available
    - D: unvowelled by default, with tap-to-vowel
  - **Spoken instructions and companion talk** are in Egyptian Arabic for A/B. C/D use simplified MSA or Egyptian, chosen by context.
  - Story read-alouds are always in MSA (S60).
  - MSA words that are lexically distant from Egyptian (e.g., ذهب vs راح) get a one-tap colloquial gloss on first use.
  - Phonological-awareness items explicitly practise MSA phonemes that Egyptian speech often merges or shifts, such as ث /θ/, ذ /ð/, ظ /ðˤ/, and ق /q/ (S58).
  - The tashkeel validator rejects mis-vowelled text. Generated Arabic is never published without vowel checks.
  - Enforced by: E15, E26, E01, E14.

## 17. English as a foreign language: input, vocabulary, CEFR

**Sources**
- S63 Council of Europe (2020). *Common European Framework of Reference for Languages: Learning, Teaching, Assessment – Companion Volume.* Strasbourg. https://www.coe.int/en/web/common-european-framework-reference-languages
- S64 Hu, M., & Nation, I. S. P. (2000). Unknown vocabulary density and reading comprehension. *Reading in a Foreign Language*, 13(1), 403–430.
- S65 Laufer, B., & Ravenhorst-Kalovski, G. C. (2010). Lexical threshold revisited: Lexical text coverage, learners' vocabulary size and reading comprehension. *Reading in a Foreign Language*, 22(1), 15–30.
- S66 Nation, P. (2007). The four strands. *Innovation in Language Learning and Teaching*, 1(1), 2–13. doi:10.2167/illt039.0
- S67 Webb, S. (2007). The effects of repetition on vocabulary knowledge. *Applied Linguistics*, 28(1), 46–65. doi:10.1093/applin/aml048
- S68 Norris, J. M., & Ortega, L. (2000). Effectiveness of L2 instruction: A research synthesis and quantitative meta-analysis. *Language Learning*, 50(3), 417–528. doi:10.1111/0023-8333.00136
- S69 Muñoz, C. (Ed.) (2006). *Age and the Rate of Foreign Language Learning.* Multilingual Matters.
- S70 Murphy, V. A. (2014). *Second Language Learning in the Early School Years: Trends and Contexts.* Oxford University Press. (**University of Oxford**, Department of Education)

**Strength: B.**
- Comprehension needs high lexical coverage: about 98% for comfortable reading (S64), and 95% as a minimum for adequate comprehension (S65).
- Explicit, form-focused instruction is effective (S68).
- Repeated encounters build word knowledge, with about 10 encounters giving substantially more than 1–7 (S67).
- In *instructed* foreign-language settings with limited hours, older children progress faster per hour than younger ones (S69, the Barcelona Age Factor project). Younger is not automatically better. Exposure time and quality matter (S70).
- Krashen's input hypothesis is influential but contested theory. It is not cited as evidence here.

**USAM rules**
- **MDR-25 Lexical coverage.**
  - Fluency or extensive-reading texts: ≥98% known words.
  - Instructional texts: ≥95% known words. "Known" is computed against the learner's mastered and learned word set.
  - New words per mission: A 5, B 6, C 8, D 10. *(design default)*
  - Each new word gets ≥8 spaced encounters across ≥3 sessions, and ≥2 production uses, before it counts as known. *(S67 direction; count is a design default)*
  - Enforced by: E14, E15, E05.
- **MDR-26 Four strands per level.** Mission time is split roughly 25% each across:
  - meaning-focused input (listen, read)
  - meaning-focused output (speak, write)
  - language-focused learning (form, phonics, grammar)
  - fluency (easy, fast, familiar material)

  Tolerance ±10 percentage points. *(S66)* Enforced by: E15 (level-level check), E30.
- **MDR-26b CEFR targets** are design targets (see `standards_alignment.csv`). No CEFR-level claim reaches parents until it is validated with an external CEFR-linked test. Enforced by: E22.

## 18. Computational thinking and programming

**Sources**
- S71 Wing, J. M. (2006). Computational thinking. *Communications of the ACM*, 49(3), 33–35. doi:10.1145/1118178.1118215
- S72 Computer Science Teachers Association (2017). *CSTA K-12 Computer Science Standards (Revised 2017).* https://csteachers.org/k12standards/ (identifiers in `standards_alignment.csv` were checked against the CSTA PDF)
- S73 Brennan, K., & Resnick, M. (2012). New frameworks for studying and assessing the development of computational thinking. *Paper presented at AERA 2012, Vancouver.* (=R035)
- S121 Grover, S., & Pea, R. (2013). Computational thinking in K–12: A review of the state of the field. *Educational Researcher*, 42(1), 38–43. doi:10.3102/0013189X12463051
- S74 Lee, I., Martin, F., Denner, J., Coulter, B., Allan, W., Erickson, J., Malyn-Smith, J., & Werner, L. (2011). Computational thinking for youth in practice. *ACM Inroads*, 2(1), 32–37. doi:10.1145/1929887.1929902 (Use–Modify–Create)
- S75 Sentance, S., Waite, J., & Kallia, M. (2019). Teaching computer programming with PRIMM: A sociocultural perspective. *Computer Science Education*, 29(2–3), 136–176. doi:10.1080/08993408.2019.1608781
- S76 Scherer, R., Siddiq, F., & Sánchez Viveros, B. (2019). The cognitive benefits of learning computer programming: A meta-analysis of transfer effects. *Journal of Educational Psychology*, 111(5), 764–792. doi:10.1037/edu0000314 (=R036)
- S77 Weintrop, D., & Wilensky, U. (2017). Comparing block-based and text-based programming in high school computer science classrooms. *ACM Transactions on Computing Education*, 18(1), Article 3. doi:10.1145/3089799 (=R038)

**Strength:**
- Frameworks (Wing, CSTA, Brennan & Resnick): **D**.
- Transfer of programming to other cognitive skills: **B**. Scherer 2019 found positive transfer, larger for near than far transfer.
- PRIMM: **B/C**. A UK study, quasi-experimental.
- Blocks before text: **B/C**.

**Caveat:** "CT" is defined inconsistently across the literature (S121). Do not claim general intelligence gains from coding.

**USAM rules**
- **MDR-27 PRIMM plus Use–Modify–Create** for each new code construct:
  1. Predict: before running, at least 1 `predict_output` item (A/B) or 2 (C/D).
  2. Run.
  3. Investigate, with a trace or step-through.
  4. Modify an existing program.
  5. Make an original program.

  Blocks only for L1–12. Blocks and text side by side for L13–18. Text first from L19 (S77). Debugging is taught explicitly in every level (`debug_fix` ≥1 per level). Enforced by: E10, E11, E30.

## 19. AI literacy

**Sources**
- S78 Touretzky, D., Gardner-McCune, C., Martin, F., & Seehorn, D. (2019). Envisioning AI for K-12: What should every child know about AI? *Proceedings of the AAAI Conference on Artificial Intelligence*, 33(01), 9795–9799. doi:10.1609/aaai.v33i01.33019795 (=R029)
- S79 Long, D., & Magerko, B. (2020). What is AI literacy? Competencies and design considerations. *Proc. CHI 2020*. doi:10.1145/3313831.3376727 (=R030)
- S80 UNESCO (2024). *AI competency framework for students* (Miao, F., & Shiohira, K.). Paris: UNESCO. doi:10.54675/JKJB9835. It has 12 competencies across 4 dimensions (human-centred mindset, ethics of AI, AI techniques and applications, AI system design) and 3 progression levels (understand, apply, create). (=R028)
- S81 Bastani, H., Bastani, O., Sungu, A., Ge, H., Kabakcı, Ö., & Mariman, R. (2025). Generative AI without guardrails can harm learning: Evidence from high school mathematics. *PNAS*, 122(26). doi:10.1073/pnas.2422633122 (=R006)

**Strength:**
- Frameworks: **D**.
- The guardrails finding: **B**, from one field RCT with about 1,000 Turkish high-school students. Unrestricted GPT-4 practice raised assisted performance but lowered the later unassisted exam score by about 17%. A tutor version with guardrails largely removed the harm.

**Evidence gap:** no outcome RCTs of AI-literacy curricula for ages 7–12 were found. The frameworks are expert consensus.

**USAM rules**
- **MDR-28 AI literacy.**
  - Each AI level maps to ≥1 AI4K12 big idea. Every level includes ≥1 "AI can be wrong or biased" check (societal impact).
  - From level 7 (B), every level has a hands-on train/test activity on data the learner made or chose.
  - No open LLM chat for A/B.
  - The live tutor (E17) is Socratic. It never gives a full solution before the learner's 2nd attempt, and only gives bottom-out hints through the E08 ladder (S81).
  - Enforced by: E17, E18, E08, E12.

## 20. Financial literacy and entrepreneurship

**Sources**
- S82 OECD (2023). *PISA 2022 Assessment and Analytical Framework* (financial literacy framework). OECD Publishing. https://www.oecd.org/pisa/. Content areas: money and transactions; planning and managing finances; risk and reward; financial landscape.
- S83 Kaiser, T., Lusardi, A., Menkhoff, L., & Urban, C. (2022). Financial education affects financial knowledge and downstream behaviors. *Journal of Financial Economics*, 145(2), 255–272. doi:10.1016/j.jfineco.2021.09.022 (=R075)
- S84 Fernandes, D., Lynch, J. G., & Netemeyer, R. G. (2014). Financial literacy, financial education, and downstream financial behaviors. *Management Science*, 60(8), 1861–1883. doi:10.1287/mnsc.2013.1849 (=R076)
- S85 Amagir, A., Groot, W., Maassen van den Brink, H., & Wilschut, A. (2018). A review of financial-literacy education programs for children and adolescents. *Citizenship, Social and Economics Education*, 17(1), 56–80. doi:10.1177/2047173417719555
- S86 Bacigalupo, M., Kampylis, P., Punie, Y., & Van den Brande, G. (2016). *EntreComp: The Entrepreneurship Competence Framework.* Publications Office of the EU. doi:10.2791/593884 (=R074)

**Strength: B, and the two meta-analyses disagree.**
- Kaiser 2022 (RCTs only) finds meaningful effects on knowledge and smaller ones on behaviour.
- Fernandes 2014 finds tiny effects on behaviour that decay within about 20 months.
- Amagir 2018: school programmes improve children's knowledge and attitudes. Evidence on behaviour is scarce. Experiential learning looks promising.

Entrepreneurship-education evidence (kit R071–R073) is mostly about intentions and is weaker.

**USAM rules**
- **MDR-29 Money learning.**
  - Simulated currency only.
  - Every concept is practised in a decision the learner makes in a simulation or situation (experiential, just-in-time).
  - Key concepts revisit across levels per MDR-03b, because of the decay finding.
  - Parent reports describe knowledge gains only, never behaviour change.
  - Enforced by: E12, E05, E22.

## 21. Social-emotional learning (SEL)

**Sources**
- S87 CASEL. *The CASEL 5* (self-awareness, self-management, social awareness, relationship skills, responsible decision-making). https://casel.org/fundamentals-of-sel/
- S88 Durlak, J. A., Weissberg, R. P., Dymnicki, A. B., Taylor, R. D., & Schellinger, K. B. (2011). The impact of enhancing students' social and emotional learning: A meta-analysis of school-based universal interventions. *Child Development*, 82(1), 405–432. doi:10.1111/j.1467-8624.2010.01564.x (=R058)
- S89 Taylor, R. D., Oberle, E., Durlak, J. A., & Weissberg, R. P. (2017). Promoting positive youth development through school-based social and emotional learning interventions: A meta-analysis of follow-up effects. *Child Development*, 88(4), 1156–1171. doi:10.1111/cdev.12864 (=R059)
- S90 Cipriano, C., Strambler, M. J., Naples, L. H., et al. (2023). The state of evidence for social and emotional learning: A contemporary meta-analysis of universal school-based SEL interventions. *Child Development*, 94(5), 1181–1204. doi:10.1111/cdev.13968. It covers 424 studies, 53 countries, and 575,361 students, and has University of Oxford co-authors (ORA record).

**Strength: A** for school-based, teacher-delivered programmes.
- Durlak found about +11 percentile points in academic achievement in the subset of studies that measured it.
- SAFE practices (sequenced, active, focused, explicit) were linked to larger effects.

**Caveat:** this evidence is about *school* programmes with adults present. Self-guided app SEL for children has thin evidence. Do not claim the Durlak effects for an app.

**USAM rules**
- **MDR-30 SAFE SEL.**
  - Each life level is **S**equenced (skills build), **A**ctive: ≥1 role-play situation (E12) and ≥1 family mission that moves practice offline.
  - It is **F**ocused: time is set aside for the skill.
  - It is **E**xplicit: the skill is named and modelled by a companion.
  - No mental-health screening or diagnosis. Distress keywords route to "talk to a trusted adult" content and parent notification rules (E18).
  - Enforced by: E12, E18, E30.

## 22. Critical thinking, media literacy, and misinformation

**Sources**
- S91 Abrami, P. C., Bernard, R. M., Borokhovski, E., Waddington, D. I., Wade, C. A., & Persson, T. (2015). Strategies for teaching students to think critically: A meta-analysis. *Review of Educational Research*, 85(2), 275–314. doi:10.3102/0034654314551063 (=R062)
- S92 Willingham, D. T. (2007). Critical thinking: Why is it so hard to teach? *American Educator*, 31(2), 8–19.
- S93 Paul, R., & Elder, L. *The Miniature Guide to Critical Thinking: Concepts and Tools.* Foundation for Critical Thinking (multiple editions). It covers the elements of thought and intellectual standards.
- S122 Ritchhart, R., Church, M., & Morrison, K. (2011). *Making Thinking Visible.* Jossey-Bass. (Harvard Project Zero, =R064)
- S95 Wineburg, S., Breakstone, J., McGrew, S., Smith, M. D., & Ortega, T. (2022). Lateral reading on the open Internet: A district-wide field study in high school government classes. *Journal of Educational Psychology*, 114(5), 893–909. doi:10.1037/edu0000740 (**Stanford** History Education Group, =R066)
- S96 Roozenbeek, J., & van der Linden, S. (2019). Fake news game confers psychological resistance against online misinformation. *Palgrave Communications*, 5, 65. doi:10.1057/s41599-019-0279-9 (**University of Cambridge**, =R067)
- S97 Jeong, S.-H., Cho, H., & Hwang, Y. (2012). Media literacy interventions: A meta-analytic review. *Journal of Communication*, 62(3), 454–472. doi:10.1111/j.1460-2466.2012.01643.x (=R065)

**Strength: B.**
- Abrami 2015 found g ≈ 0.30 overall. Dialogue, authentic problems, and mentoring were the most effective elements, especially combined.
- Willingham argues critical thinking is largely domain-bound.
- Lateral reading improved source evaluation in a high-school field study (S95).
- Prebunking games build resistance, but the Bad News study was an adult self-selected sample.
- Media literacy d ≈ 0.37 (S97).

**USAM rules**
- **MDR-31 Critical thinking.**
  - Each ct skill is taught explicitly (named and modelled), then practised in ≥2 other domains (cross-domain tags in `skills.json`).
  - Every ct level includes ≥1 dialogic `inquiry_circle` (E30.8).
  - From C, source checks use lateral reading ("leave the page, check who is behind it") and prebunking games (E30.15).
  - Enforced by: E30, E12, E15.

## 23. Motivation: self-determination theory, rewards, and choice

**Sources**
- S98 Ryan, R. M., & Deci, E. L. (2000). Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being. *American Psychologist*, 55(1), 68–78. doi:10.1037/0003-066X.55.1.68 (=R004)
- S99 Deci, E. L., Koestner, R., & Ryan, R. M. (1999). A meta-analytic review of experiments examining the effects of extrinsic rewards on intrinsic motivation. *Psychological Bulletin*, 125(6), 627–668. doi:10.1037/0033-2909.125.6.627 (=R003)
- S100 Patall, E. A., Cooper, H., & Robinson, J. C. (2008). The effects of choice on intrinsic motivation and related outcomes: A meta-analysis of research findings. *Psychological Bulletin*, 134(2), 270–300. doi:10.1037/0033-2909.134.2.270 (=R005)

**Strength: A.**
- Expected, tangible rewards tied to doing an interesting task undermine intrinsic motivation, and the effect was stronger in children (S99).
- Positive informational feedback does not undermine it.
- Choice raises intrinsic motivation, with modest effects that are largest at a moderate number of options (S100).

**USAM rules**
- **MDR-32 Autonomy, competence, relatedness.**
  - **Autonomy:** the home screen offers 3 recommended missions (E30.6/E06), and the child picks one.
  - **Competence:** progress visuals are tied to mastery evidence, not time on app.
  - **Relatedness:** companions, family missions, no peer chat.
  - Rewards (E19) are informational and often unexpected. They are never promised for mere participation in a task that is already interesting.
  - Enforced by: E06, E19, E30.

## 24. Gamification: evidence and ethical limits

**Sources**
- S101 Sailer, M., & Homner, L. (2020). The gamification of learning: A meta-analysis. *Educational Psychology Review*, 32, 77–112. doi:10.1007/s10648-019-09498-w (=R001)
- S102 Hanus, M. D., & Fox, J. (2015). Assessing the effects of gamification in the classroom: A longitudinal study on intrinsic motivation, social comparison, satisfaction, effort, and academic performance. *Computers & Education*, 80, 152–161. doi:10.1016/j.compedu.2014.08.019 (=R002)
- S103 Zendle, D., & Cairns, P. (2018). Video game loot boxes are linked to problem gambling: Results of a large-scale survey. *PLOS ONE*, 13(11), e0206767. doi:10.1371/journal.pone.0206767 (=R108)
- S104 Radesky, J., Hiniker, A., McLaren, C., et al. (2022). Prevalence and characteristics of manipulative design in mobile applications used by children. *JAMA Network Open*, 5(6), e2217641. doi:10.1001/jamanetworkopen.2022.17641 (=R079)
- S105 UK Information Commissioner's Office (2020). *Age appropriate design: a code of practice for online services.* https://ico.org.uk (=R080)

**Strength: B.**
- Sailer & Homner found g ≈ 0.49 cognitive, 0.36 motivational, and 0.25 behavioural. Effects were **less robust in methodologically rigorous studies**.
- Hanus & Fox, a semester-long class study, found that badges plus a leaderboard lowered intrinsic motivation and exam scores.
- The loot-box link is correlational, from an adult survey.
- Manipulative design is common in children's apps (S104).

**USAM rules**
- **MDR-33 Ethical gamification.** The following are banned:
  - leaderboards or rankings between children
  - loss-framed streaks: a streak can pause. A/B get 2 rest days a week and C/D get 1, without loss. *(rest-day counts are a design default)*
  - random or variable-ratio rewards, loot boxes, and anything purchasable that affects learning or status
  - countdown timers for A/B. In C/D, timed fluency is optional and off by default (NCTM caution in R044).
  - pressure prompts ("Don't leave!", "Your friend is waiting")
  - rewards based on minutes spent

  Points and badges are tied to mastery evidence. Enforced by: E19, E29, E24 (A/B tests can't vary these bans).

## 25. Screen time and session length (ages 7–15)

**Sources**
- S106 Przybylski, A. K., & Weinstein, N. (2017). A large-scale test of the Goldilocks hypothesis: Quantifying the relations between digital-screen use and the mental well-being of adolescents. *Psychological Science*, 28(2), 204–215. doi:10.1177/0956797616678438 (**Oxford Internet Institute**, about 120,000 English 15-year-olds)
- S107 Orben, A., & Przybylski, A. K. (2019). The association between adolescent well-being and digital technology use. *Nature Human Behaviour*, 3, 173–182. doi:10.1038/s41562-018-0506-1 (**Oxford Internet Institute**, =R077)
- S108 Orben, A., & Przybylski, A. K. (2019). Screens, teens, and psychological well-being: Evidence from three time-use-diary studies. *Psychological Science*, 30(5), 682–696. doi:10.1177/0956797619830329 (**Oxford**)
- S109 AAP Council on Communications and Media (2016). Media use in school-aged children and adolescents. *Pediatrics*, 138(5), e20162592. doi:10.1542/peds.2016-2592
- S124 Canadian Paediatric Society, Digital Health Task Force (2019). Digital media: Promoting healthy screen use in school-aged children and adolescents. *Paediatrics & Child Health*, 24(6), 402–408. doi:10.1093/pch/pxz095
- S110 Hale, L., & Guan, S. (2015). Screen time and sleep among school-aged children and adolescents: A systematic literature review. *Sleep Medicine Reviews*, 21, 50–58. doi:10.1016/j.smrv.2014.07.007
- S111 Paruthi, S., et al. (2016). Recommended amount of sleep for pediatric populations: A consensus statement of the American Academy of Sleep Medicine. *Journal of Clinical Sleep Medicine*, 12(6), 785–786. doi:10.5664/jcsm.5866 (=R103)

**Strength:**
- That total screen time *causes* harm: **weak**. The Oxford work finds small, mostly curvilinear associations. Orben & Przybylski 2019 found technology use explained at most about 0.4% of the variation in adolescent wellbeing.
- That screens near bedtime are linked to later bedtimes and shorter sleep: **B**. Hale & Guan found an association in about 90% of reviewed studies, mostly observational.
- **No evidence-based "minutes per day" limit exists for ages 7–15.** The AAP (2016) recommends consistent family limits and a family media plan, not a fixed number. The WHO 2019 screen-time guideline covers children *under 5* only and does not apply here.

**USAM rules**
- **MDR-34 Session and day limits.**
  - Break prompt after continuous use of A/B 25 min and C/D 40 min. This is the existing E29 setting, kept.
  - The default daily cap suggested to parents: A 30, B 40, C 50, D 60 min. The parent sets the real value. *(design default, not an evidence threshold; say so in the parent UI)*
  - Mission length per band is kept as in `00_curriculum_design.md` §1:
    - A 5–8 min
    - B 8–12 min
    - C 12–18 min
    - D 15–25 min
  - Many short sessions are preferred over one long one (spacing, §2).
  - Enforced by: E29, E10.
- **MDR-35 Sleep protection.**
  - No notifications or streak reminders from 20:00 to 07:00 for A/B, or from 21:00 to 07:00 for C/D. Parents can adjust these hours.
  - The app offers a "wind-down" lock 60 min before a parent-set bedtime (S110, S111).
  - Enforced by: E29.

## 26. Item quality and continuous evaluation (supporting rule)

Classical item-analysis conventions are used to catch bad items. The sources are the kit's R098 and R123, plus distractor design from misconception research.
- **MDR-36:** flag a generated or authored item for review when any of these hold:
  - first-attempt p-value < 0.20 or > 0.95 at its intended level
  - point-biserial discrimination < 0.20
  - one distractor drawing > 50% of responses

  Distractors must map to a named misconception. *(conventional thresholds)* Enforced by: E23, E15.
- **MDR-37:** E24 experiments may only compare variants that all satisfy MDR-01–36, and need an ethics note (R124). Enforced by: E24.

## 27. Institutional sources the owner asked about (what each actually contributes)

| Institution | What is used here | Where |
|---|---|---|
| **University of Oxford** | Oxford Internet Institute screen-time and wellbeing studies (Przybylski, Orben). Department of Education: Nunes, Bryant & Sylva on mathematical reasoning, and Murphy on early L2 learning. Co-authors on Cipriano 2023 SEL meta-analysis. | §25, §14, §17, §21 |
| **Harvard** | Center on the Developing Child (executive function). Project Zero thinking routines. | §5, §22 |
| **Stanford** | History Education Group / Digital Inquiry Group lateral reading. Dweck's mindset work, reported with its null results. | §22, §12 |
| **Cambridge** | Roozenbeek & van der Linden prebunking. Cambridge English stage names (alignment only). | §22, `standards_alignment.csv` |
| **EEF (England)** | Toolkit and guidance reports (metacognition, maths). Changing Mindsets RCT (null). | §13, §14, §12 |
| **OECD** | PISA 2022 financial-literacy framework. | §20 |
| **UNESCO** | AI competency framework for students (2024). | §19 |
| **Council of Europe** | CEFR Companion Volume (2020). | §17 |

I found no Oxford study that is specifically about *app-based* learning design for 7–15-year-olds, and none is claimed.

## 28. Source evaluation table (summary)

| Id(s) | Type | Tier | Method quality | Independent? | Weight |
|---|---|---|---|---|---|
| S02, S03, S04 | meta-analyses / systematic review | primary synthesis | strong; overlapping study pools | partly (shared studies) | High |
| S06, S07 | meta-analysis + large experiment | primary | strong | yes | High |
| S09 | cluster RCT | primary | strong (54 classes) | yes | High for maths |
| S10 | meta-analysis | primary synthesis | strong | yes | High (moderators) |
| S15 | meta-analysis | primary synthesis | moderate (I² high) | yes | Moderate–high |
| S19, S20 | book synthesis; meta-meta-analysis | secondary / tertiary | lab-heavy | S20 partly re-pools S19's studies | Moderate |
| S22 | narrative synthesis | secondary | not systematic | no (draws on others) | Low as evidence; used for convergence |
| S23 vs S24/S25 | narrative review vs meta-analysis/critique | mixed | contested sizes | yes | Direction high, size low |
| S27, S28 | meta-analyses | primary synthesis | high heterogeneity | yes | Moderate |
| S32 vs S33 | meta-analysis vs best-evidence synthesis | mixed | contested sizes | yes | Moderate |
| S38–S42 | meta-analyses + national RCTs | primary | strong, conflicting | yes | High weight on *small/null* conclusion |
| S44 | toolkit (pooled meta-analyses) | tertiary | strong, mostly teacher-led | no (re-pools) | Moderate for app context |
| S52–S54 | meta-analysis / tertiary review | primary/tertiary | strong; L1 only | partly | High for L1; moderate for EFL |
| S57–S61 | experiments / correlational | primary | small–medium samples, mostly non-Egyptian dialects | yes | Moderate |
| S64–S68 | experiments / meta-analysis | primary | moderate | yes | Moderate |
| S76 | meta-analysis | primary synthesis | moderate | yes | Moderate |
| S78–S80 | frameworks | grey/consensus | n/a | n/a | Alignment only |
| S81 | field RCT | primary | strong, single site | yes | Moderate (direction) |
| S83 vs S84 | meta-analyses | primary synthesis | conflicting | yes | Moderate |
| S88–S90 | meta-analyses | primary synthesis | strong; school-delivered | partly | High for schools; low for apps |
| S101–S104 | meta-analysis, quasi-exp, survey, content analysis | mixed | mixed | yes | Moderate; ethics carry the decision |
| S106–S108 | large secondary-data analyses | primary | strong, correlational | same lab (not independent of each other) | Moderate |
| S109, S124 | professional guidance | grey | consensus | n/a | Policy floor |

**Circular-citation watch:**
- "Feedback = 0.73" and "2 sigma" figures appear in many education blogs. Both trace back to single narrative or summary sources (Hattie's syntheses; Bloom 1984). Neither is used as a number here.
- "Attention span = 8 seconds / 10 minutes" claims have no primary source and are not used. The only timing data used is S21, which is adult MOOC data and is labelled as such.

## 29. Evidence synthesis map

```text
CLAIM: These 37 rules make USAM missions more effective and safer for 7-15-year-olds.
========================================
Well-established:   retrieval practice; spacing; worked examples for novices; feedback that targets
                    task/process; limited working memory; systematic phonics for early L1 reading;
                    expected tangible rewards undermine intrinsic motivation; school SEL programmes;
                    choice -> motivation (modest).
Contested:          size of formative-assessment effects (0.2 vs 0.4-0.7); mastery-learning size on
                    standardised tests; financial-education effects on behaviour (Kaiser vs Fernandes);
                    growth mindset (near-zero vs small targeted effects); gamification robustness.
Single-study only:  LLM guardrails harm/benefit (Bastani 2025, one site); interleaving in a real
                    school maths RCT at large size (Rohrer 2020 is the main RCT); prebunking game with
                    children (adult evidence only).
Evidence gap:       app-delivered SEL and metacognition prompts for ages 7-10; diglossia-aware
                    digital Arabic reading for EGYPTIAN children (no RCT found; Arabic-language
                    literature not searched); per-age "elements per screen" numbers; any
                    evidence-based daily screen-time limit for 7-15; AI-literacy learning outcomes
                    for under-12s; FSRS validity for children's skills.
Confidence:         Moderate. Direction of most rules: high. Numeric parameters: low-to-moderate,
                    since most are labelled design defaults and must be tuned with E23/E24 data.
```

## 30. Gaps and next steps

1. **Arabic literacy.** Commission a search of Arabic-language and Egyptian sources: Egyptian MoE early-grade reading reforms, and Egyptian university theses on diglossia. Run a small pilot with diacritization levels as an E24 experiment.
2. **Child-ASR** accuracy for Egyptian children (kit R113). This decides whether speaking items can count as strong evidence.
3. **Validate the CEFR targets** with an external test on the wave-1 pilot (20–40 children) before claiming levels to parents.
4. **Run the planned E24 experiments** on the design defaults with the most uncertainty:
   - the MDR-02 production share
   - the MDR-05 fade stages
   - the MDR-11 target success rate
   - the MDR-34 caps
5. **Re-check the EEF Toolkit figures** at each wave, since they are updated periodically (e.g., metacognition went from +8 to +7 in May 2025).
