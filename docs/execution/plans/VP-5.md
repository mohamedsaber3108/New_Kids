# VP-5 plan: landing and motion

## Goal
The landing page below the hero shows what the platform really is: the seven worlds as drawn cards that each start a free trial of three real missions, the plans, and a gentle one-time reveal while scrolling that is off for reduced motion. The hero keeps its one primary action and its playable question, and leads to the real trial missions.

## Files
`src/landing-sections.jsx` (new), `src/main.jsx` (the landing uses the new sections), `src/landing.css`, `tests/landing-ui01.test.mjs`, `tests/landing-first-screen.test.mjs`, `tests/landing-browser.e2e.mjs` (new), `tests/brand-browser.e2e.mjs`, `package.json`, `.gitignore`, `docs/execution/**`

## Data / Flags
none.

## Decisions taken (and why)
- Motion is CSS transitions on opacity and a short move, done once, with no loop and no `@keyframes`. The plan named the Motion library and Lottie or Rive; they add about 40 KB of script to a bundle that is already at its 250 KB budget, and the landing's own rule (UI-01) is that nothing repeats. Characters get their motion in VP-6 as SVG.
- The hero keeps its calm first screen: one primary action, three facts, the playable question. Its link "Try 3 real missions in every world, no account" (VP-2) is the way to a real mission.
- Plans on the landing come from the plans table; while payments are closed the page says so.

## Tests
`tests/landing-browser.e2e.mjs` (Arabic 390 px and English 1280 px, reduced motion), `tests/landing-first-screen.test.mjs` (reveal is a one-time transition), `tests/landing-ui01.test.mjs` (the sections, token and copy lint).

## Acceptance map
- Worlds as illustrated cards, seven, each a link to its trial: `landing-browser`, `landing-ui01`.
- Plans section from the plans table: `landing-browser`.
- Motion follows the kit tokens and `prefers-reduced-motion`: `landing-first-screen`, `landing-browser`.
- Lighthouse performance 90 or more on mobile: measured (three runs, 89, 93, 93: median 93; LCP 2.5 s, CLS 0.036).

## Rollback
Revert the PR. No data.

## Decisions needed
none
