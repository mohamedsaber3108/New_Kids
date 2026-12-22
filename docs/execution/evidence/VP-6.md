# VP-6 evidence: companions you want to look at

## What a child can now do
- See the companion of the mission (for example Codey) in the mission player. It looks young for band A, in between for B and C, and older for D.
- Watch it react: thinking after a hint, encouraging after a wrong answer, happy at the end of a mission and on the sign-up screen.
- Meet the six guides on the public page `/characters`, each drawn with its own accessory.

## Tests
- `npm test` in a clean worktree: 1009 tests, 1007 pass, 0 fail, 2 todo (new: `tests/companions.test.mjs`, 7 tests). One older test (`tests/celebrate.test.mjs`) was updated to the new markup.
- `node tests/companions-browser.e2e.mjs`: COMPANIONS 21 passed, 0 failed (public page in Arabic 390 px and English 1280 px, blink, reduced motion, player moods, look by band).
- `npm run verify:browser`: every line green (BROWSER 50, LEVEL PATH 17, MISSION PLAYER 11 / 15 / 14, CMS 10, ADMIN CONTROL 54, DISTRESS 30, CATALOG 38, FAMILY DEVICE 23, VP-10 PLAY 114, TRIAL 32, BILLING 25, BRAND 32, LANDING 27, COMPANIONS 21).
- `npm run lint`: 0 errors. `npm run ui:gate:ci`: 0 blocking failures.

## Acceptance
| Line | Proof |
|---|---|
| Text faces replaced by drawn characters | `companions.test` (no emoji, no span), `companions-browser` (no `.character-face`), old rules deleted from `src/styles.css` |
| Idle blink | `companions-browser` (the mascot blinks, eyes open again, never with reduced motion); the blink is a timer, no CSS loop |
| Happy, thinking, encouraging | `companions.test` (four different faces), `companions-browser` (player moods) |
| Look by age | `companions.test` (eye size young > mid > older), `companions-browser` (band A gives young) |
| Character sheet for the 3D work | `docs/execution/brand/characters.html`, `scripts/brand/make-character-sheet.mjs` |

Screenshots in `docs/execution/evidence/VP-6/`: `character-sheet.png`, `moods-and-looks.png`, `characters-en-1280.png`, `characters-ar-390.png`, `player-thinking-390.png`, `player-encouraging-390.png`, `player-happy-390.png`.

## Reviewers
One read-only reviewer (`docs/execution/evidence/VP-6.review1.txt`): 0 serious, 5 minor. Fixed: the blink resets when the figure stops being live; band B now gives the mid look in both the band and the age form; the three companions without an accessory (Rex, Zara, Atlas) got one, and Faris and Tala no longer share one. Not changed: a correct answer moves straight to the next step, so the happy mood shows at the end of the mission only. Not added: an unmount timer test and a measured contrast check (read-only review could not run them); the strokes are dark ink on light companion colours.

## Rollback
Revert the PR. No data, no migration, no flag.

## Checker
Not a kit task (visible-product step). Gates above.
