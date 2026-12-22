# VP-2: free trial without an account

missions playable 224 / 2688 (8.3%). A visitor can now try 3 real missions in each of the 7 worlds with no account.

## What a child or parent can do now
- Open `/worlds` and press "Try <world>" (7 links), or open `/try`.
- Play 3 real missions per world in the mission player. Answers are scored on the server; nothing is stored there.
- See "Done" marks after a reload (kept in this browser only).
- After the third mission: "Save your progress" with a link to sign up as a parent.
- A level 1 trial mission in `/curriculum` has "Try it without an account".

## Screenshots
- `docs/execution/evidence/VP-2/trial-worlds-ar-390.png` (Arabic, 390 px)
- `docs/execution/evidence/VP-2/trial-world-ar-390.png` (Arabic world page)
- `docs/execution/evidence/VP-2/trial-save-en-1280.png` (English, three done, save screen)

## Tests
- `npm test`: 946 tests, 944 pass, 0 fail, 2 todo (4 new in `tests/trial.test.mjs`).
- `node tests/trial-browser.e2e.mjs`: TRIAL 23 passed, 0 failed.
- `npm run verify:browser`: all green (BROWSER 50, LEVEL PATH 17, MISSION PLAYER 11/15/14, CMS 10, ADMIN CONTROL 54, DISTRESS 30, CATALOG 38, FAMILY DEVICE 23, VP-10 PLAY 58, TRIAL 23).
- `npm run verify`: passes. `npm run lint`: 0 errors, 17 warnings. `npm run ui:gate:ci`: entry JS 242.1 KB of 250 KB (close to the budget: code-split in VP-5), fonts over as before.

## Privacy and safety
No account, no cookie, no stored row, no child route called. The trial answers only for the 21 listed missions (others return 404). Writes check the origin; the routes are rate limited per address (240 a minute). Band A reflect steps are faces, so no free text is sent.

## Reviewers
Reviewed in the PR (see the PR conversation).

## Rollback
Revert the PR. No data.
