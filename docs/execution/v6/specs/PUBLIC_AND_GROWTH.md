# Spec: public pages, search and growth (VP-11, VP-14, VP-19)

## One truth on every page (VP-11 part A)
- Seven worlds everywhere. `/worlds` and `/app/worlds` read the curriculum catalogue. The old creativity activities stay reachable as "Mira's studio". Old progress and links still work.
- The number of guides comes from the data. The world leads are Nova, Codey, Luma, Adam, Faris, Rex (math, with Faris), and Nour and Zein (life). Mira leads making.
- A test fails when a public page holds a written number of worlds, guides, missions or a price.

## Search (VP-11 part A)
The app is a single page, so the server must put the right head in the first HTML of each public page: title, description, canonical, Arabic and English alternates, share title, share image. Add `robots.txt` (areas behind sign-in are not indexed), `sitemap.xml` made from the public routes, and structured data for the organisation. Offers go into structured data only from the published catalogue. No ratings: there are none.
- If the two languages share one address today, do not add alternates that point to the same page. Give English its own address (`/en/...`) or leave alternates out and record it.
- One page for "برمجة للأطفال بالعربي" and one for "coding for kids in Arabic", each with a mission to play at the top.

## The plans on the landing page and `/pricing` (VP-14)
Order for the parent: play one mission, see the sample report, then the plans.
- The switch month or year, the country, a number of children. The total changes at once and shows the sibling saving.
- Each plan: price, one sentence, LIVE features only. The full table is below.
- Pro is not marked "most popular" until numbers show it.
- One sentence for each promise: what is open today.
- Payments closed: the button is "Start free" and a line says that paid plans open soon. No price test on real families.
- New sentence in place of "every world stays open": "Level 1 of every world is open for everyone. With a plan you choose the worlds that open fully."
- Questions: more than one child, changing a world, what happens when the plan ends, refunds, tax, whose data.
- Guarantee: do not publish the 14 days of the files until the owner confirms the refund text (`owner/DECISIONS_AND_BANK.md`).

The main USAM site needs the same numbers. `GET /api/plans` is public and read-only, so that site can read it. Allow only its origin.

## Growth inside the product (VP-19)
| Feature | How | Never |
|---|---|---|
| Family mission, 7 minutes | on the trial: a part for the child, a part for the parent, then a small report on the screen | ask for an email before the report |
| Siblings mission | two roles on one device, map and keys | compare the two |
| Book of the month | a PDF of the child's own work, made on our server | another child's work |
| Gift link | the parent sends one project to a grandparent; opens for 7 days; the parent can close it | be found by search; show the full name |
| Gift, coupon, start-test pass | codes stored as hashes, limits, end date; the pass gives a USAM member a free starting check for one child | stack without limit |
| Referral | both parents get days after the first payment | show it to a child |
| Pause | once a year, up to 30 days, the end date moves | hide it |
| End of period email | what the child made, the date, renew or let it end | guilt or a countdown |
| Waiting room link | the trial in kiosk mode, resets after 2 idle minutes | keep any data |
| Safety board | topics, alerts, time, what Azouz refuses | hide an alert |

Emails need O18 and a consent for marketing messages. Service emails and marketing emails are separate choices.
