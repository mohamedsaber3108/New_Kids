# VP-2: free trial without an account

missions playable 224 / 2688 (8.3%). A visitor can now try 3 real missions in each of the 7 worlds with no account.

## What a child or parent can do now
- Open `/worlds` and press "Try <world>" (7 links), or open `/try`.
- Play 3 real missions per world in the mission player. Answers are scored on the server; nothing is stored there.
- See "Done" marks after a reload (kept in this browser only).
- After the third mission: "Save your progress" with a link to sign up as a parent.
- A level 1 trial mission in `/curriculum` has "Try it without an account".

## Screenshots (`docs/execution/evidence/VP-2/`)
- `worlds-strip-ar-390.png`: the "Try 3 missions" strip on `/worlds` (Arabic, 390 px)
- `trial-worlds-ar-390.png`: the world list `/try` (Arabic, 390 px)
- `trial-world-ar-390.png`: three missions of a world (Arabic, 390 px)
- `trial-player-ar-390.png`, `trial-player-en-390.png`: the player (Arabic RTL, English LTR, 390 px)
- `trial-done-en-1280.png`: the end of a mission with the next step
- `trial-save-en-1280.png`: three done, "Save your progress" with the sign-up link
- `trial-not-here-en-390.png`: a mission outside the trial, with the way back
- `landing-mini-ar-390.png`: the landing mini-mission with the link to the real missions

## Tests
- `npm test`: 963 tests, 961 pass, 0 fail, 2 todo (7 in `tests/trial.test.mjs`, 3 spa-route cases).
- `node tests/trial-browser.e2e.mjs`: TRIAL 32 passed, 0 failed (three full plays, save screen, reload, no child route, no cookie, no stored row, 404, keyboard-only step with focus on the next heading, focus on the completion heading, reduced motion, Arabic RTL player at 390 px, English at 390 px, landing link).
- `npm run verify:browser`: all green (BROWSER 50, LEVEL PATH 17, MISSION PLAYER 11/15/14, CMS 10, ADMIN CONTROL 54, DISTRESS 30, CATALOG 38, FAMILY DEVICE 23, VP-10 PLAY 86, TRIAL 32).
- `npm run verify`: passes. `npm run lint`: 0 errors, 17 warnings. `npm run ui:gate:ci`: entry JS 242.1 KB of the 250 KB budget (close: code-split in VP-5), fonts over as before.

## Privacy and safety
No account, no cookie, no stored row, no child route called. The trial answers only for the 21 listed missions (others return 404). Writes check the origin; the routes are rate limited per address (240 a minute). Band A reflect steps are faces, so no free text is sent.

## Reviewers
Two read-only reviewers, round 1 (security, UX and accessibility). Verdict was NEEDS WORK; no data leak and no account bypass found.
- Fixed: the free set is an explicit list of 21 ids (`TRIAL_IDS`) with a test that it matches the catalog link rule and that no step takes free text; reads and writes have separate rate buckets; error codes (`invalid_response`), whole-number hint counts, 405 for other methods; own-key lookups for ids that come from a request (`registry.mjs`); tests loop over all 21 missions for key leaks; focus moves to the new heading after each step and at the end; the hint sits in a live region; the mission page has `dir` and `lang`; Start links have names with the mission title; a Try again button on a load error; wider browser evidence (Arabic and English player at 390 px, keyboard, reduced motion).
- Left on purpose (OPEN_GAPS G41): the answer route says "close" for a near miss, so a public visitor can learn a sort by trying (content is public and nothing is stored); `TRUST_PROXY` must be set on the server so the per-address limit sees real addresses; raw rem/ch layout constants in `trial.css`; Safari list semantics with `list-style:none` (the lint rule forbids a redundant `role`).

## Rollback
Revert the PR. No data.
