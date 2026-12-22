# VP-5: landing and motion

missions playable 336 / 2688 (12.5%). No data, no flag, no migration.

## What a visitor sees now
- The seven worlds as drawn cards (AI, Coding, English, Entrepreneurship, Thinking, Math, Life), each a link that starts the free trial of three real missions, no account.
- A Plans section with Free, Child (199 EGP a month) and Family (299 EGP a month), from the plans table; while payments are closed it says "Payments are not open yet. Everything is open for families for now."
- Blocks below the first screen fade in once while scrolling. People who asked for reduced motion see everything at once.
- The hero keeps one primary action ("Start as a parent"), its playable question, and the link to the real trial missions.

## Screenshots (`docs/execution/evidence/VP-5/`)
- `landing-en-1280.png`, `landing-ar-390.png`: the whole landing page.

## Tests
- `npm test`: see the PR description for the numbers of this run.
- `node tests/landing-browser.e2e.mjs`: LANDING 27 passed, 0 failed (one primary action, blocks wait and appear, seven world cards with drawn icons and links, plans with Western digits, no overflow, nothing loops, a card opens its trial, reduced motion shows everything).
- Lighthouse (mobile, simulated throttling, 3 runs): performance 89, 93, 93 (median 93); LCP 2.5 s; CLS 0.036; TBT 0 to 11 ms.

## Reviewers
See the PR conversation.

## Rollback
Revert the PR. No data.
