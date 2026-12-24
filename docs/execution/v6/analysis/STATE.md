# The state of the platform and the critique

Read from the repository at `a30c879` (2026-12-24). Counts were made by reading the files, not from the docs.

## What is strong and stays
- Seven curriculum worlds with 24 levels each, 504 skills and 2,688 mission briefs with knowledge cards. 1,344 missions are playable (levels 1 to 12).
- Family sign-up, child sign-in on the family device, a trial without an account, the child home, the parent week page, the monthly report page, the placement, spaced review, mastery, and the control center with step-up and audit.
- A careful payment flow for one gateway: the server checks the amount and the currency with the bank, periods are prepaid, refunds are safe against double clicks.

## Findings
| # | Finding | Evidence | Fixed in |
|---|---|---|---|
| S1 | Plans are fixed in code and in the database. Only FREE, CHILD and FAMILY can exist | `PLAN_ORDER` in `server/billing/plans.mjs`; `CHECK(id IN ('FREE','CHILD','FAMILY'))` in migration 30 | VP-12 |
| S2 | Admin can edit the two prices, the number of children and on or off. It cannot edit the open levels, the daily practice, or any feature | `PUT /api/admin/plans/:id` in `server/routes/billing.mjs` | VP-12 |
| S3 | An order can only be in EGP | `CHECK(currency = 'EGP')` in migration 30 | VP-12, VP-13 |
| S4 | A plan belongs to the parent, not to a child. The new prices are per child | `plan_grants.guardian_id`, no learner column | VP-12 |
| S5 | The gate knows levels only. The new plans open worlds | `missionGate(db, learnerId, level)` | VP-12 |
| S6 | Money is always written with two decimals. Jordan has three and Japan has none | `minorToDecimal` in `server/billing/plans.mjs` and `server/providers/mpgs.mjs` | VP-13 |
| S7 | There are two entitlement systems | the older `server/providers/payments.mjs` with FAMILY_MONTHLY and FAMILY_YEARLY next to `server/billing/` | VP-12 |
| S8 | **All 1,344 playable missions use 6 activity types in 7 fixed sequences.** Each world has exactly the same numbers: 288 true or false with a reason, 240 single choices, 192 reflections, 120 orderings, 84 sorts, 72 odd-one-out. Coding, math and English feel the same | `server/content/missions-v2/*.json` | VP-11 part B, VP-15, VP-16 |
| S9 | 23 activity types are built. 17 of them do not appear in any of those missions | `SUPPORTED_TYPES` in `server/engines/activities/registry.mjs` | VP-11 part B |
| S10 | The level "project" is an `order` question and three questions around it. The child makes nothing | the 84 missions with id `*.project`; already noted in gap G40 | VP-15 |
| S11 | The site shows two world systems: 5 old worlds in `src/data.js` (used by `/worlds` and `/app/worlds`) and 7 curriculum worlds (landing, trial, child home) | `src/data.js`, `src/public-journey.jsx`, gap G43 | VP-11 |
| S12 | `/characters` says six guides. `src/data.js` holds 15 | `src/public-journey.jsx` line 10 | VP-11 |
| S13 | The public text promises that no world is ever locked. The new plans lock levels 2 and up of the worlds that were not chosen | `/worlds` intro; onboarding "Every world stays open to you" in `src/main.jsx` | VP-14 |
| S14 | No canonical link, robots file, sitemap, share image or structured data | `index.html`, `public/` | VP-11 |
| S15 | Azouz answers from rules. A live provider layer exists and is off by default | `server/providers/ai.mjs` | VP-18, VP-20 |

## Critique of the new pricing, and what I changed
| In the files | Problem | Decision |
|---|---|---|
| No free plan for Kids | The free level and the trial are built, and a parent needs to see value before paying | Keep the free plan: level 1 of every world. Approved by the owner on 2026-12-24 |
| One child per subscription | A family with three children pays three times | Same prices per child, with a sibling discount set in Admin. Approved by the owner; the 40% is my starting value |
| Max opens 5 worlds | There are 7 | Max opens all worlds. Nothing is taken from a customer |
| Teachers 1, 2, 7 and worlds 1, 2, 5 | Two numbers for one idea, and they disagree | One number: every open world comes with its teacher |
| 5M, 10M, 25M tokens | A parent cannot judge a token, and live Azouz is not on | An internal budget only. Parents will see sessions, after VP-20 |
| Token top-up for 99 EGP, own API key | Not for a children's product | Rejected |
| Game or project in every level | Not true today (S10) | Built in VP-15 before it is advertised |
| Weekly message, weekly check, 3-month comparison | Not built | Hidden from the page until LIVE |
| Safety and data rights listed as plan features | They must be the same for everybody | Locked features: Admin cannot remove them from a plan |

## The rule that ends the conflict
The published plan catalogue is one table of data. The landing page, `/pricing`, checkout, the gates and Admin all read it. A feature has a state: `LIVE`, `PARTIAL` or `PLANNED`. A public page shows only `LIVE`. So the page can never promise more than the platform does.
