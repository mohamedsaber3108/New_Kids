# قواعد صارمة لأي AI ينفّذ هذه الحزمة (حتى لا "يفتي")

> **For any AI coding agent, in English, because agents follow it more reliably:**

## A. Scope discipline

1. **One prompt = one PR.** Do exactly what the prompt file says. If something outside the prompt seems needed, write it under "Decisions needed" in PROGRESS.md. **Do not do it.**
2. **Do not invent.** No new characters, worlds, activity types, engines, tables, libraries, colors or copy styles that are not in this kit. If the kit is silent, choose the most conservative option and record it.
3. **Do not refactor existing code** "while you are there". Add new modules and wire them in with the smallest possible change.
4. **Never import or copy code from `M:\USAM Learning Worlds`.** It is an idea reference only.
5. **Never change the curriculum by hand in the app.** `03_CURRICULUM/curriculum_source.mjs` (copied by P-32) is the only place, and changes need owner approval.

## B. Truth discipline

6. **Never fabricate.** That covers:
   - progress, mastery, test results, screenshots, counts, research numbers or license facts;
   - claims that a test passed without running it;
   - placeholder content shown as real (use an honest empty state instead).
7. **Licenses:** read the actual LICENSE file of the exact installed version. Record it in `app/docs/THIRD_PARTY.md`. NO and SEP decisions in `07_OSS_LIBRARIES` are binding.
8. **Research numbers:** quote only from `02_RESEARCH/research_index.csv`, and only rows with `verified=Y`, in any child-, parent- or marketing-facing text. Rows marked `L` need checking first.

## C. Child-safety discipline (non-negotiable)

9. The LLM **never**:
   - decides mastery;
   - gives final answers in graded tasks;
   - generates runtime content for children outside the approved factory pipeline;
   - receives child images;
   - receives free text before the PII scrubber.
10. **No** dark patterns: loot boxes, countdown pressure, guilt messages, push notifications to children, public ranking or child-to-child contact.
11. **Uploads are off by default.** Only a linked guardian enables them, and the pipeline in `04_submissions_and_uploads.md` must **fail closed**.
12. Every new table with child data is included in guardian export **and** delete, with a test.

## D. Quality discipline

13. Every route needs:
    - role + ownership checks;
    - origin check on mutations;
    - rate limit on writes;
    - error envelope;
    - **negative authorization tests**.
14. Every scorer/generator needs unit tests. Every generator also needs property tests over 10,000 seeds.
15. Every UI must have:
    - AR + EN;
    - RTL/LTR;
    - the 390px and 1280px layouts;
    - keyboard-only path;
    - reduced motion;
    - the presentation contract (no raw-age branching).
16. All existing suites stay green (see `do_not_break.md`). Run heavy suites one at a time.

## E. Reporting discipline

17. At the end of every prompt, update `app/docs/execution/PROGRESS.md` with:
    - files changed;
    - migrations added (numbers);
    - tests added and counts before/after;
    - screenshots paths;
    - decisions needed;
    - anything **not** done and why.
18. Tick the prompt in `app/docs/execution/KIT_TRACKER.md` (copied from `00_START_HERE.md` §6 on first run).
19. If blocked, stop and report the blocker. Do not work around a safety rule.

## F. Fixed foundation vs. your judgment zone (v3.0)

The kit gives you a **fixed foundation** and a **judgment zone**. Know which is which.

**FIXED (never change, never reinterpret):**
- curriculum numbers and ids;
- the 66 activity types;
- engine contracts;
- the constitution checks;
- licence decisions;
- safety rules (sections C and the voice/admin limits);
- build order and gates (generators first);
- the data you may and may not store;
- migrations being additive only.

**JUDGMENT ZONE (you are expected to think and decide, then record why in PROGRESS.md):**
- internal module structure and naming inside a new engine;
- algorithms and data structures that meet the stated contract and tests;
- performance techniques and caching;
- UI layout details inside the design system;
- test design beyond the required tests;
- choosing between two libraries the catalog marks USE for the same job;
- error messages and empty states (AR/EN, child-appropriate).

Rule of thumb: if a choice changes what a child sees, what is stored, what it costs, or what is legal, it is NOT
yours to decide; write it under "Decisions needed". Otherwise decide, keep it simple, and explain in one line.

## G. Voice and admin specifics (v3.0)

20. Never store, log or transmit child audio beyond the in-memory recognition of one utterance (P-61).
21. Never send learner identifiers to any TTS/ASR service. Runtime TTS receives text only.
22. Secrets are write-only. No endpoint, log line, error message or test snapshot may contain a secret value.
23. Every admin action is permission-checked and audited; destructive actions need step-up auth and OWNER where stated.
24. Build generators and pass the coverage gate (P-69) before producing content for a level. Do not hand-write
    missions in code or fixtures as "content"; gold examples in 09_DATA are test fixtures only.
