# Plan VP-1: sign-up and sign-in that work (fixes F1, F2, F3 of `VISIBLE_PRODUCT_PLAN.md`)

Branch `kit/vp-1-auth`. Owner order of 2026-12-22. Most of the email plumbing already existed (register, verify, resend, forgot and reset password with their pages); what was missing is below.

## Goal
1. A verified email is the approval: the parent adds a child at once. The staff step stays behind the flag `GUARDIAN_MANUAL_APPROVAL` (default OFF).
2. A consent step when a child is added: a tick box and the parent's password again, kept in the audit log. Flag `CHILD_CONSENT_STEP` (default OFF, so existing flows do not change until the owner tries it).
3. A child opens their own space on the family device: "Who is learning?" shows the children of the family; the child types a four digit code (shown as digits or as pictures). Five wrong codes lock that child for 15 minutes. A device never gives the parent area.
4. A real 404: an address the app does not have answers status 404 and shows a not-found page with ways back. `/forgot` and `/recover` open the forgot-password page.
5. Honest sign-up copy: no English eyebrow, no "staff approval" promise when the email is the approval.

## Files
- `server/migrate.mjs` (migration 29), `server/routes/family.mjs` (new), `server/spa-routes.mjs` (new), `server/app.mjs` (flags, approval on verify, consent step, `/api/config`, 404 status, route wiring)
- `src/family-device.jsx`, `src/family-device.css`, `src/not-found.jsx` (new), `src/main.jsx` (routes `/who`, `/forgot`, `/recover`, not-found), `src/operations.jsx` (consent fields, family device panel, sign-up and sign-in copy), `src/admin-control/index.jsx` (two flag labels)
- `tests/family-device.test.mjs`, `tests/spa-routes.test.mjs`, `tests/family-device-browser.e2e.mjs` (new), `tests/admin-2fa.test.mjs`, `tests/admin-control-browser.e2e.mjs` (eleven switches), `package.json`
- `docs/execution/**` (this plan, evidence, tracker, ledger, OWNER_NEEDED O18, `EMAIL_SETUP.md`)

## Data
Migration 29: `family_devices(token_hash PK, guardian_id FK users ON DELETE CASCADE, created_at, expires_at, revoked_at)` (90 days; only the hash of the cookie token is stored) and `learner_codes(learner_id PK FK learners ON DELETE CASCADE, code_hash, kind digits|pictures, failed, locked_until, set_at)` (the code is stored as a salted scrypt hash, never plain).

## Flags
`GUARDIAN_MANUAL_APPROVAL` (OFF: a verified email approves), `CHILD_CONSENT_STEP` (OFF). Both are control center flags (ten and eleven of eleven).

## Rules
- No email service on the server: nothing is approved by an unchecked email; the parent waits for staff, as before (tested).
- Codes: exactly four digits; `0000`, `1234`, runs up or down and the same digit four times are refused. Setting a code, setting a device and adding a child with consent all need the parent's password.
- A family device lists nickname, age band and whether a code is set; nothing else. `enter` makes a learner session only. A child session cannot set a code, switch devices off or add children (403). `switch` ends the child's session.
- Every try is counted before the comparison (one statement, so parallel tries cannot skip the lock); 5 wrong codes lock that child, 15 minutes the first time, then 1 hour, then 24 hours; a right code or a new code from the parent starts again; limits per device and per address. A child session made on a device lasts 12 hours; switching the devices off, or changing or resetting the password, ends the devices and the children's sessions.
- The 404 list is `server/spa-routes.mjs`; a test reads the router and fails if a public page is missing from it.

## Tests
`tests/family-device.test.mjs` (15): migration up, down, up; email approves; flag keeps staff approval; no email service; consent step ON and OFF with the audit proof and no password anywhere; weak codes; child enters and never reaches the parent area; wrong codes, lock and reset; device edge cases (no cookie, fake cookie, other family, no code, wrong password, hash only, revoke, remove); expired device; expired, used and made-up verification links. `tests/spa-routes.test.mjs` (3). `tests/family-device-browser.e2e.mjs` (23): the whole path in a browser (sign up, mail, verify, add child, set device and code, sign out, Arabic at 390 px: choose the child, wrong code, keyboard, right code lands in the child's space, 404 page, `/forgot`). Run: `node --test tests/family-device.test.mjs tests/spa-routes.test.mjs` and `node tests/family-device-browser.e2e.mjs`.

## Acceptance map
Email verification replaces manual approval with a flag: tests 2 and 3 and the browser test. Consent step: test 5. Child sign-in on the family device with a code and a lock: tests 8 to 10 and the browser test. Forgot and reset: already built (`tests/api.test.mjs`), now with `/forgot` and `/recover`. Real 404: `tests/spa-routes.test.mjs` and the browser test. Expired links and wrong codes: tests 8 and 11.

## Rollback
`rollbackMigration(db, 29)`; both flags OFF; revert the PR.

## Decisions needed
none. Taken: the parent area stays behind the parent's password; a family device lasts 90 days; a code is four digits (the picture code is the same code shown as pictures).
