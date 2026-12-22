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
Before (main `d8bfa4e`): 894 tests. After, `npm test`: `# tests 912`, `# pass 910`, `# fail 0`. `npm run test:e2e`: JOURNEY 18, COMPREHENSIVE 50, CONTENT PARITY 457, ROLES 75, all passed, 0 failed. `npm run verify:browser`: BROWSER 50, LEVEL PATH 17, MISSION PLAYER 11/15/14, CMS 10, ADMIN CONTROL 54 (eleven switches), DISTRESS 30, CATALOG 38, FAMILY DEVICE 23 (new), all passed, 0 failed. Lint: 0 errors, 15 warnings (unchanged).
Changed on purpose: `tests/api.test.mjs` (a verified email now approves, so the old staff approval step is gone from that test), `tests/child-data-rights.test.mjs` (the export lists that a sign-in code exists and its kind, never the code or its hash).

## Acceptance
- Email verification replaces manual approval, with the flag: `tests/family-device.test.mjs` tests 2 to 4 and the browser test.
- Consent step: test 5 (ON and OFF, password never stored).
- Child sign-in on the family device, code, lock, no parent area: tests 8 to 10 and the browser test (Arabic, 390 px, keyboard).
- Forgot and reset: already built; aliases tested in the browser test.
- Real 404: `tests/spa-routes.test.mjs` and the browser test.
- Expired links and wrong codes: test 11 and test 9.

## Reviewers
Two read-only reviewers on `8c97ece`, both NEEDS WORK, fixed in the commit after it.
### security reviewer: NEEDS WORK → fixed
- The wrong-code counter was read, then compared, then written, so a burst of parallel tries could skip the lock. Fixed: every try is counted first, in one statement (`UPDATE ... RETURNING`); test "a burst of parallel wrong codes".
- A sibling could lock a child again and again. Fixed: each lock is longer (15 minutes, 1 hour, 24 hours); a right code or a new code from the parent starts again; test "each lock is longer".
- Child sessions stayed after the devices were switched off. Fixed: a child session on a device lasts 12 hours at most, and "switch off all devices" signs the children out; test.
- A stolen device survived a password reset or change. Fixed: both revoke the parent's devices; test.
- A failed password on the consent step is audited (the password never is).
- Accepted, G39: no email to the parent on a lock, no per-device list, different answers for no code and wrong code (only the family's own device sees them). `GUARDIAN_MANUAL_APPROVAL` is created OFF by the app at boot with the other control flags; a verified email approving a parent is the decision of the owner (VP-1).
### ui and accessibility reviewer: NEEDS WORK → fixed
- The pad was mirrored in Arabic (3 2 1). Fixed: `dir=ltr` on the keys and dots; browser test checks 1 2 3 from left to right in Arabic.
- Focus was lost on every key press that ended in a disabled button, and after a wrong code. Fixed: `aria-disabled` instead of `disabled`, focus returns to a key after an error; tested.
- No physical keyboard. Fixed: digits and Backspace work on the page; the browser test types the code with the keyboard.
- The dots were silent. Fixed: a status line says how many were entered.
- A parent who picks pictures could not tell which picture is which digit. Fixed: a picture legend; tested.
- The password field: `autocomplete=off`, kept between the buttons, clear wording that setting up and codes ask for it, a confirm before "Switch off all devices"; errors next to the buttons.
- The literal `/who` in a sentence is replaced by a button "Open the page Who is learning?".
- A child with no code gets a focusable card with a larger hint and a key icon; long nicknames wrap (`bdi`, `overflow-wrap`); the not-found page moves focus to its heading; the Back arrow mirrors in Arabic.

## Rollback
`rollbackMigration(db, 29)`; both flags OFF; revert the PR. Family devices and codes are lost on down; parents set them again.

## Checker
`kiro_checker` is built for T### branches; VP work follows `VISIBLE_PRODUCT_PLAN.md`. CI does not run it.
