# VP-7 evidence: the learner journey from first visit to learning

## What a child or parent can now do
- A parent signs up, verifies the email, adds a child, sets the family code. The child enters with the code, answers onboarding (drawn guides and world icons) and the placement, and lands on a home with today's step, days in a row, the goal of the day, reviews ready, and the seven worlds with progress.
- The child starts the step, plays the mission, sees the reward line and the next step, and goes home; the plan has moved on.
- The parent sees the week for each child: what was finished, about how long, what is ready to look at again, the next step.
- With `GENERATED_PRACTICE` on, a child has a practice screen with one question at a time; a free family that used its items for the day sees a calm message.

## Tests
- `npm test` in a clean worktree: 1025 tests, 1023 pass, 0 fail, 2 todo (new: `today.test` 8, `week-summary.test` 5, `practice-screen.test` 3).
- `node tests/journey-browser.e2e.mjs`: JOURNEY 29 passed, 0 failed (landing to the parent's week, English 1280 px, then the home in Arabic at 390 px).
- `node tests/practice-screen-browser.e2e.mjs`: PRACTICE SCREEN 9 passed, 0 failed.
- `npm run verify:browser`: every line green (BROWSER 50, LEVEL PATH 17, MISSION PLAYER 11 / 15 / 14, CMS 10, ADMIN CONTROL 54, DISTRESS 30, CATALOG 38, FAMILY DEVICE 23, VP-10 PLAY 114, TRIAL 32, BILLING 25, BRAND 32, LANDING 27, COMPANIONS 21, JOURNEY 29, PRACTICE SCREEN 9).
- `npm run lint`: 0 errors, 17 warnings (unchanged). `npm run ui:gate:ci`: 0 blocking. Token lint 0.

## Acceptance
| Line | Proof |
|---|---|
| One browser test walks landing to the parent summary | `journey-browser` |
| Child home: today's plan, reviews, streak, level path per world, companions | `journey-browser`, `today.test` |
| Mission, reward and reflection, next best action | `journey-browser` (mission ends with reflect; done screen shows goal and next step) |
| Parent home: learned this week, review, time, next step | `week-summary.test`, `journey-browser` |
| Generated practice child screen behind the flag | `practice-screen-browser`, `practice-screen.test` |
| Missions from the CMS for the child (G10) | not done here; open in G10, closes with T071 |
| `CURRICULUM_V2` flag | not added: the seven worlds and 24 levels are already shown |

Screenshots: `docs/execution/evidence/VP-7/` (`child-home-en-1280.png`, `child-home-ar-390.png`, `mission-done-en-1280.png`, `parent-week-en-1280.png`, `practice-en-390.png`).

## Reviewers
One read-only reviewer (`docs/execution/evidence/VP-7.review1.txt`): 2 serious, 11 minor. Fixed: the mission player kept the finished state when the child went from one mission to the next (the player is now keyed by mission, and the journey test plays the next step); a replayed step no longer counts as finished again (completion is the time of the first "completed" event); a closed plan is told apart from a finished child (calm "ask a parent" line); the streak is hidden at 0 and said right in both languages; numbers keep their order in Arabic; double submit and rate limit on the practice screen; `aria-pressed` on onboarding choices; the plan gate is read once per level. Left open on purpose, in OPEN_GAPS G44: days are counted by the UTC calendar day, the practice screen is single-choice only.

## Rollback
Revert the PR. No data, no migration.
