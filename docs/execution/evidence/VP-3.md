# VP-3: plans and payment (MPGS through Bank of Alexandria), flag OFF

missions playable 336 / 2688 (12.5%). Payments are closed: the flag `PAYMENTS_ENABLED` is OFF, so every family keeps full access and nobody can pay until the owner sets the bank details and turns it on (`docs/execution/PAYMENTS_SETUP.md`, owner item O19).

## What a parent or child can do now (once the owner opens payments)
- Parent: open `/pricing` (Free 0, Child 199 a month or 1,990 a year, Family 299 or 2,990, Egyptian pounds, VAT included, prices from the admin table), choose a plan, pay on the bank's own page, come back and see the plan and its end date, see every payment in `/guardian/payments`. Prepaid, no automatic renewal.
- Child: with a free family, level 1 of every world plays; level 2 and above shows a calm "ask a parent" card with no price.
- Owner: change prices in `/admin/control/plans` (a fresh step-up is always needed), refund an order with a written reason.

## Screenshots (`docs/execution/evidence/VP-3/`)
- `pricing-closed-en-1280.png`: payments closed ("not open yet", paid plans say coming soon)
- `pricing-open-en-1280.png`: payments open, "Choose this plan"
- `pricing-ar-390.png`: Arabic, 390 px
- `lock-child-ar-390.png`: the calm lock a free child meets
- `payments-buy-en-1280.png`, `payments-paid-en-1280.png`: the parent pays on the bank page and comes back
- `admin-plans-en-1280.png`: the plans table

## Tests
- `npm test`: 984 tests, 981 pass, 0 fail, 3 todo or skipped by design. New: `tests/billing.test.mjs` (20), `tests/billing-practice.test.mjs` (1).
- `npm run verify:browser`: all green. BROWSER 50, LEVEL PATH 17, MISSION PLAYER 11/15/14, CMS 10, ADMIN CONTROL 54, DISTRESS 30, CATALOG 38, FAMILY DEVICE 23, VP-10 PLAY 86, TRIAL 32, BILLING 25.
- `npm run verify`: passes (test:e2e 18/50/457/75, entrypoint 7, fonts, coverage gate). `npm run lint`: 0 errors, 17 warnings.
- `npm run ui:gate:ci`: 0 blocking, token lint 0, copy lint 0. Entry JS 232.7 KB (the control center now loads on demand); all JS exactly at the 250 KB budget, so VP-5 must split code before adding more (warning, not a failure).

## Reviewers
Two rounds, security and payments, UX and child safety.
- Round 1 (NEEDS WORK, 5 serious security and 12 serious UX): fixed. A failed bank attempt can still be paid on the same session (FAILED is not final); money captured for another amount goes to REVIEW and can be refunded; refunds are claimed first with the period closed (REFUND_PENDING), roll back only on a clear refusal and never refund twice; a fresh step-up is always needed for a price change or a refund; older missions (sessions and attempts) and the add-child route are gated; a mission without a level is locked; payments are open only with the flag AND the gateway AND the public address; a child never sees prices; year wording comes from the table; reminder promise only when email is set up; recovery from a closed bank tab, a double click, an unsure answer and a bad return link; admin form checks.
- Round 2: UX PASS. Security found 3 more serious items, all fixed: two concurrent refunds (the claim is now exclusive and the rollback is guarded), the refund transaction id (a new one per attempt, kept for retries), failed orders starving the scheduled pass (asked orders move to the back of the queue). Pending refunds are closed by the scheduled pass, which now runs whatever the flag says.
- Left on purpose (OPEN_GAPS G42): no child message yet for the daily practice limit (the practice screen is T048), the bank host check accepts any dotted name from the server environment, month-end drift of stacked periods, money records cascade when a guardian is deleted (decide with account deletion), keyboard stop on the payments table, Arabic plural of the practice line.

## Rollback
Turn off `PAYMENTS_ENABLED`: every family has full access at once. Nothing is deleted (orders and periods stay). To remove the code, revert the PR; migration 30 has a down step that refuses while any order exists (money records are never dropped by a rollback).
