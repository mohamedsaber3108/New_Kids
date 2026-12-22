# PAYMENTS_SETUP: turn on plans and payment (for the owner)

Payments go through Mastercard Gateway (MPGS) of Bank of Alexandria, Hosted Checkout. The parent pays on the bank's own page (3-D Secure). Our server never sees or keeps a card.

You type the bank's details yourself on the server. Do not send them to anyone, and do not paste them in chat, in GitHub or in an email. Nothing in the code or in the tests holds a real value.

## What the bank gives you
Four things (the bank's onboarding mail or portal):
- Gateway host: a web name such as `test-gateway.example.com`. No `https://`, no path.
- Merchant ID.
- API password (this is the secret).
- API version: a number such as `100`.

Start with the bank's TEST details. Switch to the live details only after the five-minute test below works.

## 1. Type them on the server
On the server named New_kids:

```
sudo nano /opt/usam-new/.env
```

Add these lines. Type the real values yourself, then save with Ctrl+O, Enter, Ctrl+X:

```
PAYMENTS_PROVIDER=mpgs
MPGS_GATEWAY_HOST=
MPGS_MERCHANT_ID=
MPGS_API_PASSWORD=
MPGS_API_VERSION=
PUBLIC_ORIGIN=https://kids.usamif.com
```

`PUBLIC_ORIGIN` is probably there already. Keep it as it is.

## 2. Restart
```
cd /opt/usam-new && sudo docker compose up -d
```

If a value is wrong the server starts anyway and writes one line `mpgs_settings_invalid` in its log (it names the setting, never the value). Payments stay closed.

## 3. Prices
Prices are in the control center, section Plans and prices (`/admin/control/plans`). They are in Egyptian pounds with VAT included. Today: Child 199 a month or 1,990 a year, Family 299 a month or 2,990 a year. A year is 10 months. Only the owner can change them, with a fresh step-up, and each change is in the audit log.

## 4. Five-minute test with a bank test card
1. In the control center, Flags: turn on `PAYMENTS_ENABLED`. (Until you do, every family keeps full access and nobody can pay.)
2. Sign in as a parent. Open `https://kids.usamif.com/pricing`, choose Child, one month, then "Pay on the bank page".
3. On the bank's page use the test card the bank gave you. You come back to "We received your payment. Your plan is open now."
4. Open `/guardian/payments`: the plan and the end date are there, and a receipt row.
5. As a free child, a mission of level 2 or more shows a calm lock; after the payment it plays.

If the bank's page does not open at step 2, send the bank's technical contact this line: "Hosted Checkout, INITIATE_CHECKOUT with checkoutMode WEBSITE, redirect to /checkout/pay/{session id}". Do not send them any password.

## 5. How it behaves
- A plan opens only after our server asks the bank and the bank says the money was captured, for the same amount. A browser claim opens nothing.
- Prepaid, no automatic renewal. A second payment before the end adds a new period after the first (nothing paid is lost).
- Reminder emails 7 days and 1 day before the end (they need the email service: `docs/execution/EMAIL_SETUP.md`).
- Refunds: only the owner, in the control center, with a written reason. The money goes back through the bank and the paid period ends.
- Free plan: level 1 of every world and 10 new practice items a day. With `PAYMENTS_ENABLED` off, nothing is limited.

## 6. Turn it off again
Turn off `PAYMENTS_ENABLED`. Every family has full access at once. Nothing is deleted: orders and paid periods stay in the database.
