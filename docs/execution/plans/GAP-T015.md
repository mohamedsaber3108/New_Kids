# Plan GAP-T015: CMS gaps of T015 (G8, G9, G14, G15, G18)

Gap PR of T015. Branch `kit/t015-gap` from `main` (27c159c). Closes what does not depend on a later task. Left open on purpose: G6 and G7 (schema-aware editor and band preview, T038), G10 and G19 (the learner app opening CMS missions, helpers with no caller, T071), G13 (accepted as low).

## Goal
1. G8: a `pillar` level at the top of the CMS tree.
2. G9: four-eyes review. Behind the control flag `CMS_FOUR_EYES`, OFF: the person who made or edited a draft cannot approve the pedagogy review and cannot publish. Another person must.
3. G14: a pasted token, key or password in any CMS text is refused.
4. G15: direct SQL cannot insert a row that skips the workflow or replace an existing row.
5. G18: three reviewers read the CMS again (security, secrets, code).

## Files
- `server/migrate.mjs` (migration 27)
- `server/content/content-store.mjs` (pillar kind, who columns, `looksLikeSecret`, four eyes, rows start as DRAFT and walk to PUBLISHED, import in one transaction)
- `server/routes/content.mjs` (the actor and the flag reach the store; `four_eyes_required` is 403, `secret_detected` is 422)
- `server/app.mjs` (flag `CMS_FOUR_EYES` in the control flags; `flagOn` passed to the content routes)
- `src/admin-cms/index.jsx` (two error messages), `src/admin-control/index.jsx` (flag label)
- `tests/cms-gap.test.mjs` (new), `tests/admin-2fa.test.mjs` (flag list), `tests/admin-control-browser.e2e.mjs` (nine switches)
- `docs/execution/**` (OPEN_GAPS, KIT_TRACKER, MIGRATION_LEDGER, OWNER_NEEDED O17, this plan, evidence)

## Data
Migration 27 (`content_pillar_four_eyes`, depends on 19). `content_items` is rebuilt (SQLite cannot change a CHECK): kind may be `pillar`; new columns `edited_by` (last editor), `editors_json` (every editor), `pedagogy_by` (who approved the pedagogy review), `safety_by` (who published). Rows made before the migration get their creator as the name for the stages they already passed. Guards: the frozen-update trigger also compares the three new columns; `content_items_insert_draft_only` (a first insert must be a DRAFT); `content_items_version_order` (a new row must be exactly the next version, so INSERT OR REPLACE and IGNORE cannot touch a row); `content_items_key_frozen` (id and version never change, so UPDATE OR REPLACE cannot delete another row); `content_items_review_path` (a status moves only along DRAFT, PEDAGOGY_REVIEW, SAFETY_REVIEW, PUBLISHED, and each step needs its name). The import and a rollback insert a DRAFT and walk it through the stages inside one transaction. Down: back to the migration 19 shape; pillar rows are lost.

## Flags
`CMS_FOUR_EYES`, default OFF, a control center flag (ninth). Read on every transition. Emergency retire is never blocked. A rollback is a publish: with the flag ON, a person who wrote or edited the version that is restored cannot restore it alone. The restored row keeps the pedagogy reviewer and the editors of its source; the person who restored it is `safety_by`.

## Rules
- Pillar: no parent. Worlds may sit under it.
- Four eyes (flag ON): moving to SAFETY_REVIEW (approving the pedagogy review), moving to PUBLISHED and a rollback need an actor who is not `created_by` or in `editors_json` (every person who ever edited the draft). One other person may do both review steps, so two staff are enough. A draft sent back loses `pedagogy_by` and `safety_by`.
- Secrets: `looksLikeSecret` finds known token shapes (GitHub, AWS, OpenAI style, Stripe, Slack, Google, JWT, private key header, Bearer, a password in a URL), hex of 40 or more characters and runs of 32 or more characters with upper case, lower case, digits and high entropy. It runs over every string of a payload and over title, source, license, attribution and reviewer. The error code names no value; nothing is logged.

## Tests
`tests/cms-gap.test.mjs` (8) and `tests/cms-gap-guards.test.mjs` (9: collision delete, version order, review path, legacy rows, import atomicity, every editor counts, rollback and retire with the flag ON, the flag cannot fail open, 15 more key formats and disguises, text that must not be refused, ids and key names). In the first file: migration 27 up, data kept, down and up again; the pillar tree and its no-parent rule; direct SQL refused (first insert as PUBLISHED, RETIRED or a review status; OR REPLACE and OR IGNORE over a published row and over a draft) while the import, a fork and a rollback still work; rollback keeps reviewer names; four eyes OFF is as before; four eyes ON with two and three people, an editor becoming an author, the flag read live; a returned draft loses its names and retire is not blocked; `looksLikeSecret` positives and negatives (Arabic text, links, slugs, a UUID); a token refused in every field, on create and on patch, and never stored or audited. The existing `tests/cms.test.mjs` and `tests/cms-readers.test.mjs` run unchanged. Run: `node --test tests/cms-gap.test.mjs`.

## Acceptance map
G8: "migration 27" test. G9: the three four-eyes tests. G14: the two secret tests. G15: the direct SQL test. G18: `docs/execution/evidence/GAP-T015.md` section Reviewers.

## Rollback
`rollbackMigration(db, 27)`; flag OFF (default); revert the PR. Down loses pillar rows and the three who columns: back up first.

## Decisions needed
none. Default taken (owner may change): the flag is OFF because with one admin account nobody could publish; the owner turns it on after a second ADMIN account exists (OWNER_NEEDED O17).
