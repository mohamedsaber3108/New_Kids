# Phase 3: Plans and prices

The plans become data that the owner controls from Admin, with the dollar as the base.

Do the steps in order. Read `03_RULES_AND_SCOPE.md` once before the first step.

## Step 18. Plans as data

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-12 | one | the step before it | PLANS_V2 | H1 |

**Why.** Today only three plans can exist and an order can only be in Egyptian pounds.

**What is there today**

- `PLAN_ORDER` and a database rule fix the ids FREE, CHILD and FAMILY.
- A plan belongs to the parent. The new prices are for each child.

**What to do**

1. Add the option for foreign keys to the migration runner, then the migration and the seed.
2. Move the reference tests to `tests/`.
3. Run it on a copy of a database with one order and one paid period.

**What not to do**

- No screen changes in this PR.

**Done when**

- Old orders and periods have the same count and end dates.
- The reference tests pass inside the repository.

**Read first:** `specs/PLANS_ENGINE.md`, `specs/PRICING.md`, `reference/migration.reference.mjs`, `data/plans.seed.json`.

**Files you may change:** `server/billing/**`, `server/routes/billing.mjs`, `server/app.mjs`, `server/migrate.mjs`, `server/db.mjs`, `server/data/**` (new). Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 18`

## Step 19. One decision about access

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-12 | one | step 18, 04 | PLANS_V2 | H1 |

**Why.** One function that decides means no page can disagree with another.

**What is there today**

- The gate knows level numbers only. With the free level fixed at 1, a free child of 14 would get only missions written for age 7.

**What to do**

1. `valueOf` and `missionGate` replace every old check.
2. The free level is counted from the start level of step 04. Level 1 stays open too.
3. Worlds chosen for each child, with one change a month.
4. The quote with sibling lines.
5. Old CHILD and FAMILY periods are honoured until they end.

**What not to do**

- A child never sees a price or a plan name.
- Remove the older entitlement code only when a test proves nothing uses it.

**Done when**

- A test proves that no route compares a plan name.
- A free child of 14 opens a level for their age.
- A finished mission opens after the period ends.

**Read first:** `specs/PLANS_ENGINE.md`, `reference/entitlements.mjs`.

**Files you may change:** `server/billing/**`, `server/routes/billing.mjs`, `server/app.mjs`, `server/providers/payments.mjs`, `server/routes/missions-v2.mjs`, `server/routes/today.mjs`, `server/routes/week-summary.mjs`, `server/routes/practice.mjs`, `server/routes/family.mjs`, `server/engines/level-path.mjs`, `src/child-home.jsx`, `src/level-path.jsx`, `src/guardian-plans.jsx`, `src/world-hubs.jsx`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 19`

## Step 20. Full control from Admin

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-12 | one | step 19 | PLANS_V2 | H2 |

**Why.** The owner asked to raise "2" to "3" and to add to a plan by himself.

**What is there today**

- Admin edits two prices, the number of children and on or off.

**What to do**

1. The grid of features and plans, prices, a new plan, a line delivered by people, add-ons (off).
2. Preview, publish with step-up, history, restore.

**What not to do**

- Safety and data rights stay locked and equal in every plan.

**Done when**

- In the browser: Pro worlds 2 to 3, publish, the child opens a third world without a release.
- Two admins who publish at once: one wins and the other sees why.

**Read first:** `specs/PLANS_ENGINE.md`.

**Files you may change:** `server/billing/**`, `server/routes/billing.mjs`, `server/app.mjs`, `src/admin-control/**`, `server/engines/admin/**`, `server/routes/admin-engines.mjs`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 20`

## Step 21. Countries and currencies

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-13 | one | step 20 | MARKETS | H3 |

**Why.** The owner's rule: no country is ever converted from the Egyptian pound.

**What is there today**

- Every order is in EGP. Money is always written with two decimals.

**What to do**

1. Countries in the catalogue, `fx_rates`, and the rate source with a test double.
2. The daily job: keep, apply, review, reject. An alert for an old or strange rate.
3. Decimals from the currency.
4. Admin: the price a parent sees, the rate and its age, a manual price.
5. Outside Egypt the charge is in USD, written beside the local price.

**What not to do**

- No network in tests.
- No price is taken from the browser.

**Done when**

- Changing the EGP price changes no other country.
- With the source switched off the site shows USD and no error.

**Read first:** `specs/CURRENCY.md`, `reference/money.mjs`, `data/markets.seed.json`.

**Files you may change:** `server/billing/**`, `server/routes/billing.mjs`, `server/app.mjs`, `server/providers/mpgs.mjs`, `server/providers/fx.mjs` (new), `server/migrate.mjs`, `src/admin-control/**`, `src/pricing.jsx`, `src/guardian-plans.jsx`, `server/engines/admin/**`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 21`

## Step 22. Plans on the landing page and the pricing page

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-14 | one | step 21 | PLANS_V2 | H4 |

**Why.** The page and the platform must say the same thing.

**What is there today**

- `/pricing` shows Child 199 and Family 299.

**What to do**

1. Read everything from `GET /api/plans`: month or year, country, number of children, sibling saving, LIVE features.
2. A sample report about an invented child, marked as a sample.
3. Replace "every world stays open" in both languages.
4. Payments closed: "Start free" and "paid plans open soon".
5. Allow the main USAM site to read the plans; its address comes from configuration.
6. For a child of 11 or more, say which levels are published now.

**What not to do**

- No countdown, no invented old price, no fake review.

**Done when**

- A test compares every price on the page with the API.
- A feature that is not LIVE is not in the HTML.
- Two children on Pro in Egypt show 478 with the seed values.

**Read first:** `specs/PUBLIC_AND_GROWTH.md`, `specs/PRICING.md`.

**Files you may change:** `server/billing/**`, `server/routes/billing.mjs`, `server/app.mjs`, `src/pricing.jsx`, `src/billing.css`, `src/landing-sections.jsx`, `src/landing-hero.jsx`, `src/landing.css`, `src/public-journey.jsx`, `src/public-info.jsx`, `src/main.jsx`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 22`
