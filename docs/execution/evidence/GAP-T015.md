# Evidence GAP-T015: the CMS gaps of T015 (G8, G9, G14, G15, G18)

Plan: `docs/execution/plans/GAP-T015.md`. Branch `kit/t015-gap`. Migration 27 (ledger row owner T015). Flag `CMS_FOUR_EYES`, OFF. Tracker row: GAP-T015.

## Acceptance
- **G8 pillar level:** `tests/cms-gap.test.mjs` "migration 27" (a pillar and a world under it show in the tree with the right parents; a pillar with a parent is refused with 400; down removes pillars and keeps their children; up again works).
- **G9 four eyes (flag):** `tests/cms-gap.test.mjs` "four eyes OFF", "four eyes ON ... author cannot approve or publish", "a draft sent back loses its reviewer names"; `tests/cms-gap-guards.test.mjs` "every earlier editor counts", "a rollback is a publish ... an emergency retire is never blocked", "the flag cannot fail open".
- **G14 secrets in text:** `tests/cms-gap.test.mjs` (formats, a token refused in six free text fields and in the payload, on create and on patch, never stored or audited); `tests/cms-gap-guards.test.mjs` (15 more formats and disguises, text that must NOT be refused, secrets as an id and as a key name).
- **G15 direct SQL:** `tests/cms-gap.test.mjs` "direct SQL" (first insert as PUBLISHED, RETIRED or a review status; OR REPLACE and OR IGNORE); `tests/cms-gap-guards.test.mjs` "direct SQL cannot delete a published row by a key collision, change an id or a version, jump the version order, or skip a review stage".
- **G18 second review round:** this file, section Reviewers.
- Left open on purpose: G6, G7 (T038), G10, G19 (T071), G13 (accepted), and the review notes G38 (T038).

## Tests
Before (main `27c159c`): 869 tests. After, `npm test`: see the line pasted in the PR body. New files: `tests/cms-gap.test.mjs` (8), `tests/cms-gap-guards.test.mjs` (9). `tests/cms.test.mjs` and `tests/cms-readers.test.mjs` run unchanged and pass. The flag count in `tests/admin-2fa.test.mjs` (nine) and `tests/admin-control-browser.e2e.mjs` (nine switches) was updated.

## Reviewers
Round 1 on commit `27853b4` (three read-only reviewers).
### security-architect: NEEDS WORK → fixed in the commit after `df33aa1`
- `server/migrate.mjs`: a published row could be deleted by `UPDATE OR REPLACE` that collides on the version. Fixed: `content_items_key_frozen`; test "direct SQL cannot delete a published row by a key collision".
- A draft with a lower version or a gap could be inserted; DRAFT could reach PUBLISHED with no names. Fixed: `content_items_version_order`, `content_items_review_path` (every step needs its name); import and rollback now walk all four stages.
- Rollback was a way round four eyes. Fixed: a rollback is a publish; the authors of the restored version cannot restore it alone; the restorer is `safety_by`.
- Four eyes only knew the last editor. Fixed: `editors_json` keeps every editor; test A, B, A.
- The flag failed open when `flagOn` was missing. Fixed: no `typeof` guard; a test reads the source.
- Accepted and listed as G38: no step-up on publish, audit written after the save, two accounts of one person, the same other person may do both reviews.
### secrets-engineer: NEEDS WORK → fixed in the commit after `df33aa1`
- Missed formats (AWS secret key, `password=` in text, npm, GitLab, Slack webhook, Discord, SendGrid, PyPI, Azure key, service account JSON) and disguises (Arabic digits, spaces, dots, invisible characters). Fixed: new shapes, `plain()` normalisation, a squeezed copy for the strict prefixes. Test "more formats, and the disguises".
- Id and object key names were not read. Fixed: the id is read in the route (422), keys in `assertNoSensitiveKeys`.
- False positives (a camel case title with two digits; a labelled git or SHA hash in a source line). Fixed: random runs need 4 digits, 4 upper and 4 lower case letters and 10 percent digits; a hex run after a label such as `sha256:` or `commit` is a citation. Test "text that must NOT be refused".
- No slow input found (about 24 ms on 256 KB).
### code-reviewer and testing-reality-checker: NEEDS WORK → fixed in the commit after `df33aa1`
- This evidence file was missing (G18 was claimed with nothing behind it): written now.
- "Retire and rollback are never blocked" was not proven with the flag ON. Fixed: test with the flag ON (an emergency retire by the author with a draft open; a rollback needs another person, by design, and the plan says so).
- Import atomicity untested. Fixed: a test with a mission that fails half way.
- Legacy rows had no reviewer names. Fixed: migration 27 backfills them; test "rows made before migration 27".
- Stale comment on `copyRow`: rewritten. A pillar-only UI button is not built (G38 item 4).

## Rollback
`rollbackMigration(db, 27)`; flag OFF (default); revert the PR. Down loses pillar rows and the four who columns: back up first. The migration rebuilds the table and copies every row; the migration test checks the rows survive up, down and up again.

## UI gate
Two strings in the CMS page and one flag label; no new styles.

## Checker
`kiro_checker` is built for T### branches. On a gap PR it reports the branch name and the files outside the T015 plan; CI does not run it. Migration 27 is in the ledger under T015.
