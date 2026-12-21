# Evidence GAP-T014: the distress screen for a child's free text (owner decision O10, gap G20)

Plan: `docs/execution/plans/GAP-T014.md`. Branch `kit/t014-p-34-distress`, PR 87. Migration 26 (ledger row owner T014). Flag `DISTRESS_SCREEN`, OFF. Tracker row: GAP-T014.

## Acceptance
- **Guardian told the type only, never the child's words:** `tests/distress-screen.test.mjs` (notice has a kind and no text; the email holds no name and no words; the overview and the data export hold the notice without text).
- **Moderator queue gets the text, marked urgent, first:** same file ("urgent first, although it is newer"); the browser test checks the URGENT tag in the list and on the case page.
- **Danger or abuse words do not go to the guardian** (the adult may be the danger): same file ("danger or abuse ... the guardian is NOT").
- **Child sees the calm message and the helpline 16000, no penalty, no mastery change, no AI call, the companion message is not stored:** same file (including the refused-request cases, the 4xx answers carry `support`) and `tests/distress-browser.e2e.mjs` (AR at 390 px and EN at 1280 px).
- **Flag OFF changes nothing:** same file.
- **A more serious class is never hidden by the hour window:** same file.
- **Retention and deletion:** urgent text removed 30 days after resolve, read notices after 90 days (`cleanupExpired`); deleting a child deletes its urgent reports with an audit line (`tests/child-data-rights.test.mjs`, `tests/distress-screen.test.mjs`).
- **Word lists:** `tests/distress-words.test.mjs` and the corpus `tests/distress-corpus.test.mjs` (Arabic, Egyptian dialect, English, Arabizi; jokes, places and skills must not trigger; no known misses).
- **Accessible dialog:** `tests/distress-browser.e2e.mjs` checks `aria-modal`, inert page, Tab stays inside, a second event does not stack, call link, 390x500 reachable, Escape closes, focus returns.
- Not done here, listed in `docs/execution/OPEN_GAPS.md` G37: the moderator safety unit (T041), what a guardian sees of a saved project (T073), a review of the word lists by an Arabic child-safety reader (owner, O10).

## Tests
Before (main `de2f5b5`): 847 tests, 845 pass, 2 pending. After, `npm test`: `# tests 866`, `# pass 864`, `# fail 0`.
- `npm run test:e2e`: JOURNEY 18/0, COMPREHENSIVE 50/0, CONTENT PARITY 457/0, ROLES 75/0 (passed/failed).
- `npm run verify:browser`: BROWSER 50/0, LEVEL PATH 14/0, MISSION PLAYER 11/0, BATCH 2 15/0, BATCH 3 14/0, CMS 10/0, ADMIN CONTROL 54/0, DISTRESS SCREEN 30/0.
- `npm run lint`: 0 errors, 15 warnings (same as before). `npm run ui:gate:ci`: CSS 24.2 KB of 50 KB; fonts 511.4 KB over the 120 KB budget (known, P2 until UI-22).
- `node scripts/record-generator-runs.mjs --dry`: ALL 11 GENERATORS PASS.
- A bug found on the way by the property test: `gen.code.debug_fix` could offer a swap of two lines as a wrong option while it gave the right output in the second runner (3 of about 4000 random seeds). Fixed by rejecting a wrong option unless both runners fail it; regression test in `tests/generators-code.test.mjs`; 4000 new random seeds then gave 0 failures.

## Reviewers
### appsec-reviewer: NEEDS WORK → fixed in 79f4a31
Hour-window severity bypass, joke filter, invisible characters, evidence window, error handling split, support on 4xx: all fixed and tested.
### privacy-reviewer: NEEDS WORK → fixed in 79f4a31
Danger not sent to the guardian, corpus, retention, wording, trigger audit line, urgent staff alert without text: all fixed and tested. The wording, the helpline confirmation and a DPIA note are owner items (O10).
### accessibility-reviewer: NEEDS WORK → fixed in 3047aa8
Modal semantics, inert page, focus return, Escape, `aria-describedby`, call link only for a plain number, small screens, only for a learner, border token: all fixed; each is a check in the browser test.
### testing-reality-checker: NEEDS WORK → fixed in the commit that follows e4e2fed
- `server/app.mjs` hour window: danger after self harm inside an hour was dropped (rank compare). Fixed: one report per class; test "self harm and danger are separate classes".
- `server/engines/safety/distress.mjs` scan limit: a phrase after 5000 characters, in the 61st string or 6 levels deep was not read. Fixed: no depth limit, 400 strings, 20000 characters; test "the whole request is read" (also checks the moderator window holds the match).
- no-mastery proof used the companion only. Fixed: test "a scored route" runs a SIMULATION_CASE with a sad reflection and compares score, XP, mastery and table counts with an ordinary reflection.
- Guardian sees a saved project's text (older design): already G37, closers T041 and T073; left open on purpose and told to the owner.
- Fail open on an unexpected screen error: added to G37 (5).

## Rollback
`rollbackMigration(db, 26)`; flag `DISTRESS_SCREEN` stays OFF (default); revert the PR. The debug_fix change only makes the generator stricter.

## UI gate
`npm run ui:gate:ci` as above; the new CSS uses tokens only.

## Checker
`kiro_checker` is built for T### branches. Run on this gap PR it reports the structural items that belong to a gap PR (branch name `kit/t014-p-34-distress`, files outside the T014 plan, because the plan of this PR is `GAP-T014.md`) and items that were already in the files before this PR (Arabic-Indic digits in `src/guardian-details.jsx`, colours and px sizes in `src/styles.css`); two hits are the detection words themselves (`فاشل` as a word to detect, and a test that Arabic digits are normalised). Migration 26 is now in the ledger under T014. CI does not run the checker.
