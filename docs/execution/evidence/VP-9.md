# VP-9 evidence: turn it on safely

## What the owner can now do
- Turn on the flag `DEMO_FAMILY`, open `/admin/content/dashboard`, press "Make or reset the demo family", copy the one-time password, and sign in as the demo parent (`demo-family@usam-kids.invalid`). The family has four children (7, 9, 11, 14 years: one in each band) with the first questions answered, and sees every level even when payments are open.
- Open `docs/execution/FLAGS_TO_TURN_ON.md`: all 20 flags, what each changes, a 5 minute test, and how to turn it off, plus a suggested order.

## Tests
- `tests/demo-family.test.mjs`: 5 tests (flag off gives 404, top role only, four bands with placement and preferences, a new password each time that is stored as a hash and kept out of the audit log, no second family, every level open for the demo family and not for a real free family, and the flags file lists every flag of the database with a change, a test and a way to turn off).
- `tests/showcase-browser.e2e.mjs`: SHOWCASE 24 passed, 0 failed (the card says flag off and the button is disabled; with the flag on it makes four children and shows the password once, which signs in).
- `npm test` in a clean worktree: 1055 tests, 1053 pass, 0 fail, 2 todo. `npm run verify:browser`: every line green (BROWSER 56, ADMIN CONTROL 54, VP-10 PLAY 142, SHOWCASE 24, COMPANIONS 28, JOURNEY 29, PRACTICE SCREEN 9 and the rest as before). `npm run ui:gate:ci`: 0 blocking.

## Acceptance
| Line | Proof |
|---|---|
| A demo family (flag, staff only) with one child per band | `demo-family.test`, `showcase-browser` |
| `FLAGS_TO_TURN_ON.md`: each flag, what changes, how to test in 5 minutes, how to turn off | the file; the last test of `demo-family.test` |
| End with DEPLOY NOW | the report of this PR |

## Reviewers
Not reviewed by a second agent. The security points are covered by tests: the flag gate, staff only, the reserved address, a random password shown once and kept only as a hash, no password in the audit log.

## Rollback
Revert the PR. Turn the flag off first if it was on. No data change.
