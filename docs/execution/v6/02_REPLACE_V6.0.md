# If kit v6.0 is already in the repository

v6.1 keeps every decision of v6.0 and every tag from VP-11 to VP-21. Nothing that was merged is undone.

1. Finish the pull request that is open now. Do not start another one from v6.0.
2. In one docs pull request: delete `docs/execution/v6/` and unzip v6.1 in the same place.
3. Run `node docs/execution/v6/tools/apply-checklist.mjs`. It keeps your rows H1 to H14 with their state and proof, and adds H15 to H21. It may run twice.
4. For work already merged from v6.0, find its step in this table. Check only the "Done when" lines. Write in the pull request which lines are met, and do the missing ones as the step.

| Prompt of v6.0 | Steps of v6.1 |
|---|---|
| VP-11 | 02, 05, 06, 12, 13 |
| VP-12 | 18, 19, 20 |
| VP-13 | 21 |
| VP-14 | 22 |
| VP-15 | 23 to 30 |
| VP-16 | 16, 17 |
| VP-17 | 31, 32 |
| VP-18 | 33, 34, 35 |
| VP-19 | 36 |
| VP-20 | 37 |
| VP-21 | 38 |
| new | 03, 04, 07 to 11, 14, 15 |

Two things changed on purpose. The hint ladder is shorter (step 16). The free level is counted from the start level of the child (step 19).

If v6.0 was never unzipped, skip this file.
