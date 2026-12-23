# Flaky browser checks on main: causes and proof

Failed on main: `d8bfa4e` ("[ar 360px] Progress tab shows learning insights"), `21a6ee1` ("Live AI checkbox present, off, and disabled", "Live AI unavailable message shown"), `91c7423` ("the focus is on the page heading after the result"). Not retried: the causes are fixed.

## Causes (three, all real)
1. **The guardian's child page loaded its data twice** (`src/operations.jsx`). The effect depended on the `children` array, so when the list of children arrived after the page had started, the overview, controls, time limits and level positions were fetched again and the panel was emptied and drawn again. A check that ran in between saw a half page: the Live AI checkbox, the Activity weekly block or the Progress block missing. Fix: the page loads once the list is here and again only when a child's own details change. New check: the overview is asked for exactly once on each tab (6 checks); they fail on the old code.
2. **The test set the language from the page it was leaving** (`scripts/verify-browser.mjs`, `open()`). "Complete" is true for the old page, so the test wrote the language into storage while the app on the old (or just loaded) page could still write its own language back; the next page then came up in the wrong language and a text check waited 15 s for text that never came. Captured by a diagnostic: `lang: "en"` while Arabic was asked. Fix: the language is written by a script that runs at the start of the new document, and each navigation waits for the new document (the old one is marked).
3. **The payments page lost the focus when the bank answered before the page data** (`src/guardian-payments.jsx`). The heading is not drawn until the data is there, so `focus()` found nothing and was not tried again. A real accessibility bug. Fix: focus once when both the answer and the data are there. New check holds the page data back for two seconds: it fails on the old code.

## Proof
- Before: 3 of 6 and 4 of 12 runs failed under full CPU load (8 busy processes on 8 cores).
- After: `node scripts/verify-browser.mjs` 24 runs in a row under the same load: 24 passed, 0 failed (BROWSER 56 checks each time). `node tests/billing-browser.e2e.mjs` 20 runs in a row under the same load: 20 passed, 0 failed (BILLING 26 checks).
- The failing checks now print the page path, the language and the first 400 characters of the page when they fail.
