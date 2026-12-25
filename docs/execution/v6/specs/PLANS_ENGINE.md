# Spec: the plans engine and the admin (VP-12)

Absorbs the plans and prices part of T036 / P-65. Coupons and finance views of P-65 stay in VP-19 and T036.

## Data
Reference code that runs: `reference/migration.reference.mjs`, `reference/entitlements.mjs`. The rebuild was tried on a database made by this repository at migration 30, with one order and one paid period: rows kept, foreign keys clean.

| Table | Purpose |
|---|---|
| `catalog_versions` | The whole catalogue as one JSON body: plans, prices, features, sibling discount, add-ons. One row is PUBLISHED. Older rows are ARCHIVED and never edited |
| `plans` | Only the identity of a plan. The fixed list of ids goes away. CHILD and FAMILY stay with `legacy=1` |
| `orders` | Any currency, with exponent, country, catalogue version and the full quote |
| `order_items` | One line for each child: plan, full price, discount, amount |
| `plan_grants` | One paid period for one child. `learner_id` empty means an old family period |
| `learner_worlds` | The worlds chosen for a child |
| `fx_rates` | Used by VP-13 |

**Migration trap.** `runMigrations` opens a transaction before `up`, and SQLite ignores `PRAGMA foreign_keys` inside a transaction. Dropping `orders` with foreign keys on would delete the paid periods. Add an option to the runner (`foreignKeysOff: true`) that turns them off before BEGIN, runs `PRAGMA foreign_key_check` before COMMIT and turns them on again. Remove BEGIN and COMMIT from the reference function when you use it there. The down step refuses when an order exists, as in migration 30.

## One access decision
- `valueOf(feature, context)` and `missionGate(mission, context)` are the only two functions that decide. Every route uses them. No route compares a plan name.
- The free levels are counted from the stored start level of the child in each world (`start` in the context). Level 1 stays open too.
- Unknown feature or a mission without a level or world: closed.
- `PAYMENTS_ENABLED` off: everything open, as today. The demo family sees everything.
- The context of a child: their active period, else an old family period of the parent (all worlds open), else FREE.
- Replace every present call of `missionGate` and `entitlementOf`: the old mission routes, missions v2, today, week, practice, adding a child and billing. Find them with `grep -rn "missionGate\|entitlementOf" server`.
- Remove `server/providers/payments.mjs` and `subscriptions` use only after a test proves no route needs them. Keep the table.

## API
| Route | Who | Does |
|---|---|---|
| `GET /api/plans?country=EG` | public | published plans, prices for that country, LIVE features only |
| `GET /api/guardian/billing` | parent | each child: plan, end date, chosen worlds, changes left |
| `PUT /api/guardian/children/:id/worlds` | parent | choose worlds; limit and monthly change checked on the server |
| `POST /api/guardian/quote` | parent | `[{learnerId, planId}]`, period, country: lines, discount, total. The server calculates; the browser never sends an amount |
| `GET /api/admin/catalog-versions` | finance.read | list and one version |
| `POST /api/admin/catalog-versions` | prices.write | new draft from the published one |
| `PUT /api/admin/catalog-versions/:id` | prices.write | edit a draft; refused for other states |
| `POST /api/admin/catalog-versions/:id/publish` | prices.write and step-up | checks `publishProblems`, archives the old one, writes the audit |
| `POST /api/admin/catalog-versions/:id/restore` | prices.write and step-up | makes a new version from an old one |

Add each admin route to `server/engines/admin/permissions.mjs`. Its test lists every route.

## Admin screen `/admin/control/plans`
1. **Grid**: features in rows, plans in columns, every cell editable by its type (switch, number or "all", list). State badge beside each feature. Locked rows show a lock and a reason.
2. **Prices**: EGP and USD for month and year, sibling percent, maximum children, countries of a plan.
3. **Add a plan**: id, two names, copied values from an existing plan.
4. **Add a line delivered by people**: for example a monthly group meeting. Names in two languages, plans, who delivers it, the first date. It is shown on the page and opens nothing in the code. It cannot be published without the person and the date.
5. **Add-ons**: a product with its own price and length, off by default. Types: `WORLD_PACK` (one more world for N months) and `SEASON` (a seasonal journey). No add-on is created by the seed.
6. **Before publishing**: what changed, how many active children it touches, and a preview as a parent in Egypt, India and Saudi Arabia, on a phone and on a computer.
7. **History**: every version with the person, the time, the note and Restore.

A new behaviour needs code once. After that its switch and its limits are data. The screen says so in one line.

## Tests that must exist
- Everything in `reference/reference.test.mjs`, moved to `tests/`.
- The owner's example: Pro worlds 2 to 3 in Admin, publish, a Pro child opens a third world without a new sign-in and without a release.
- Lower 3 to 2: a family that paid before keeps 3 until the end date, a new family gets 2.
- A finished mission opens after the period ends.
- A free child of 14 opens a level for their age, and changing the age twice in 90 days opens nothing new.
- Sibling rounding: the lines always add up to the total and to the amount sent to the gateway.
- A child session gets 403 from every billing route and no response a child receives holds a price.
- Two admins publish at the same time: one wins, the other gets a clear conflict.
- Removing a safety feature from a plan is refused.
