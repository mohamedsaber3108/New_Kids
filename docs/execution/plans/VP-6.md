# VP-6 plan: companions you want to look at

## Goal
The companions stop being text faces and become drawn 2D characters (SVG). Each has a small accessory, four moods (idle, happy, thinking, encouraging) and three looks by age (young for bands A and B, mid for C, older for D). A child sees the companion of the mission in the mission player, and it reacts to what the child does.

## Files
`src/ui/Companion.jsx` (new), `src/companions.css` (new), `src/main.jsx`, `src/styles.css`, `src/public-journey.jsx`, `src/mission-player-v2/index.jsx`, `src/mission-player-v2/mission-player-v2.css`, `server/engines/activities/runtime.mjs`, `scripts/brand/make-character-sheet.mjs` (new), `tests/companions.test.mjs` (new), `tests/companions-browser.e2e.mjs` (new), `package.json`, `docs/execution/**`

## Data / Flags
No table, no migration, no flag. The public mission shape gets one optional field, `companion` (a lowercase id such as `codey`, never a key).

## Decisions taken (and why)
- Plain SVG with CSS, no Rive or Lottie: the bundle is at its budget, and a character with no animation file can be shown in the sheet, the tests and the page without a runtime.
- The blink is a timer that shuts the eyes for 140 ms every 3 to 6 seconds, only on figures marked `live`, and never with reduced motion. No CSS loop exists (rule: nothing loops).
- The drawing is decorative (`aria-hidden`). The name and words next to it carry the meaning.
- Look by age comes from the mission band in the player and from the child's age on app pages. Public pages use the mid look.
- The old text face (emoji and eyes as characters) and its style rules are deleted in this PR.

## Tests
`tests/companions.test.mjs` (every companion is a drawing, accessories differ, four moods differ, three looks, no loop, old CSS gone, token lint). `tests/companions-browser.e2e.mjs` (public page, blink and reduced motion, player moods and look).

## Acceptance map
- Characters are drawn, not text: `companions.test`, `companions-browser` (no `.character-face`).
- Idle blink, happy, thinking, encouraging: `companions-browser` (player), `companions.test`.
- Look by age: `companions.test`, `companions-browser` (band A gives young).
- Character sheet for later 3D work: `docs/execution/brand/characters.html`, made by `scripts/brand/make-character-sheet.mjs`.

## Rollback
Revert the PR. No data.

## Decisions needed
none
