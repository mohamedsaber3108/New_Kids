# VP-3 plan: plans and payment (MPGS, flag OFF)

## Goal
Three plans (Free, Child, Family) with prices in a table, one server-side access check, a public `/pricing`, a parent payments page and a Hosted Checkout payment through MPGS of Bank of Alexandria. Everything is closed behind `PAYMENTS_ENABLED` (OFF): until the owner turns it on, every family keeps full access and nobody can pay.

## Files
`server/migrate.mjs`, `server/billing/plans.mjs`, `server/providers/mpgs.mjs`, `server/providers/email.mjs`, `server/routes/billing.mjs`, `server/routes/missions-v2.mjs`, `server/routes/practice.mjs`, `server/engines/admin/permissions.mjs`, `server/app.mjs`, `src/pricing.jsx`, `src/guardian-payments.jsx`, `src/billing.css`, `src/admin-control/plans.jsx`, `src/admin-control/index.jsx`, `src/mission-player-v2/index.jsx`, `src/catalog.jsx`, `src/main.jsx`, `src/public-info.jsx`, `tests/billing.test.mjs`, `tests/billing-practice.test.mjs`, `tests/billing-browser.e2e.mjs`, `tests/helpers/mock-mpgs.mjs`, `tests/admin-2fa.test.mjs`, `scripts/verify-browser.mjs`, `package.json`, `docs/execution/**`

## Data
Migration 30: `plans` (prices in piasters, VAT included; seeded Free 0, Child 19900 / 199000, Family 29900 / 299000; max children 1 / 1 / 4; Free: level 1 only, 10 practice items a day), `orders` (one payment attempt, status CREATED / PAID / FAILED / CANCELED / REFUNDED, gateway references only), `plan_grants` (the paid period; a second period of the same plan starts where the first ends). No card data.

## Flags
`PAYMENTS_ENABLED`, OFF. Server settings (not flags): `PAYMENTS_PROVIDER=mpgs`, `MPGS_GATEWAY_HOST`, `MPGS_MERCHANT_ID`, `MPGS_API_PASSWORD`, `MPGS_API_VERSION` (typed by the owner on the server, see `PAYMENTS_SETUP.md`).

## Tests
- `tests/billing.test.mjs` (15): prices, flag OFF, lock and unlock, checkout amount from the table, secret never exposed, no grant without a gateway capture, same amount, stacking, children limit, who may call what, no gateway, admin price changes, refund, reminders, settings checks, gate, a parent who never returned.
- `tests/billing-practice.test.mjs`: the daily cap.
- `tests/billing-browser.e2e.mjs`: pricing closed and open, lock for a free child, pay on the (mock) bank page and return, receipt, level 2 opens, admin changes a price, Arabic 390 px, keyboard.

## Acceptance map
- Entitlements FREE/CHILD/FAMILY from the table, one check function for every route that serves a mission: `missionGate` + `tests/billing.test.mjs`.
- Locked missions show a lock and the plan that opens them: 403 `plan_required` with `needs`, lock card in the player, "Opens with a plan" in the catalog: `billing-browser`.
- `/pricing` with the three plans and a parent-only checkout: `billing-browser`.
- MPGS Hosted Checkout, server to server confirmation, idempotent by order id, no card data: `billing.test`.
- Mock gateway for tests: `tests/helpers/mock-mpgs.mjs`.
- `PAYMENTS_SETUP.md`: where the owner types the credentials and a 5-minute test.
- Receipts and reminders by email, payments page, refunds by admin only: `billing.test`, `billing-browser`.
- Until the owner switches on `PAYMENTS_ENABLED`, every family keeps full access: `billing.test` (flag OFF).

## Rollback
Turn off `PAYMENTS_ENABLED`. To remove the code, revert the PR; migration 30 has a down step that drops the three tables, and refuses when any order exists (money records are never dropped by a rollback).

## Decisions needed
none (the owner's prices and the MPGS choice are in `VISIBLE_PRODUCT_PLAN.md`).
