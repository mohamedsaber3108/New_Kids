# Phase 1: Fix the base

Every page tells the same truth, every finished mission counts, and a child starts at the right age. Nothing new is added here.

Do the steps in order. Read `03_RULES_AND_SCOPE.md` once before the first step.

## Step 01. Install the kit and the scope check

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-11 | one | nothing | none | none |

**Why.** The rest of the work is measured by these files, so they go in first.

**What is there today**

- The checklist has sections A to F. The counter reads only those letters.
- Kit v6.0 may already be in `docs/execution/v6/`. See `02_REPLACE_V6.0.md`.

**What to do**

1. Unzip into `docs/execution/v6/`.
2. Run `tools/validate.mjs`, the reference tests and `tools/apply-checklist.mjs`.
3. Add the owner order of 2026-12-24 to AUTOPILOT.md, with a link to `03_RULES_AND_SCOPE.md`.
4. Run `tools/scope-check.mjs --step 01` on this PR and paste its output.

**What not to do**

- Do not start any product change in this PR.

**Done when**

- `tests/owner-requests.test.mjs`, `tests/copy-lint.test.mjs` and `tests/open-gaps.test.mjs` pass.
- The report shows the new total of owner requests.

**Files you may change:** `scripts/owner-requests-count.mjs`, `.kiro/steering/autopilot.md`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 01`

## Step 02. Seven worlds and one true number on every page

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-11 | 2 | the step before it | none | H5 |

**Why.** A parent reads seven worlds on the landing page and five on the next one. That costs trust before the first mission.

**What is there today**

- `/worlds`, `/app/worlds`, `/app/progress`, `/app/practice`, `/app/challenges`, `/app/search` and three admin pages use the 5 old worlds of `src/data.js`.
- `/worlds` prints its five worlds twice.
- `/characters` says six guides and shows 15. The admin AI page also says six.
- `/app/domains/math` opens the not-found page.

**What to do**

1. Make these pages read the curriculum catalogue of 7 worlds.
2. Keep the old creativity activities under "Mira's studio". Old links and old progress keep working.
3. Open every one of the 7 worlds by its address.
4. Take every count of worlds, guides, missions and levels from the data.
5. Remove the second list on `/worlds`.
6. Search finds the v2 missions.

**What not to do**

- Do not delete old activities, old ids or old progress.
- Do not redesign the pages. Only the data and the counts change.

**Done when**

- A visitor sees the same 7 worlds on the landing page, `/worlds` and inside the app.
- A test fails when a public page holds a written count.
- An old link to a creativity activity still opens.

**Read first:** `analysis/SITE_AUDIT.md`, `specs/PUBLIC_AND_GROWTH.md`.

**Files you may change:** `src/data.js`, `src/public-journey.jsx`, `src/world-hubs.jsx`, `src/world-links.jsx`, `src/catalog.jsx`, `src/catalog.css`, `src/age-challenges.js*`, `src/practice-screen.jsx`, `src/main.jsx`, `src/landing-sections.jsx`, `src/admin-content/**`, `src/admin-insights.jsx`, `src/admin-operations.jsx`, `src/companions.jsx`, `server/app.mjs`, `server/routes/content.mjs`, `server/routes/curriculum.mjs`, `server/spa-routes.mjs`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 02`

## Step 03. One progress system: a finished mission counts everywhere

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-11 | one | the step before it | none | H15 |

**Why.** This is the most serious fault found. The child works and the rewards say zero. The parent opens the monthly report and it says there is no data.

**What is there today**

- Tested locally on `a30c879`: a child finished 3 v2 missions. The home page showed goal 3 of 2 and streak 1. The week summary showed 3.
- The same child: XP 0, all four achievements 0, daily goal page 0, family summary 0 missions, monthly report `hasData: false`.
- Cause: `gamificationSummary` in `src/platform-engines.js`, the daily goal, the family summary and `server/engines/monthly-report.mjs` read the old tables. The v2 player writes `mission_step_progress` and `learning_events`.

**What to do**

1. Write one server function that returns what a child finished, from both systems, each mission once, with world, level and time.
2. Use it in the snapshot, XP, achievements, daily goal, streak, family summary, monthly report and `next-best-action`.
3. Keep one streak rule. `streakOf` in `server/routes/today.mjs` is the one that is right today.
4. Existing children get credit for v2 missions they already finished. Nobody loses XP, coins or a badge.

**What not to do**

- Do not add new badges, coins or levels.
- Do not change how mastery is calculated.

**Done when**

- A test finishes 3 v2 missions through the API and gets the same count from home, XP, achievements, daily goal, family summary, week and month.
- A child with old progress only has the same XP, coins and badges before and after.
- A replayed mission is not counted twice.

**Read first:** `analysis/SITE_AUDIT.md`.

**Files you may change:** `server/app.mjs`, `server/routes/today.mjs`, `server/routes/week-summary.mjs`, `server/routes/family.mjs`, `server/routes/next-best-action.mjs`, `server/engines/monthly-report.mjs`, `server/engines/insights.mjs`, `server/engines/finished-missions.mjs` (new), `src/platform-engines.js`, `src/guardian-monthly.jsx`, `src/streak-words.js`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 03`

## Step 04. A child starts at the right age

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-11 | one | the step before it | none | H16 |

**Why.** An older child who opens a first mission written for age 7 leaves, and will not come back.

**What is there today**

- Tested with ages 8, 10, 12 and 14: after placement each one gets `eng.L01.s1-learn-1`.
- `entryLevelFor` in `server/engines/level-path.mjs` already knows the first level of each band (1, 7, 13, 19). The daily plan does not use it.
- Levels 13 and 14 were published on 2026-12-24. Levels 15 to 24 are not published.

**What to do**

1. Give each child a start level for each world: the entry level of their band, moved by placement as the level path already does.
2. If that level is not published in a world, start two levels below the highest published one, never below 1. Move the child up by itself when their own level is published and they have not started that world.
3. `today`, `next-best-action` and the level path use the same start level.
4. Lower levels stay open for a child who wants them.
5. Tell the parent of a child aged 11 or more, in one honest line, which levels are ready now.

**What not to do**

- Do not move a child who already finished missions in a world.
- Do not hide lower levels.

**Done when**

- A test for ages 7, 9, 11 and 14 shows four suitable first missions with today's content and with level 13 published.
- A child with progress keeps their place.

**Read first:** `analysis/MISSION_QUALITY.md`.

**Files you may change:** `server/engines/level-path.mjs`, `server/engines/next-best-action.mjs`, `server/routes/today.mjs`, `server/routes/next-best-action.mjs`, `server/routes/curriculum.mjs`, `server/routes/band.mjs`, `server/app.mjs`, `server/migrate.mjs`, `src/level-path.jsx`, `src/child-home.jsx`, `src/placement.js*`, `src/guardian-details.jsx`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 04`

## Step 05. Clean the small faults on the pages

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-11 | 2 | the step before it | none | H17 |

**Why.** Each fault is small. Together they make the site feel unfinished.

**What is there today**

- The Azouz button covers text at 375 on many pages, also on parent pages and on the payments page.
- Arabic pages show LEARNING, STORY LIBRARY, DECISION SIMULATIONS and raw ids such as `english` and `coding`.
- "Add a child" opens filled with the name and age of the child who is already there.
- Text shows "7.5 minutes" and "0 of 192 missions".
- `/app/rewards/shop` and `/app/leaderboard` show the rewards page.
- Stories, practice and rewards use characters such as ✦ and ✳ as icons.

**What to do**

1. Keep the Azouz button inside the child area only, and give the page enough space below it.
2. Give every visible id a name in both languages. Add a test that finds Latin words on Arabic pages, with a short list of allowed names.
3. Open "Add a child" empty.
4. Round minutes to whole numbers. Show progress inside the present level, for example "2 of 16 in this level".
5. Send `/app/leaderboard` to rewards with a redirect. There is no ranking of children on this platform.
6. Use the drawn world icons of `src/ui/WorldIcon.jsx`.

**What not to do**

- No new page, no new section, no new colour.
- Do not change texts that are already right.

**Done when**

- Every point of the table in `analysis/SITE_AUDIT.md` marked step 05 has a before and after screenshot.
- The UI gate passes with an updated baseline only for the pages in the table.

**Read first:** `analysis/SITE_AUDIT.md`.

**Files you may change:** `src/*.jsx`, `src/*.css`, `src/admin-content/**`, `src/admin-control/**`, `src/ui/**`, `server/spa-routes.mjs`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 05`

## Step 06. Let search engines read the site

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-11 | one | the step before it | none | H5 |

**Why.** Parents search in Arabic for coding and learning for children. Today every address gives the same empty first page.

**What is there today**

- No canonical link, robots file, sitemap, share image or structured data.

**What to do**

1. Put title, description, canonical, share title and image in the first HTML of each public route.
2. Make `robots.txt` and `sitemap.xml` from `server/spa-routes.mjs`. Areas behind sign-in are not indexed.
3. Add structured data for the organisation. No ratings.
4. If both languages share one address, leave language alternates out and write a gap for it.

**What not to do**

- No new landing pages in this step.
- No claim that is not true on the site.

**Done when**

- `curl` of three public pages shows three different titles and canonicals.
- A private page has `noindex`.

**Read first:** `specs/PUBLIC_AND_GROWTH.md`.

**Files you may change:** `index.html`, `public/**`, `server/spa-routes.mjs`, `server/app.mjs`, `server/public-head.mjs` (new). Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 06`
