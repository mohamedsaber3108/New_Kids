# Plan GAP-T014: the distress screen for a child's free text (O10 decided, G20)

Gap PR of T014. Branch `kit/t014-p-34-distress` (stacked on `kit/t020-p-38` until PR 86 merges). Owner decision of 2026-12-21: when a child's free text has distress or self-harm words (Arabic and English), notify the guardian (the TYPE of alert only, never the child's text) and put the text in the moderator queue marked urgent. The child sees a calm message: talk to an adult you trust, plus the child helpline 16000 (Egypt). No penalty, no mastery change. Behind a flag that is OFF until the owner tests it.

## Goal
One screen for every route where a signed-in child writes text. With the flag `DISTRESS_SCREEN` OFF nothing changes at all.

## Files
- `server/engines/safety/distress.mjs` (new: normalising Arabic and Latin text, the word lists, `detectDistress`, the calm message)
- `server/migrate.mjs` (migration 26: `reports` gets `urgent` and `source`; new table `guardian_notices`)
- `server/app.mjs` (the flag, the screen after the session is known, the support message added to a child's JSON answer, the companion route answers calmly and does not call the AI, the guardian overview lists the notices, a route to mark a notice seen, the moderation queue shows urgent first, deleting a child deletes its urgent text)
- `server/providers/email.mjs` (a fixed guardian notice text: no name, no words of the child)
- `src/support-notice.jsx` (new: the calm message for the child), `src/api.js` (passes the server's `support` message on as one event), `src/main.jsx` (shows it), `src/styles.css`, `src/guardian-details.jsx`, `src/operations.jsx` (a calm notice on the guardian dashboard), `src/moderation.jsx` (an urgent badge), `src/admin-control/index.jsx` (the label of the eighth control flag)
- `tests/distress-words.test.mjs` (new: the word lists), `tests/distress-screen.test.mjs` (new: the server), `tests/distress-browser.e2e.mjs` (new: the three screens), `tests/admin-2fa.test.mjs`, `tests/admin-control-browser.e2e.mjs`, `tests/child-data-rights.test.mjs`, `tests/providers.test.mjs` if it lists the templates
- `docs/execution/MIGRATION_LEDGER.md`, `docs/execution/OWNER_NEEDED.md` (O10), `docs/execution/OPEN_GAPS.md` (G20 closed, G37 new), `docs/execution/KIT_TRACKER.md`, `docs/execution/evidence/GAP-T014.md`, `package.json` (the browser test is added to `verify:browser`), `docs/execution/plans/GAP-T014.md`

## Data
- Migration 26 (additive): `reports.urgent INTEGER NOT NULL DEFAULT 0`, `reports.source TEXT`; table `guardian_notices(id PK, guardian_id FK users, learner_id FK learners ON DELETE CASCADE, kind TEXT CHECK(kind IN ('CHILD_NEEDS_SUPPORT')), created_at, seen_at)`. An urgent report keeps the child's text in `reason` (staff only, like every report). A notice holds no text at all.
- `reports.category` (`self_harm`, `danger`, `distress`; `CATEGORY_RANK`). One urgent report per child per hour for the same class; sadness after self harm is covered by the self harm report; every other class is new (danger after self harm, self harm after sadness, is never hidden by the hour). The whole request is read: no depth limit, up to 400 strings, 20000 characters a string (the body limit is 16 KB); the moderator keeps a 400 character window where the match is. The calm message is shown every time.
- Guardian notice and email only for `self_harm` and `distress` (`GUARDIAN_CATEGORIES`). `danger` (abuse, being hurt) goes to the moderator desk only, because the adult may be the danger.
- The moderator report keeps only the matched strings (`evidenceOf`, at most 3 of 400 characters), not the rest of the request.
- Retention: urgent text is removed 30 days after the report is resolved; read guardian notices are deleted after 90 days (`cleanupExpired`).
- Deleting a child deletes the child's urgent reports (the text is the child's data); the trigger `reports_urgent_with_child` writes an audit line `URGENT_REPORT_DELETED_WITH_CHILD:<status>`. Other reports keep the old rule.
- A staff alert of kind `urgent_report` (critical, no text) is raised for the desk.

## Review fixes (3 reviewers, round 1)
Severity bypass by the hour window; joke and place guards (`JOKE_AFTER`, `CONTEXT_AFTER`, `PLACE_AFTER`, `LIFE_PLACE`, `SKILL_AFTER`); invisible characters; the `support` message is added to 4xx answers too (`req._support`); a malformed body is told apart from a screen error; the dialog is a real modal (portal, inert page, Escape, focus return, `aria-modal`, `tel:` link only for a plain 3 to 6 digit number); weariness phrases such as "I am tired of life" are `distress`, not `self_harm`.

## Flags
`DISTRESS_SCREEN`, default OFF, a control center flag (top role plus step-up, like the others).

## Where the text is read
Every JSON write of a signed-in child (POST, PUT, PATCH), except practice answers, is read once for strings. That covers missions (write_short, plan_builder, reflect), projects and notes, activities and the companion chat. The result is the same everywhere: no change to scoring (free text gives no mastery today), the answer gets a `support` field, and the companion does not call the AI and does not store the message.

## Tests
`tests/distress-screen.test.mjs`: the word lists (many positive and negative lines in Arabic, Egyptian dialect, English and Arabizi, with accents and repeated letters), flag OFF changes nothing, each route (mission answer, project, note, companion), the calm message and the helpline number, one report and one notice per hour, the guardian sees the type and never the text, the moderator sees the text marked urgent and first, a guardian never sees the report, a child never sees a report, the notice can be marked seen only by its guardian, deleting a child deletes the urgent text, no mastery event, no AI call, no text in the log or in the email, rollback of migration 26. Browser: the guardian notice and the urgent badge.

## Acceptance map
Owner decision O10 (2026-12-21): guardian notified with the alert type only; moderator queue with the text and an urgent mark; calm message with 16000; no penalty and no mastery change; flag OFF. Each part is one test above.

## Rollback
`rollbackMigration(db, 26)`; flag OFF (default). Revert the PR.

## Decisions needed
none. Taken (owner may change): the word lists are conservative and are reviewed by the owner when testing (a false alarm costs one notice, not a penalty); one report and notice per child per hour; the guardian email is sent only when an email provider is configured, and says only that the child may need a calm talk today.
