# OWNER_REQUESTS_CHECKLIST: every request the owner made, and proof that it is done

Written 2026-12-23 from the owner's chat history (2026-12-09 to 2026-12-23), the kit v5.0 and `VISIBLE_PRODUCT_PLAN.md`.
This file is the **definition of finished**. AUTOPILOT's "FINISHED" now also needs every row below at `DONE` with proof.

## Rules (Kiro must follow, a test enforces them)
1. Status is one of `DONE`, `PARTIAL`, `NOT STARTED`, `BLOCKED: O-x` (waits for an owner item).
2. `DONE` needs proof in the row: a merged PR number **and** one of: a screenshot path, a test name, or a live URL. No proof, no `DONE`.
3. `PARTIAL` must say what is missing and which PR or task closes it.
4. Add `tests/owner-requests.test.mjs`: it fails when a row has a status outside the list, a `DONE` row has no PR and no proof, or a
   `PARTIAL` row has no closing task. It runs in `npm test`.
5. Update this file in the same PR that changes a row. Every report starts with the count: `owner requests DONE n / total`.
6. A new owner request is added as a new row **the same day**, before work on it starts.
7. Kiro re-reads this file at the start of every session.

## A. Product the owner can see (VISIBLE_PRODUCT_PLAN)

Verified against the code on 2026-12-23 (main `18623f5` plus the PRs named in each row). "Not live" is a deploy matter and is tracked in E5, not here.

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| A1 | Sign-up that does not stop at manual approval: email verification | BLOCKED: O18 | merged #91; `tests/family-device-browser.e2e.mjs` (sign-up, mail, verify, approved without staff). A real mail needs the email key typed on the server (O18) |
| A2 | Child signs in alone on the family device (avatar + code) | DONE | merged #91; `tests/family-device-browser.e2e.mjs`; `docs/execution/evidence/VP-1/who-ar-390.png`, `code-pad-ar-390.png` |
| A3 | Forgot / reset password | BLOCKED: O18 | merged #91; `tests/family-device-browser.e2e.mjs` (the `/forgot` page opens); the reset mail needs the email key (O18) |
| A4 | Real 404 page and 404 status | DONE | merged #91; `tests/family-device-browser.e2e.mjs`; `docs/execution/evidence/VP-1/not-found-en-1280.png` |
| A5 | No English labels on Arabic pages, no internal notes on public pages | DONE | merged #98; `tests/copy-lint.test.mjs` (INTERNAL_NOTES and eyebrow rules), `tests/brand-browser.e2e.mjs`; older pages: see A20 |
| A6 | Try 3 missions per world without an account | DONE | merged #95; `tests/trial-browser.e2e.mjs`; `docs/execution/evidence/VP-2/trial-player-ar-390.png` |
| A7 | Plans and prices (first version: Free, Child, Family) | PARTIAL | built in #97 and replaced on 2026-12-24 by the plans of H1; closed by VP-12 and VP-14 |
| A8 | Card payment through Mastercard Gateway (MPGS), Bank of Alexandria, not Paymob | BLOCKED: O19 | merged #97 behind `PAYMENTS_ENABLED` OFF; `tests/billing.test.mjs` against a gateway stand-in; needs the bank test details typed on the server and one test payment (O19) |
| A9 | One final logo, the best one | BLOCKED: O20 | merged #98; `docs/execution/evidence/VP-4/logo-sheet-1100.png`, `tests/usam-logo.test.mjs`; the owner must look and accept (O20) |
| A10 | New fonts, bigger icons, drawn world icons | DONE | merged #98; `tests/brand-browser.e2e.mjs`; `docs/execution/evidence/VP-4/worlds-en-1280.png` |
| A11 | Landing page rebuilt with real motion | DONE | merged #99; `tests/landing-browser.e2e.mjs` (one-time reveal, reduced motion); `docs/execution/evidence/VP-5/landing-en-1280.png`; Lighthouse mobile 93 |
| A12 | Companions drawn in colour with moods; look 6 to 15 chosen by the child with a slider (D37, G16); nicknames | PARTIAL | merged #100 (drawn, four moods, `docs/execution/evidence/VP-6/character-sheet.png`) and this PR (the slider on the guide page, `tests/companions-browser.e2e.mjs`). Missing: companion nicknames and the avatar maker, closed by T066 |
| A13 | Full journey: landing, sign-up, child, placement, child home, mission, reward, next step, parent summary | DONE | merged #102; `tests/journey-browser.e2e.mjs` (29 checks); `docs/execution/evidence/VP-7/child-home-en-1280.png`, `parent-week-en-1280.png` |
| A14 | Child home shows today's plan, reviews due, streak, level path | DONE | merged #102; `tests/journey-browser.e2e.mjs`, `tests/today.test.mjs`; `docs/execution/evidence/VP-7/child-home-ar-390.png` (the level of each of the seven worlds; the 24-level path is one tap away on each world) |
| A15 | Practice screen for the generators | BLOCKED: O16 | merged #102; `tests/practice-screen-browser.e2e.mjs`; stays closed until `GENERATED_PRACTICE` is ON and the generator record is run on the server (O16) |
| A16 | Public curriculum page with all worlds, levels, skills, sample missions and locks | DONE | merged #107: `tests/showcase-browser.e2e.mjs` (skills of a level, free sample link of each world, plan lock when payments are open); `docs/execution/evidence/VP-8/` screenshots |
| A17 | Admin "preview as child" for any mission | DONE | merged #107: `tests/content-admin.test.mjs` (scores and forgets), `tests/showcase-browser.e2e.mjs` (any band, nothing saved); `docs/execution/evidence/VP-8/admin-preview-en-1280.png` |
| A18 | Admin content dashboard (counts by world, level, band, type, status) | DONE | merged #107: `tests/content-admin.test.mjs` (the numbers add up), `tests/showcase-browser.e2e.mjs`; `docs/execution/evidence/VP-8/admin-dashboard-en-1280.png` |
| A19 | Demo family account and `FLAGS_TO_TURN_ON.md` | DONE | merged #109: `tests/demo-family.test.mjs`, `tests/showcase-browser.e2e.mjs`; `docs/execution/FLAGS_TO_TURN_ON.md` |
| A20 | Rebuild weak parts instead of patching (owner allowed) | PARTIAL | Rebuilt so far: public pages, sign-in, child shell home, landing, onboarding icons, companions, mission player v2. Still on the old design: `/app/worlds` list and the world pages of the five older worlds, progress, practice list, projects, stories, simulations, English lab, thinking lab, AI prompt lab, coding and age challenges, rewards, search, guardian children tabs, goals, recommendations, settings, admin studio and insights pages, moderator desk. Closed page by page by T070 |
| A21 | The engines visible to children and parents (mastery, review, next step, placement) | PARTIAL | Visible now: next step and reviews due on the child home (`docs/execution/evidence/VP-7/child-home-en-1280.png`), skills to review in the parent week (`parent-week-en-1280.png`), skill states in the level path (`tests/level-path-browser.e2e.mjs`), placement (`tests/journey-browser.e2e.mjs`). Missing: the review session screen and a mastery view for the child, closed by T071 |

## B. Content

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| B1 | All 2,688 missions visible on the platform | DONE | merged #90; `tests/catalog.test.mjs` (2,688 rows), `tests/catalog-browser.e2e.mjs`; `docs/execution/evidence/VP-10/curriculum-en-1280.png` |
| B2 | All 2,688 missions playable | PARTIAL | 1,232 / 2,688 merged (levels 1 to 11, #93 #94 #96 #101 #103 #108 #110 #111 #112 #113 and the level 11 PR; `tests/vp10-play-browser.e2e.mjs` plays every one); level 15 is in review, then levels 16 to 24 by VP-10 batches |
| B3 | Every mission built from its knowledge card and brief, science-based, with sources | PARTIAL | each built level has banks checked by `scripts/vp10/bank.mjs` against the cards, the same for the VP-10 batches of levels 6 to 24; sources per mission arrive with T022 |
| B4 | Missions published `draft`, `reviewed`, `published`, review of 10% per batch | PARTIAL | every published batch had two review rounds on 100% (seven reviewers per round), more than the 10% asked; the same for the VP-10 batches of levels 6 to 24 |
| B5 | Activity types not built yet use the nearest type, recorded and upgraded later | PARTIAL | recorded in OPEN_GAPS G40; upgraded when T045, T055, T057 land |
| B6 | Open-licence content library and stories (P-28, OSS list) | NOT STARTED | T054 |

## C. Characters, voices, design (owner decisions G16, G17, D-UI-1)

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| C1 | About 7 living, customizable companions with reactions, nicknames and their own voices | PARTIAL | drawn 2D with moods and a look slider (A12); the living avatar system T065, the avatar maker T066 |
| C2 | Voices only from existing open-source pretrained models on our server, child-like Arabic and English, licence checked (G17) | NOT STARTED | T033, T034, T059 to T061 |
| C3 | Every page improved with the 7 UI tools as checks (ThinkUI, Uizze, Taste Skill, Emil, Vercel guidelines, Impeccable, Make Interfaces Feel Better) | PARTIAL | the UI gate runs on every PR (`npm run ui:gate:ci`); pages done are listed in A20; the rest T070 |
| C4 | Design system as code (tokens, components) | PARTIAL | tokens and the token lint exist (`scripts/ui-gate/token-lint.mjs`); finish in T070 |
| C5 | Brand palette and fonts (D-UI-1) | BLOCKED: O20 | decided and merged in #98 (`src/brand.css`); the owner must look and accept (O20) |

## D. Platform, admin, engines (kit v5 tasks)

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| D1 | All 76 kit tasks T001 to T076 | PARTIAL | `KIT_TRACKER.md` on 2026-12-23: 10 done, 10 partial (T005, T012 to T020), 56 not started (T021 to T076) |
| D2 | Admin slot per engine to add an API key or model later (bindings, vault) | BLOCKED: O11 | T016 and T017 merged (`tests/admin-control-browser.e2e.mjs`); the vault needs `VAULT_MASTER_KEY` on the server (O11) |
| D3 | Content factory on the server with checks and the checker of checkers | NOT STARTED | T022 to T032 |
| D4 | Everything runs on EC2, nothing on the owner's PC | DONE | merged #104; `grep` of `scripts`, `server`, `src`, `deploy` finds no path or step that needs the owner's PC; the factory is a server process (T071 and the tech rule); `tests/dockerfile-src-copy.test.mjs` |
| D5 | Child safety: distress words alert guardian and moderator, calm message with helpline 16000 | BLOCKED: O10 | merged #87; `tests/distress-browser.e2e.mjs`; flag `DISTRESS_SCREEN` stays OFF until the owner tests it (O10, decided 2026-12-21) |
| D6 | Parent dashboard v2, weekly summary | PARTIAL | the week summary is merged #102 (`tests/week-summary.test.mjs`); the dashboard v2 and the weekly email are T073 |
| D7 | Offline (PWA), certificates, launch gate | NOT STARTED | T074 to T076 |
| D8 | 30 features list in VISIBLE_PRODUCT_PLAN section 3 | PARTIAL | 9 DONE, 6 PARTIAL, 12 NOT STARTED, 3 BLOCKED of 30 (table below); the rest close with VP-8 and T045 to T075 |

### D8: the 30 features, one status each (checked against the code on 2026-12-23)

| # | Feature | Status | Proof / closing task |
|---|---|---|---|
| 1 | Email verification instead of manual approval | BLOCKED: O18 | A1 |
| 2 | Child sign-in by avatar and code | DONE | A2 |
| 3 | Forgot and reset password | BLOCKED: O18 | A3 |
| 4 | "Who is learning?" family switcher | DONE | merged #91; `tests/family-device-browser.e2e.mjs` |
| 5 | Try 3 missions per world without an account | DONE | A6 |
| 6 | Free level per world, then plans | DONE | merged #97; `tests/billing-browser.e2e.mjs` (level 2 locked, calm message) |
| 7 | Plans and card payment through MPGS | BLOCKED: O19 | A8 |
| 8 | Gift a plan or a code (coupon) | NOT STARTED | P-65, closed by T073 |
| 9 | Public curriculum explorer with sample missions | DONE | A16 |
| 10 | Admin "preview as child" | DONE | A17 |
| 11 | Today's plan on the child home | DONE | merged #102; `tests/today.test.mjs` |
| 12 | Reviews due today (FSRS) | PARTIAL | the count and link are on the home (#102); the review session screen is T071 |
| 13 | Skill map the child understands (stars per skill) | PARTIAL | skill states in the level path (T013 partial); stars and the child's map T071 |
| 14 | Daily streak with a freeze day, no shame on a missed day | PARTIAL | the streak is shown, hidden at 0 (#102); the freeze day screen T068 |
| 15 | Weekly parent email | PARTIAL | the week screen is merged #102; the email T073 |
| 16 | Parent screen time limits and quiet hours | DONE | exists since the first release; `tests/api.test.mjs` (time limits); the guardian safety tab |
| 17 | Read aloud for every mission text | NOT STARTED | T059 (the older runner has a browser voice only) |
| 18 | Arabic diacritics toggle for young readers | NOT STARTED | T070 |
| 19 | Offline missions on the phone (PWA) | NOT STARTED | T074 (the manifest and icons exist from #98) |
| 20 | Certificates and a shareable private portfolio | NOT STARTED | T075 |
| 21 | Projects gallery inside the family only | DONE | exists (`/app/projects`, sidebar); private by design; `tests/api.test.mjs` |
| 22 | Avatar maker and companion choice | PARTIAL | companion choice and the look slider are done (A12); the maker T066 |
| 23 | "My island" room that grows with learning | NOT STARTED | T067 |
| 24 | Badges with clear criteria (Open Badges 3.0 data) | NOT STARTED | T068 (four simple achievements exist) |
| 25 | Live tutor with Socratic hints and red-team tests | NOT STARTED | T072 |
| 26 | Blocks to Python path for coding | NOT STARTED | T045 to T047 |
| 27 | Math with manipulatives | NOT STARTED | T048 |
| 28 | Train a model in the browser | NOT STARTED | T051 |
| 29 | Story branching with ink | NOT STARTED | T057 |
| 30 | Accessibility settings: bigger text, dyslexia spacing, reduced motion, high contrast | PARTIAL | reduced motion is honoured everywhere (every PR tests it); bigger text, spacing and contrast settings T070 |

## E. GitHub, CI and deploy

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| E1 | GitHub report first, then fix the failure emails | DONE | report 2026-12-17; merged #84 https://github.com/mohamedsaber3108/New_Kids/pull/84 |
| E2 | Branches then merge, never push to main | DONE | every PR since #74 (latest merged #104); all merges are squash merges of PR branches https://github.com/mohamedsaber3108/New_Kids/pulls?q=is%3Apr+is%3Amerged |
| E3 | Fast CI under the 45 min limit | DONE | merged #84; a recent run https://github.com/mohamedsaber3108/New_Kids/actions/runs/51155478242 finished in about 10 minutes |
| E4 | No flaky tests on main | DONE | merged #105; `tests/billing-browser.e2e.mjs` (the delayed-data focus case), `docs/execution/evidence/FLAKY-BROWSER.md` (three causes; 24 of 24 and 20 of 20 passes in a row under full CPU load); `verify` on main green on `6271806` and the commits after it |
| E5 | Deploy that works: one command in the chat, ending with DEPLOY OK | PARTIAL | `deploy/now.sh` exists; the owner is deploying `6013803` on 2026-12-23; DONE when the result is recorded in `DEPLOY_LOG.md` by the next docs PR |
| E6 | Automatic nightly deploy | BLOCKED: O2 | scripts are on the server; the owner setup steps remain |
| E7 | Kiro never stops until everything is finished; every report says what is left | PARTIAL | this file is the stop condition; every report starts with the two counts and ends with DEPLOY NOW or NO DEPLOY NEEDED; stays open until every row is DONE (closed by the last PR of VP-10 and T076) |
| E8 | Disk on the build box (96% full) | BLOCKED: O5 | the owner decides the spend |

## H. Owner orders of 2026-12-24 (upgrade kit v6.1)

Phases, steps and specs are in `docs/execution/v6/`. Row ids use H because G is used by OPEN_GAPS.

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| H1 | New plans Free, Plus, Pro and Max with the prices of 2026-12-24, for each child, with a sibling discount | NOT STARTED | VP-12 |
| H2 | Admin changes every price, limit and feature of a plan, adds a plan and restores an old version, without a release | NOT STARTED | VP-12 |
| H3 | The dollar price is the base; Egypt has its own price; every other currency is converted from the dollar | NOT STARTED | VP-13 |
| H4 | The new plans on the landing page and the pricing page, showing only what works | NOT STARTED | VP-14 |
| H5 | Seven worlds and one true number on every page; search engines can read the site | DONE | #118, steps 02 and 06; `tests/finished-missions.test.mjs`, `tests/public-head.test.mjs`, `docs/execution/evidence/v6/phase1-child-375-ar.jpg` |
| H6 | Each world plays differently: variety rules for every new level | PARTIAL | The variety check runs in the tests and level 1 follows it. Levels 2 to 14 are listed exceptions until repaired, VP-11; `tests/vp10-missions.test.mjs` |
| H7 | A real game or project in every level, and the grand project | NOT STARTED | VP-15 |
| H8 | Better delivery inside a mission: hint ladder, another explanation, mistake cards, teach a grown-up | DONE | VP-16 | #120; `tests/help-and-mistakes.test.mjs`; `tests/help-and-mistakes-browser.e2e.mjs`; `docs/execution/evidence/v6/phase2-mistakes-375-ar.jpg` |
| H9 | Assessments, the thinking map and a monthly report worth reading | NOT STARTED | VP-17 |
| H10 | Azouz manages the journey, explains what he did and follows the permission ladder | NOT STARTED | VP-18 |
| H11 | Family and growth features: family mission, siblings, book, gifts, pause, referral | NOT STARTED | VP-19 |
| H12 | Live Azouz with guardrails, no model of our own | BLOCKED: O22 | VP-20; waits for the legal answer, the vault key (O11) and the owner |
| H13 | Payments through Bank of Alexandria as the last step, with the new plans | BLOCKED: O23 | VP-21; waits for the bank answers, O19 and O21 |
| H14 | The B2C part | BLOCKED: O24 | the owner will send more files; no work before that |
| H15 | A finished mission counts everywhere: XP, badges, daily goal, family summary, monthly report | DONE | #118, step 03; `tests/finished-missions.test.mjs` |
| H16 | A child starts at a level that fits their age, also from 11 to 15 | DONE | #118, step 04; `tests/finished-missions.test.mjs` |
| H17 | Clean pages: Arabic names, an empty add-child form, the Azouz button covers nothing | PARTIAL | #118, step 05: names, the empty form, the Azouz button and rounded minutes are done; an automatic check for Latin words on Arabic pages is missing, closed by VP-22 |
| H18 | The mission screen fits a child: calm, touch in place of dropdown lists | DONE | #119, step 07 and 08, flag PLAYER_V3; `tests/player3-browser.e2e.mjs` |
| H19 | The reason after every answer | DONE | #119, step 09; `tests/player3.test.mjs` |
| H20 | Pictures drawn from data, and read it to me | DONE | #119, step 10 and 11; `tests/player3.test.mjs` |
| H21 | Levels 1 to 14 repaired with the new recipe, level 1 first | PARTIAL | Level 1 is rebuilt in the seven worlds. Levels 2 to 14 wait for the content track, VP-23; `tests/mission-versions.test.mjs` |

## F. Owner items still open (from OWNER_NEEDED.md)

Keep this short list in sync with OWNER_NEEDED: O2 auto deploy, O11 vault key, O18 email key, O19 bank details, O20 look at the logo,
O15 catalog types, O16 generators record, and the flags to turn on. In every report, list only the ones that block a row above.
