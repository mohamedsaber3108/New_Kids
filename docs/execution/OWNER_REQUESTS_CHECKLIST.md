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

| # | Request | Status (2026-12-23, to be verified by Kiro) | Proof / what is missing |
|---|---|---|---|
| A1 | Sign-up that does not stop at manual approval: email verification | PARTIAL | merged #91; works only after the owner puts an email key on the server (O18); deploy pending |
| A2 | Child signs in alone on the family device (avatar + code) | PARTIAL | merged #91; not live yet |
| A3 | Forgot / reset password | PARTIAL | merged #91 (needs email, O18); not live |
| A4 | Real 404 page and 404 status | PARTIAL | merged #91; not live |
| A5 | No English labels on Arabic pages, no internal notes on public pages | PARTIAL | merged #98; not live; add a copy-lint test if missing |
| A6 | Try 3 missions per world without an account | PARTIAL | merged #95; not live |
| A7 | Plans and prices: Free, Child 199/1,990 EGP, Family 299/2,990 EGP | PARTIAL | merged #97; not live |
| A8 | Card payment through Mastercard Gateway (MPGS), Bank of Alexandria, not Paymob | BLOCKED: O19 | merged #97 behind `PAYMENTS_ENABLED` OFF; needs the bank test details typed on the server and one test payment |
| A9 | One final logo, the best one | PARTIAL | merged #98; owner has not seen it live yet (O20) |
| A10 | New fonts, bigger icons, drawn world icons | PARTIAL | merged #98; not live |
| A11 | Landing page rebuilt with real motion | PARTIAL | merged #99; not live |
| A12 | Companions drawn in colour with moods, look by age 6 to 15 chosen by the child (G16) | PARTIAL | merged #100; check the age slider and nicknames; not live |
| A13 | Full journey: landing → sign-up → child → placement → child home → mission → reward → next step → parent summary | PARTIAL | merged #102 with one journey test; not live |
| A14 | Child home shows today's plan, reviews due, streak, level path | PARTIAL | merged #102; not live |
| A15 | Practice screen for the generators | PARTIAL | merged #102; flag `GENERATED_PRACTICE` OFF (O16) |
| A16 | Public curriculum page with all worlds, levels, skills, sample missions and locks | NOT STARTED | VP-8 |
| A17 | Admin "preview as child" for any mission | NOT STARTED | VP-8 |
| A18 | Admin content dashboard (counts by world, level, band, type, status) | NOT STARTED | VP-8 |
| A19 | Demo family account and `FLAGS_TO_TURN_ON.md` | NOT STARTED | VP-9 |
| A20 | Rebuild weak parts instead of patching (owner allowed) | PARTIAL | list in this row every screen still on the old design and its PR |
| A21 | The engines visible to children and parents (mastery, review, next step, placement) | PARTIAL | #102; prove with screenshots of each engine's effect |

## B. Content

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| B1 | All 2,688 missions visible on the platform | PARTIAL | #90 merged (all briefs visible as planned); not live |
| B2 | All 2,688 missions playable | PARTIAL | 448 / 2,688 merged (L01 to L04); L05 in #103 (560); L06 to L24 not started |
| B3 | Every mission built from its knowledge card and brief, science-based, with sources | PARTIAL | follows B2 |
| B4 | Missions published `draft → reviewed → published`, review of 10% per batch | PARTIAL | follows B2 |
| B5 | Activity types not built yet use the nearest type, recorded and upgraded later | PARTIAL | list in OPEN_GAPS |
| B6 | Open-licence content library and stories (P-28, OSS list) | NOT STARTED | T054 |

## C. Characters, voices, design (owner decisions G16, G17, D-UI-1)

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| C1 | About 7 living, customizable companions with reactions, nicknames and their own voices | PARTIAL | drawn 2D in #100; living avatar system T065, avatar maker T066 |
| C2 | Voices only from existing open-source pretrained models on our server, child-like Arabic and English, licence checked (G17) | NOT STARTED | T033, T034, T059 to T061 |
| C3 | Every page improved with the 7 UI tools as checks (ThinkUI, Uizze, Taste Skill, Emil, Vercel guidelines, Impeccable, Make Interfaces Feel Better) | PARTIAL | landing done; all pages T070 |
| C4 | Design system as code (tokens, components) | PARTIAL | tokens exist; finish in T070 |
| C5 | Brand palette and fonts (D-UI-1) | PARTIAL | decided in VP-4 (#98); owner to look (O20) |

## D. Platform, admin, engines (kit v5 tasks)

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| D1 | All 76 kit tasks T001 to T076 | PARTIAL | read KIT_TRACKER.md: give done / partial / not started |
| D2 | Admin slot per engine to add an API key or model later (bindings, vault) | PARTIAL | T016, T017 merged; vault needs `VAULT_MASTER_KEY` (O11) |
| D3 | Content factory on the server with checks and the checker of checkers | NOT STARTED | T022 to T032 |
| D4 | Everything runs on EC2, nothing on the owner's PC | DONE when confirmed | confirm no step asks the owner's PC to run code |
| D5 | Child safety: distress words alert guardian and moderator, calm message with helpline 16000 | PARTIAL | #87 merged, flag `DISTRESS_SCREEN` OFF, not live |
| D6 | Parent dashboard v2, weekly summary | PARTIAL | #102 week summary; T073 |
| D7 | Offline (PWA), certificates, launch gate | NOT STARTED | T074 to T076 |
| D8 | 30 features list in VISIBLE_PRODUCT_PLAN §3 | PARTIAL | give a status per feature in a sub-table here |

## E. GitHub, CI and deploy

| # | Request | Status | Proof / what is missing |
|---|---|---|---|
| E1 | GitHub report first, then fix the failure emails | DONE | report 2026-12-17; CI parallel #84 |
| E2 | Branches then merge, never push to main | DONE | every PR since #74 |
| E3 | Fast CI under the 45 min limit | DONE | #84, about 7.5 min |
| E4 | No flaky tests on main | PARTIAL | main failed on 21a6ee1 (Live AI checkbox, 2 checks) and 91c7423 (focus on heading after result). Find the cause, fix, prove 20 passes |
| E5 | Deploy that works: one command in the chat, ending with DEPLOY OK | PARTIAL | `deploy/now.sh` exists; live is still 27c159c; next deploy must bring #89 to #102 live |
| E6 | Automatic nightly deploy | BLOCKED: O2 | scripts on the server; owner setup steps |
| E7 | Kiro never stops until everything is finished; every report says what is left | PARTIAL | Kiro was idle from 2026-12-22 23:44; this file is now the stop condition |
| E8 | Disk on the build box (96% full) | BLOCKED: O5 | |

## F. Owner items still open (from OWNER_NEEDED.md)

Keep this short list in sync with OWNER_NEEDED: O2 auto deploy, O11 vault key, O18 email key, O19 bank details, O20 look at the logo,
O15 catalog types, O16 generators record, and the flags to turn on. In every report, list only the ones that block a row above.
