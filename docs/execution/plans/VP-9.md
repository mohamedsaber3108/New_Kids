# VP-9 plan: turn it on safely

## Goal
The owner can try the whole site on the live server without making accounts, and knows what each switch does. A demo family (one parent, four children, one in each band) behind a flag that only a top role can use, and a file that lists every flag with what changes, a 5 minute test and how to turn it off. The step ends with DEPLOY NOW.

## Files
`server/routes/demo-family.mjs` (new), `server/billing/plans.mjs` (the demo family sees every level), `server/app.mjs` (the flag `DEMO_FAMILY` and the route), `src/admin-content/index.jsx` and `.css` (the Demo family card), `tests/demo-family.test.mjs`, `tests/showcase-browser.e2e.mjs`, `docs/execution/FLAGS_TO_TURN_ON.md`, `docs/execution/**`

## Data / Flags
No table, no migration. New flag `DEMO_FAMILY` (OFF). New staff routes: `GET` and `POST /api/admin/demo-family`.

## Decisions taken (and why)
- The demo parent is a real guardian row with the reserved address `demo-family@usam-kids.invalid`, so every screen and every rule of a real family applies to it. It gets a new random password each time staff press the button; only the hash is kept; the password is shown once.
- The demo family sees every level even with payments open (`entitlementOf` treats it like a Family plan), so the owner can try the lock with a second, real free account.
- The four children are 7, 9, 11 and 14 years old: one in each band. Their first questions are answered (preferences and placement), so the child home works at once.
- No delete button: removing the family is a guardians list action (data deletion stays an owner decision).

## Tests
`tests/demo-family.test.mjs` (flag off, staff only, four bands, one-time password stored as a hash, no second family, the level lock), `tests/showcase-browser.e2e.mjs` (the card in a browser).

## Acceptance map
- Demo family with one child per band, staff only, flag: `demo-family.test`, `showcase-browser`.
- `FLAGS_TO_TURN_ON.md`: each flag, what changes, a 5 minute test, how to turn off: the file; every flag of the database is listed (`demo-family.test` reads the flag list and the file).
- Ends with DEPLOY NOW: the report of this PR.

## Rollback
Revert the PR. Turn the flag off first if it was on. No data change.

## Decisions needed
none
