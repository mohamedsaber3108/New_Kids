# Phase 6: Waits for the owner

Two steps that must not start before outside answers arrive. Payments are the last step of all.

Do the steps in order. Read `03_RULES_AND_SCOPE.md` once before the first step.

## Step 37. Live Azouz inside a mission

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-20 | 3 | step 33, 16 | the present provider switch | H12 |

**Why.** A live model helps only when it is safe for children and legal.

**What is there today**

- The provider layer exists and is off.

**What to do**

1. PR A: 200 or more red-team cases in both languages, and the runner.
2. PR B: tools with server checks, removal of personal data, consent, limits, fallback, counted sessions. Demo family only.
3. PR C: sessions and cost in Admin, one switch that stops everything.

**What not to do**

- Do not start before O11 and O22 are answered and the owner says so.

**Done when**

- All nine conditions of `specs/AZOUZ.md` are shown one by one.
- Provider off, slow or answering nonsense: the child continues with the rules.

**Read first:** `specs/AZOUZ.md`.

**Files you may change:** `server/providers/ai.mjs`, `server/engines/safety/**`, `server/routes/**`, `server/app.mjs`, `server/migrate.mjs`, `src/companions.*`, `src/mission-player-v2/**`, `src/admin-control/**`, `src/guardian*.jsx`, `server/engines/admin/**`, `package.json`, `package-lock.json`, `server/redteam/**` (new). Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 37`

## Step 38. Payments through Bank of Alexandria, the last step

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-21 | one | step 22 | PAYMENTS_ENABLED | H13 |

**Why.** The owner decided that payments come last.

**What is there today**

- Hosted Checkout is prepared for EGP and is off.

**What to do**

1. Connect the family quote with the currencies the bank allows.
2. Verify amount, currency and order on the server. One period for each child. Refund by order.
3. Receipt, a new `PAYMENTS_SETUP.md` and a launch page with the conditions of `01_ROADMAP.md`.

**What not to do**

- No live part before O19, O21 and O23.
- No secret in chat, code, logs or tests. The owner types it on the server.

**Done when**

- A changed amount or currency opens nothing.
- Two returns from the bank open one period.
- A refund closes the periods of that order.
- The flag stays OFF until the owner turns it on.

**Read first:** `specs/CURRENCY.md`, `owner/DECISIONS_AND_BANK.md`.

**Files you may change:** `server/billing/**`, `server/routes/billing.mjs`, `server/app.mjs`, `server/providers/mpgs.mjs`, `src/guardian-payments.jsx`, `src/guardian-plans.jsx`, `src/admin-control/**`, `docs/execution/PAYMENTS_SETUP.md`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 38`
