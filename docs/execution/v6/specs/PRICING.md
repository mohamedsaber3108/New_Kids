# The pricing decision

Decided by the owner on 2026-12-24: the prices of the files, with the free level and a sibling discount. The machine copy is `data/plans.seed.json` and it wins over this page.

## Prices, for one child
| Plan | Egypt, VAT included | Everywhere else, tax apart | Sold in |
|---|---|---|---|
| Free | 0 | 0 | everywhere |
| Plus | not sold | $3.99 a month, $39.90 a year | India, Pakistan, Bangladesh, Indonesia, Nigeria, Kenya |
| Pro | 299 a month, 2,990 a year | $5.99 a month, $59.90 a year | everywhere |
| Max | 499 a month, 4,990 a year | $9.99 a month, $99.90 a year | everywhere |

Siblings: the dearest child pays the full price, every other child pays less. The starting value is 40% off. Pro for two children in Egypt: 299 + 179 = 478.

## What each plan opens
| Feature | Free | Plus | Pro | Max | State today | Built in |
|---|---|---|---|---|---|---|
| Worlds fully open at the same time | 0 | 1 | 2 | all | PLANNED | VP-12 |
| World changes each month | 0 | 1 | 1 | all | PLANNED | VP-12 |
| Levels open in every world, chosen or not | 1 | 1 | 1 | 1 | LIVE | done |
| New practice items a day | 10 | all | all | all | LIVE | done |
| A teacher for every open world | yes | yes | yes | yes | LIVE | done |
| Azouz leads the journey | yes | yes | yes | yes | LIVE | done |
| Journey by age and level | yes | yes | yes | yes | LIVE | done |
| Azouz adjusts the journey plan | no | monthly | monthly | weekly | PLANNED | VP-18 |
| A real game or project in every level | no | yes | yes | yes | PLANNED | VP-15 |
| A big project with several teachers | no | no | no | yes | PLANNED | VP-15 |
| Starting assessment | yes | yes | yes | yes | PARTIAL | VP-17 |
| Short weekly check | no | no | yes | yes | PLANNED | VP-17 |
| End of level check | no | yes | yes | yes | PLANNED | VP-17 |
| Progress compared every 3 months | no | no | no | yes | PLANNED | VP-17 |
| Thinking map: 6 skills | no | yes | yes | yes | PLANNED | VP-17 |
| Week summary on the parent page | yes | yes | yes | yes | LIVE | done |
| Monthly parent report | no | yes | yes | yes | PARTIAL | VP-17 |
| Weekly message from Azouz | no | no | no | yes | PLANNED | VP-18 |
| 10 minute home activity | no | no | weekly | personal | PLANNED | VP-17 |
| Live Azouz sessions a month | 0 | 0 | 0 | 0 | PLANNED | VP-20 |
| Arabic and English (locked) | yes | yes | yes | yes | LIVE | done |
| Private project record (locked) | yes | yes | yes | yes | LIVE | done |
| Parent space (locked) | yes | yes | yes | yes | LIVE | done |
| Export and delete data (locked) | yes | yes | yes | yes | LIVE | done |
| Safety and time limits, parent alerts (locked) | yes | yes | yes | yes | LIVE | done |

## Rules
1. A child on Plus or Pro picks the worlds with the parent. One change of world a month. Progress in every world is kept.
2. The free level is counted from the start level of the child (step 04). A free child of 8 opens level 1 of every world. A free child of 14 opens level 1 and the level where they start. The server stores the start level. A new age or a new placement moves it at most once in 90 days, so it cannot be used to open everything.
3. A finished mission stays open for ever, also after the plan ends.
4. A child never sees a price, a plan name or a "buy" button. The locked card says "Ask your grown-up to open this world".
5. When the owner raises a limit, every active family gets it at once. When he lowers one, families keep what they paid for until the period ends.
6. An old CHILD or FAMILY period keeps all worlds open until it ends. New orders use the new plans only.
7. Two different plans in one family are allowed.
8. No automatic renewal, no countdown, no invented "before" price, no fake review.

## How it compares, December 2026
See `analysis/COMPETITORS.md`. Pro at $5.99 for one child is inside the market. For families the market is generous: several competitors cover 3 to 10 children with one price. The sibling discount is therefore a selling point and must stay visible on the page. Three children on Pro outside Egypt cost $13.17 with 40% off. If families with three children do not buy, change the percent in Admin first.

## Money check
At 299 EGP and $5.99 the two prices are equal when one dollar is about 50 pounds. When the real rate moves far from that, the owner decides whether to change the Egyptian price. Nothing changes it automatically.
