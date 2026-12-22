# VP-7 plan: the learner journey from first visit to learning

## Goal
A parent and a child can walk the whole path in the browser: landing, sign-up, verify the email, add a child (the age gives the band), the child comes in with the family code, onboarding, placement, the child's home, a mission in the v2 player, the reward and the next step, and the parent sees the week. One browser test walks it.

## Files
`server/routes/today.mjs` (new), `server/routes/week-summary.mjs` (new), `server/app.mjs`, `src/child-home.jsx` and `.css` (new), `src/week-summary.jsx` (new), `src/practice-screen.jsx` and `.css` (new), `src/main.jsx` (the old home body is deleted; onboarding uses drawn icons), `src/operations.jsx`, `src/placement.jsx`, `src/mission-player-v2/index.jsx` and `.css`, `src/companions.css`, `tests/today.test.mjs`, `tests/week-summary.test.mjs`, `tests/practice-screen.test.mjs`, `tests/journey-browser.e2e.mjs`, `tests/practice-screen-browser.e2e.mjs`, `package.json`, `docs/execution/**`

## Data / Flags
No table, no migration. Two read-only routes: `GET /api/learner/today` (child) and `GET /api/parents/week` (parent, own children only). No new flag: the generated practice screen uses the existing `GENERATED_PRACTICE` (OFF).

## Decisions taken (and why)
- Today's step is the first unfinished v2 mission of the skill the next-best-action rules name; with no such skill, the first unfinished mission of the world the placement chose; then the first unfinished mission. A mission is finished when every step has a correct answer. Missions the plan gate closes (a free family beyond level 1) are skipped.
- Days in a row counts days with an answer, a completion or a review, and today is not required (yesterday still counts). No loss wording.
- Time worked is the sum of gaps under five minutes between events, shown as "about".
- No `CURRICULUM_V2` flag: all seven worlds and the 24 levels are already shown, and VP-10 publishes content mission by mission.
- Missions from the CMS (G10, T071) are not part of this PR.

## Tests
`today.test`, `week-summary.test`, `practice-screen.test` (unit and API), `journey-browser.e2e` (28 checks), `practice-screen-browser.e2e` (9 checks).

## Acceptance map
- Walk from landing to the parent's week in one browser test: `journey-browser`.
- Child home shows today's plan, reviews due, days in a row, the seven worlds, the companion: `journey-browser`, `today.test`.
- Mission, reward and reflection, next best action: `journey-browser` (the v2 mission has its own reflect step; the done screen shows the day's goal and the next step).
- Parent sees what was learned this week, what needs review, time spent, the next step: `week-summary.test`, `journey-browser`.
- Generated practice gets its child screen behind `GENERATED_PRACTICE`: `practice-screen-browser`, `practice-screen.test`.

## Rollback
Revert the PR. No data.

## Decisions needed
none
