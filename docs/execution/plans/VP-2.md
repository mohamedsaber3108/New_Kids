# VP-2 plan: free trial without an account

## Goal
A visitor with no account plays 3 real missions in every world in the same mission player. Progress stays in the browser. After the third mission of a world: "Save your progress: ask a parent to create a free account".

## Files
`server/routes/trial.mjs`, `server/app.mjs`, `server/spa-routes.mjs`, `src/trial.jsx`, `src/trial.css`, `src/trial-strip.jsx`, `src/mission-player-v2/index.jsx`, `src/main.jsx`, `src/public-journey.jsx`, `src/landing-hero.jsx`, `src/landing.css`, `src/catalog.jsx`, `src/catalog.css`, `tests/trial.test.mjs`, `tests/trial-browser.e2e.mjs`, `tests/helpers/answer-step.mjs`, `tests/vp10-play-browser.e2e.mjs`, `tests/spa-routes.test.mjs`, `scripts/verify-routes.mjs`, `scripts/smoke.mjs`, `package.json`, `docs/execution/**`

## Data
No table, no migration. The trial set is the first 3 `learn` missions of level 1 of each world (`<domain>.L01.s1..s3-learn-1`). The browser keeps `usam-trial-v1` in localStorage: a list of finished mission ids.

## Flags
None. The trial is public by design and stores nothing.

## Tests
- `tests/trial.test.mjs`: the list (7 worlds x 3), no keys in the public view, other missions are 404, scoring on the server, no row written, origin check, bad input, rate limit.
- `tests/trial-browser.e2e.mjs`: three full plays in a browser, the save screen, progress after reload, no child route called, no cookie, no stored row, 404 status, keyboard, Arabic at 390 px.
- `tests/spa-routes.test.mjs`: `/try` addresses.

## Acceptance map
- "Try 3 missions" on `/worlds`: `trial-browser` (strip with 7 links).
- real missions without an account: `trial-browser` (three plays) and `trial.test` (scoring).
- progress only in the browser: `trial-browser` (localStorage, no cookie, no rows).
- save-progress screen after the third: `trial-browser`.
- landing mini-mission leads to the real missions: link `/try` under the mini-mission.

## Rollback
Revert the PR. No data to undo.

## Decisions needed
none
