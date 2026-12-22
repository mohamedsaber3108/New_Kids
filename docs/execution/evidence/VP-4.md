# VP-4: brand (one logo, fonts, icons, honest copy)

missions playable 336 / 2688 (12.5%). Nothing here changes data or flags.

## What a child or parent sees now
- One logo: a green tile with a "U" that is also a smile and a small spark, with the wordmark "USAM Kids" / "يوسام كيدز" as live text. It is in the header, the footer, the browser tab, the phone home screen and the install icon (`docs/execution/brand/logo.html`). The official USAM PNG is untouched and shows in the footer as the parent brand.
- Headings in a rounded face (Baloo Bhaijaan 2, OFL, self-hosted, Arabic and Latin); body text stays Tajawal.
- Every world has a drawn icon (7 curriculum worlds and the 5 older ones) instead of a text character: header of `/try`, `/curriculum`, `/worlds`, the world pages, progress, library, placement.
- Arabic pages no longer show English-only eyebrows ("WORD HARBOR", "FOR FAMILIES", "USAM KIDS / ..."). Public pages no longer say "operational approval", "rule-based", "this demo", "in this release". The copy now says what is true: a parent confirms their email, then adds a child; progress is kept in the family account; a visitor's trial stays on their own device.
- A copy-lint rule keeps it that way (English-only eyebrow, and a list of internal-note words on every non-staff screen).

## Screenshots (`docs/execution/evidence/VP-4/`)
- `logo-sheet-1100.png`: the logo sheet (light, dark, 16 to 128 px, browser tab, phone home screen)
- `header-en-1280.png`, `header-ar-390.png`: the header
- `worlds-en-1280.png`, `worlds-ar-390.png`: `/worlds` with the drawn world icons
- `try-en-1280.png`, `try-ar-390.png`: `/try` with the seven world icons

## Tests
- `npm test`: 987 tests, 985 pass, 0 fail (new: `tests/copy-lint.test.mjs`; `tests/usam-logo.test.mjs` now follows the owner decision).
- `node tests/brand-browser.e2e.mjs`: BRAND 32 passed, 0 failed (files and manifest served with the right type, header symbol and wordmark in both languages, heading face loaded for Arabic and Latin, 16 public pages without an English-only eyebrow or an internal note, world icons are SVG, white on each world colour is at least 4.5:1, the wordmark is readable on the dark theme).
- `npm run verify:browser`: all green (BROWSER 50, LEVEL PATH 17, MISSION PLAYER 11/15/14, CMS 10, ADMIN CONTROL 54, DISTRESS 30, CATALOG 38, FAMILY DEVICE 23, VP-10 PLAY 86, TRIAL 32, BILLING 25, BRAND 32).
- `npm run ui:gate:ci`: 0 blocking, token lint 0, copy lint 0; all JS 251.8 KB of the 250 KB budget and fonts 604 KB of 120 KB (both are P2 warnings until UI-22; code splitting and font subsetting are in VP-5).
- `npm run verify`: passes. `verify:routes` 344 clean, `verify:forms` 18/0, `verify:navigation` 24/0. `npm run lint`: 0 errors. Token lint 0 violations. Fonts: 24 woff2 files self-hosted, none from a font host.

## Reviewers
One read-only reviewer (brand, copy, accessibility). Round 1 NEEDS WORK, all serious items fixed:
- the wordmark was unreadable on the dark theme (now a light wordmark and a lighter orange, tested at 4.5:1);
- the logo link name did not contain the visible brand name (now "USAM Kids - Home page");
- public copy still held internal notes and contradicted itself ("operational verification", "approved guardian", "owner review", "preview" and "demo" on the cookies page, the "five worlds" count); rewritten for parents, count-free, and the lint list extended with word boundaries;
- the panel on the public info pages said "progress is kept in the family account" in the no-server mode;
- white drawings on the lighter world colours were 2.5 to 4.4:1 (now each world colour is darkened behind the drawing, 4.5:1 and more);
- minor: brand orange darker for 4.5:1, no letter-spacing on Arabic text anywhere, world icons only on `/worlds` cards (not on other feature cards), the logo test now checks the official PNG by hash, the logo sheet notes its font fallback.
Left on purpose (OPEN_GAPS G43): unused font weights audit, the older text marks on other pages, the English world colour differs between the icon and the world page.

## Rollback
Revert the PR. No data.
