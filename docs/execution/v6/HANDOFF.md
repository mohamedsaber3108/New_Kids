# Handoff from Claude to Kiro, 2026-12-25 04:50 UTC

Claude built phase 1 and most of phase 2 while your credits were out, then stopped on the owner's order. Continue from here. Do not rebuild anything marked done.

## Where each step stands

| Steps | State | Where |
|---|---|---|
| 01 to 06 (phase 1) | MERGED to main | #118 |
| 07, 08, 09, 10, 11, 12, 14 | BUILT, pull request open, CI was still running when this was written | #119, branch `kit/v6-phase-2`, commit `63ebbd90` |
| 16, 17 | CODE WRITTEN, 5 unit tests still fail, no pull request | branch `kit/v6-step-16`, stacked on #119 |
| 13 (levels 15 and up), 15 (repair of levels 2 to 14) | NOT STARTED | content track |
| 18 to 22 (phase 3), 23 to 30 (phase 4), 31 to 36 (phase 5) | NOT STARTED | read `phases/PHASE_3.md` first |
| 37 and the live part of 38 (phase 6) | NOT STARTED, blocked on the owner's answers | O11, O22 for 37; O19, O21, O23 for 38 |

Step 14 was done before step 13 on purpose: level 1 is what every child sees first.
Missions playable: 1,568 of 2,688 (levels 1 to 14). Claude deployed nothing. All new flags are OFF.

## Do this first, in this order

1. **#119.** When its CI is green on the last commit, squash merge it. If a check is red, fix it on `kit/v6-phase-2`. Before it was opened, the unit tests (after one allow-list fix in `tests/trial.test.mjs`), lint and a level 1 play test passed locally.
2. **Move the second branch.** After the squash merge:
   `git fetch origin && git checkout kit/v6-step-16 && git rebase --onto origin/main 63ebbd90`
   Keep `63ebbd90` in this command even if you added commits to `kit/v6-phase-2`: it is the point where the two branches split.
3. **Fix the 5 unit tests of steps 16 and 17.** The last full run was 1,195 pass and 5 fail. Each one is a list that does not know the new table, column or flags:
   - `tests/child-data-rights.test.mjs`, two tests: seed a row of `mistake_cards` and classify it as exported. The export key is `mistakeCards`, next to `reviewItems` (`missionId`, `step`, `due`, `createdAt`).
   - `tests/demo-family.test.mjs`: add rows to `docs/execution/FLAGS_TO_TURN_ON.md` for `HINT_LADDER`, `CONFIDENCE_TAP`, `MISTAKE_CARDS`, `AZOUZ_MISTAKE`, `TEACH_BACK`. Copy the form of the `PLAYER_V3` row.
   - The test "control center flags": add the same five flags to its expected list.
   - `tests/practice-api.test.mjs`, about line 84: add the column `azouz` to the expected columns. It holds the wrong option Azouz picked, not the key.
4. **Look at one thing in the browser.** In the evidence picture `phase2-mistakes-375-ar.jpg` the page `/app/mistakes` was at the footer after a click from the child home. Check whether the page opens at the top; fix it if it does not, then take the picture again. The browser test of steps 16 and 17 passed (21 checks). The game "Azouz's mistake" has an API test only: play it once in the browser.
5. Set row H8 in `OWNER_REQUESTS_CHECKLIST.md`, run the scope check with `--step 16,17`, open the pull request for steps 16 and 17, and go on to phase 3, step 18.

## What the new code does

- `PLAYER_V3`: the new mission page (`src/mission-player-v2/player3.jsx`, `touch.jsx`). The first player stays while the flag is off.
- Reasons and similar questions: `server/engines/activities/reason.mjs`. Pictures: `src/visuals/`, `server/engines/activities/visual.mjs`.
- Second recipe: `scripts/vp10/recipe2.mjs`; examples of the card types in `docs/execution/vp10-bank-brief.md`. Check with `node scripts/vp10/variety.mjs`. Levels 2 to 14 are listed exceptions there until repaired. Every new level must use this recipe.
- Migration 31 (mission versions) is in #119 and migration 32 (mistake cards) is on `kit/v6-step-16`. **The next free number is 33**, also where a phase file says something else.
- Steps 16 and 17: `server/engines/activities/help.mjs`, `server/routes/mistakes.mjs`, `src/mission-player-v2/mistakes.jsx`, `src/play-config.js`. `HINT_LADDER` works only with `PLAYER_V3`. `AZOUZ_MISTAKE` works only with `GENERATED_PRACTICE`, and only for skills whose generator is switched on.
- `tests/helpers/answer-step.mjs` answers the activity types of the built levels in both players. Use it in new browser tests.

## Known gaps

- `/app/practice` and `/app/challenges` still use the older five-world content, and `/app/leaderboard` still shows rewards.
- H17 is partial: the check for Latin words in Arabic text (VP-22) is missing.
- The rebuilt level 1 has no flag: it goes live with the first deploy after #119. A child in the middle of a level 1 mission starts that mission again and sees a kind sentence. Finished missions stay finished.

## Limits that stay

No deploy, no flag turned on in production and no payment key without the owner. At most two open pull requests, merge only on green CI, never push to main. The owner types bank credentials on the server only. The sibling discount of 40% is provisional until the owner confirms it.
