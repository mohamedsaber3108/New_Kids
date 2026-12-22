# VP-8 plan: content showcase

## Goal
The owner, the team and parents can see what exists. The public `/curriculum` shows every world, level and skill, with samples that play without an account and a calm lock on what needs a plan. The admin gets a content dashboard (counts by world, level, band, kind, activity type and status, and the gaps) and a "preview as a child" for any published mission and any band, with no child account.

## Files
`server/routes/content-admin.mjs` (new), `server/routes/trial.mjs` (FEEDBACK exported), `server/routes/curriculum.mjs` (skills of a level), `server/engines/admin/permissions.mjs` (the two route families map to `catalog.read`), `server/app.mjs`, `src/admin-content/index.jsx` and `.css` (new), `src/admin-cms/index.jsx` (tabs), `src/catalog.jsx` and `.css`, `src/mission-player-v2/index.jsx` (the `trial` prop takes a base path and a query), `src/main.jsx` (two routes), `tests/content-admin.test.mjs`, `tests/showcase-browser.e2e.mjs`, `package.json`, `docs/execution/**`

## Data / Flags
No table, no migration, no flag. New staff routes: `GET /api/admin/curriculum/dashboard`, `GET /api/admin/preview/missions/:id?band=`, `POST /api/admin/preview/missions/:id/steps/:n/answer`, `POST /api/admin/preview/hint`. The public level answer gets a `skills` list (names only).

## Decisions taken (and why)
- The 14 sections of the control center are fixed by the kit, so the dashboard and the preview sit under the Content section as tabs (`/admin/content/dashboard`, `/admin/content/preview`), not as a 15th section.
- The preview scores on the server and writes nothing (no progress row, no event, no learner). The band only changes how the player draws a mission; it never changes the content.
- A level needs a plan only when payments are open (`/api/plans` says so); with payments closed nothing shows a lock.
- The samples that play without an account are the three trial missions of each world (VP-2); every world on the page links to them.

## Tests
`content-admin.test` (staff only, the numbers add up, the preview forgets), `showcase-browser.e2e` (21 checks: public page, lock, dashboard, preview in band D, Arabic at 390 px, a visitor).

## Acceptance map
- Public `/curriculum`: every world, level, skill; samples; a lock: `showcase-browser`.
- Admin preview as a child for any band and any mission, no child account: `content-admin.test`, `showcase-browser`.
- Admin content dashboard with counts by world, level, band, activity type, status, and the gaps: `content-admin.test`, `showcase-browser`.

## Rollback
Revert the PR. No data.

## Decisions needed
none
