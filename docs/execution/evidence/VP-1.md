# Evidence VP-1: sign-up and sign-in that work

Plan: `docs/execution/plans/VP-1.md`. Branch `kit/vp-1-auth`. Migration 29. Flags `GUARDIAN_MANUAL_APPROVAL` (OFF) and `CHILD_CONSENT_STEP` (OFF). Owner item O18 and `docs/execution/EMAIL_SETUP.md`.

**Missions playable: 0 / 2688** (no change; VP-10 step 1 is merged, the batches come next).

## What a parent or child can now do
- A parent signs up, opens the link in the email and can add a child at once. No staff step. (Needs an email service on the server: `EMAIL_SETUP.md`. Without one, sign-up waits for staff as before.)
- A parent can make a phone or tablet a family device and give each child a four digit code (digits or pictures), always with the parent password.
- A child opens `/who`, taps their name, types the code and lands in their own space. Five wrong codes lock that child for 15 minutes. The parent area stays behind the parent password.
- With `CHILD_CONSENT_STEP` on, adding a child asks for a tick and the password again; the proof is in the audit log.
- A wrong address is a real 404 with a not-found page and ways back. `/forgot` and `/recover` open the forgot-password page.
- The sign-up page no longer shows an English eyebrow or a "staff approval" promise.

## Screenshots (`docs/execution/evidence/VP-1/`)
- `who-ar-390.png`: "Who is learning?" in Arabic at 390 px.
- `code-pad-ar-390.png`: the code pad after a wrong code (calm message, big keys).
- `parent-family-device-en-1280.png`: the parent's family device panel.
- `not-found-en-1280.png`: the real not-found page.

## Tests
Before (main `d8bfa4e`): 894 tests. After, `npm test`: `# tests 908`, `# pass 906`, `# fail 0`. `npm run test:e2e`: JOURNEY 18, COMPREHENSIVE 50, CONTENT PARITY 457, ROLES 75, all passed, 0 failed. `npm run verify:browser`: BROWSER 50, LEVEL PATH 17, MISSION PLAYER 11/15/14, CMS 10, ADMIN CONTROL 54 (eleven switches), DISTRESS 30, CATALOG 38, FAMILY DEVICE 19 (new), all passed, 0 failed. Lint: 0 errors, 15 warnings (unchanged).
Changed on purpose: `tests/api.test.mjs` (a verified email now approves, so the old staff approval step is gone from that test), `tests/child-data-rights.test.mjs` (the export lists that a sign-in code exists and its kind, never the code or its hash).

## Acceptance
- Email verification replaces manual approval, with the flag: `tests/family-device.test.mjs` tests 2 to 4 and the browser test.
- Consent step: test 5 (ON and OFF, password never stored).
- Child sign-in on the family device, code, lock, no parent area: tests 8 to 10 and the browser test (Arabic, 390 px, keyboard).
- Forgot and reset: already built; aliases tested in the browser test.
- Real 404: `tests/spa-routes.test.mjs` and the browser test.
- Expired links and wrong codes: test 11 and test 9.

## Reviewers
Run on the pushed head; see below.

## Rollback
`rollbackMigration(db, 29)`; both flags OFF; revert the PR. Family devices and codes are lost on down; parents set them again.

## Checker
`kiro_checker` is built for T### branches; VP work follows `VISIBLE_PRODUCT_PLAN.md`. CI does not run it.
