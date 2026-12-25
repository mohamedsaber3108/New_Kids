# Spec: countries, currencies and tax (VP-13)

Owner rule: the dollar price is fixed. Egypt has its own price. Any other currency is calculated from the dollar, never from the pound. Reference code: `reference/money.mjs`. Seed: `data/markets.seed.json`.

## Price of a plan in a country
1. Egypt: the EGP price. No rate is used.
2. Another country in the list: USD price × rate, rounded to a friendly price of that currency (India 549, not 549.28).
3. A country not in the list, or no healthy rate: the USD price.
4. A year is ten times the rounded month.
5. Admin can fix a price for one country by hand. This is off everywhere at the start.

The table of local prices in the pricing file is stored as `file_prices`. Use it only to compare after the first fetch: a difference above 10% is shown to the owner.

## Rates
- An adapter `server/providers/fx.mjs` with one function, `latest()`. It sends no data about a user.
- First source: the open endpoint of ExchangeRate-API. Its terms, read on 2026-12-24: updated once a day, caching allowed also for commercial conversion, **a link "Rates By Exchange Rate API" is required on the pages that use the rates**, and re-distributing the data is not allowed. Read them again when you build: https://www.exchangerate-api.com/docs/free. The adapter must be easy to replace.
- Fetch once a day. A drift under 5% changes nothing, so a parent does not see a new price every morning. From 5% the new rate applies. Above 20%, or a first rate, it waits for a click in Admin.
- No good rate for 7 days: the country falls back to USD and an alert is raised.
- `/api/plans` never exposes the rate table.

## Which country
- The parent chooses the country. The first suggestion comes from the browser language region, without a location service and without storing an address. The choice is saved in the account.
- Plus is offered only in its six countries.
- Choosing Egypt gives the EGP price. Checking that the card is really Egyptian depends on what the bank returns; see the bank questions in `owner/DECISIONS_AND_BANK.md`. Until then the billing country is what the parent states, and it is saved on the order.

## What is charged
- Egypt: EGP.
- Other countries: **USD**, until the bank confirms more currencies. The page shows both: "About ₹549. You will be charged $5.99."
- Mastercard's gateway can convert to the card's own currency (Dynamic Currency Conversion). It needs a registration with its provider, now FEXCO, and it uses that provider's rate. Do not switch it on without the owner: two conversions on one page confuse a parent. Source: https://developer.mastercard.com/mastercard-gateway/documentation/gateway-features/dynamic-currency-conversion/

## Decimals
Use the exponent of the currency everywhere: EGP and USD 2, JPY 0, JOD 3. Change `minorToDecimal` and the check of the captured amount in `server/providers/mpgs.mjs`. Test 0, 2 and 3.

## Tax
- Egypt: 14% included and shown as such.
- Elsewhere: one line "Tax not included". The percentages in the seed come from the pricing file and are **not verified**. They stay out of the calculation until an accountant approves a country (`tax_approved` per country, off).

## The quote
An order stores the country, both currencies, the rate and its time, the lines, the discount, the tax line and the catalogue version. A quote is valid for 30 minutes. A changed catalogue asks the parent to look again.

## Tests
Everything about money in the reference test, plus: changing the EGP price changes no other country; a USD change moves all of them; a rate that is 0, missing, old or ten times larger; the browser sends a different amount; Arabic and English pages use Western digits.
