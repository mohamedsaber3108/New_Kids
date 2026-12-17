# OPEN_GAPS

Every gap in work that is merged as partial `[~]` or deferred. Status: `open`, `in progress`, `closed (PR)`. Work order: T012, T013, T014 (batches 2-4), T015 gaps first, then T016 onward. At each phase end, that phase's gaps are closed before the next phase.
FINISHED needs this table to have no `open` row.

| # | Gap | Task | Needed by | Status |
|---|---|---|---|---|
| G1 | UI-02: kit colours and fonts. Default D-UI-1: keep the live look, moved into the kit tokens | T005 | UI-24 clean-up, T074 | open |
| G2 | Mission runtime asks the pedagogy engine for the mode and plays the steps in that order | T012 | none | closed (T012 gap PR) |
| G3 | Level project counts as passed: no definition of "passed" and no level projects exist yet (specs are `projects.jsonl`; the factory builds them). Default: a level completes only by 2 of 3 skills MASTERED | T013 | content factory phase | blocked (needs level projects and a pass rule) |
| G4 | Activity types: batches 1 to 3 done (23 of 66). Open: block_puzzle (needs Blockly, P-08), debug_fix (needs a code sandbox), batch 4 (AI labs, simulations, situations, submit types and the rest of the 66), audio playback for listen_choose, numeric_checks, canvas and table fields, symbolic equivalence for equation_build | T014 | all content tasks, coverage gate P-69 | open |
| G5 | Kit sample missions use `review.status: "approved"`, which the kit mission schema enum rejects (recorded, kit not edited) | T014 | T014 batch 2 | open |
| G6 | CMS editor is not schema-aware per activity kind (edits JSON) | T015 | T014 batches 2-4 | open |
| G7 | CMS preview echoes the band, does not render band-specific content | T015 | T014 batches 2-4 | open |
| G8 | CMS tree has no `pillar` level | T015 | T016 | open |
| G9 | No four-eyes review: one person can run every CMS stage and rollback. The roles now exist (T016); the rule that a different person reviews and publishes is not built | T015 | T016 | open |
| G10 | The learner app (`src/main.jsx`) still opens missions from the JS file, so CMS-only missions are not openable by a child. Server readers (search, curriculum, insights, item analysis, companion hint) are done | T015 | T014 batches 2-4, content factory | open (server part closed in the T015 gap PR) |
| G11 | Drift list shown on the CMS page | T015 | T016 | closed (T015 gap PR) |
| G12 | CMS page status names and error codes in words | T015 | T016 | closed (T015 gap PR) |
| G13 | Sessions created before migration 19 have no snapshot and use live content | T015 | none | open (low) |
| G14 | CMS `source`, `attribution`, `reviewedBy` are free text; a pasted token inside a text value is not detected | T015 | T016 vault | open |
| G15 | Triggers do not block direct SQL INSERT or INSERT OR REPLACE of content rows | T015 | none | open (low) |
| G16 | CI: browser gates were one 39.5 min step. Fixed by `docs/execution/ci.next.yml.txt`, which the owner must copy into `.github/workflows/ci.yml` (the agent has no workflow scope) | CI | all tasks | in progress (owner step) |
| G17 | Auto deploy (`deploy/auto-release.sh`, timer, setup doc). Code and tests are merged with the auto deploy PR; the owner still has to do the one-time setup (OWNER_NEEDED O2) | CI | live sha = main | closed in code, owner step open |
| G18 | Reviewer round 2 was not re-reviewed for T015 (security-architect, secrets engineer, code reviewer). Fixes are covered by tests | T015 | none | open (low) |
| G19 | P-42 helpers with no caller yet: `fadedExampleStage`, `productiveFailureRescue` (comparison view), `interleaveSet`, `freeChoiceSet` (home screen), `inquiryCircleViews`. The mode can also change mid-mission when a flag or the band changes; freezing it needs a stored column (a data decision) | T012 | home screen task, T014 batches 2-4 | open |
| G20 | Free text steps (write_short, plan_builder, reflect text): a child may write distress or self-harm words. There is no keyword screen and no guardian alert. Needs a design with the owner (what is flagged, who is told, wording for the child) | T014 | T016, safety tasks | open (owner decision, OWNER_NEEDED O10) |
| G21 | Control center: live cards (numbers that update), the 14 sections that wait for P-64 to P-67, per-section search of users, missions and engines in the palette | T016 | P-64 to P-67 | open |
| G22 | Staff two-factor: no recovery codes (an owner resets another person; a lost owner code needs the database owner), no alert for a sign-in from a new device, no screen for moderators (they enrol by the API only), no QR code (the key and the link are shown as text) | T016 | T017 alerts | open |
| G23 | Vault: the master key comes from the environment (`VAULT_MASTER_KEY`); AWS Secrets Manager or KMS (D19) is not wired. Provider test-connection functions exist only as an injection point (`vaultTesters`), none is written for ai, email, payments, voice or storage yet | T016 | provider tasks | open |
| G24 | Providers read the vault for the secret only; their non-secret settings (provider name, sender address, base URL) still come from the environment, and a provider with no environment settings is not started from the vault alone | T016 | provider tasks | open |
| G26 | Staff sessions made before `ADMIN_SHORT_SESSIONS` was switched on keep their old expiry; a role change does not end the person's other sessions (it only ends their step-up) | T016 | P-64 | open |
| G27 | Vault: no key id column, so a master-key rotation needs a re-encrypt script (not written); the provider getter swap in `vaultFirst` is not enumerable-safe for object spread; no Origin requirement on read-only security GETs | T016 | P-67 | open |
| G28 | T016 minor review notes: the lock check happens before the code is verified (parallel guesses are capped by the route rate limits); a wrong key shows as an invalid code, with no degraded signal for 2FA; wrong password on setup/disable is audited as STEP_UP_FAILED; secret `test` needs no step-up; staff logins are not audited; a staff password change needs no code; one step-up row per person; `last4` of a 16 character value shows 25%; the control center keeps its own error texts next to `auth-messages.js`; the vault alone cannot switch on a provider that has no env setting | T016 | P-64 | open |
| G29 | T017: pause is enforced in the app for E17 (live tutor), E25 (CMS) and E26 (voice) only; for the other engines it is recorded, audited and shown with its documented fallback, and takes effect when the engine is built or wired (each wiring is a test of its own prompt). The voice re-render template has no data source until the voice bank (P-59). Apache ECharts is not installed (bundle budget); the hourly chart is inline SVG. Alert emails use one fixed template per kind. The engine cost ledger is empty until paid calls exist (P-65, P-71). Engine health is only built or not built (no live probe yet) | T017 | P-65 to P-71 | open |
| G25 | Step-up for deletes: no admin delete route exists yet; the rule is in the matrix for the routes that arrive with P-64 | T016 | P-64 | open |
