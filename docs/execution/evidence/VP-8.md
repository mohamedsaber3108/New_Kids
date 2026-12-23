# VP-8 evidence: content showcase

## What an owner, a team member and a parent can now do
- A parent or visitor opens `/curriculum`: every world, every level, the skills a child learns in each level, a link to the free sample of each world (3 missions, no account), and a calm lock on levels that need a plan when payments are open.
- The owner opens `/admin/content/dashboard`: missions published out of 2,688, steps by activity type, counts by status, band, kind and world, levels with no published mission, and the next empty level of each world.
- The owner opens `/admin/content/preview`: picks a world, a level, a band and a mission, and plays it as a child sees it. The answers are scored on the server and nothing is saved (no progress row, no event, no child account).

## Tests
- `npm test` in a clean worktree: 1050 tests, 1049 pass after the PR number was added to the checklist rows (the one failing line before that was the checklist rule asking for the merged PR number).
- `node tests/showcase-browser.e2e.mjs`: SHOWCASE 21 passed, 0 failed (public page at 390 px, the lock, the dashboard against the database, the preview in band D, Arabic at 390 px, a visitor).
- `node tests/content-admin.test.mjs` (in `npm test`): staff only, the dashboard numbers add up (2,688 rows, 168 levels, steps equal the sum of the loaded missions), the preview forgets (progress rows, events and learners unchanged).
- `npm run verify:browser`: every line green (BROWSER 56, LEVEL PATH 17, MISSION PLAYER 11 / 15 / 14, CMS 10, ADMIN CONTROL 54, DISTRESS 30, CATALOG 38, FAMILY DEVICE 23, VP-10 PLAY 142, TRIAL 32, BILLING 26, BRAND 32, LANDING 27, COMPANIONS 28, JOURNEY 29, PRACTICE SCREEN 9, SHOWCASE 21). `npm run ui:gate:ci`: 0 blocking. Token lint 0.

## Acceptance
| Line | Proof |
|---|---|
| Public `/curriculum`: every world, level, skill, samples, a lock | `showcase-browser` |
| Admin preview as a child, any band, no child account | `content-admin.test`, `showcase-browser`, `VP-8/admin-preview-en-1280.png` |
| Admin content dashboard with counts and the gaps | `content-admin.test`, `showcase-browser`, `VP-8/admin-dashboard-en-1280.png`, `admin-dashboard-ar-390.png` |

## Reviewers
Not reviewed by a second agent: the change reads the catalog and plays missions through the existing scoring code. The security points were checked by the tests: staff only (401 and 403 for a visitor, a child and a parent), a bad band is refused, no key in any response, and the preview writes nothing.

## Rollback
Revert the PR. No data, no migration, no flag.
