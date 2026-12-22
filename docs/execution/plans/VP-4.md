# VP-4 plan: brand (one logo, fonts, icons, no English eyebrows, no internal notes)

## Goal
One final USAM Kids logo (symbol plus live-text wordmark), a rounded heading face for Arabic and Latin, illustrated world icons instead of text characters, and public pages that never show an English-only eyebrow or a note meant for the team. A copy-lint rule keeps it that way.

## Files
`public/favicon.svg`, `public/apple-touch-icon.png`, `public/site.webmanifest`, `public/brand/usam-kids-symbol.svg`, `public/brand/icon-*.png`, `scripts/brand/make-icons.mjs`, `src/ui/KidsSymbol.jsx`, `src/ui/WorldIcon.jsx`, `src/brand.css`, `src/main.jsx`, `src/public-journey.jsx`, `src/public-info.jsx`, `src/world-hubs.jsx`, `src/trial.jsx`, `src/catalog.jsx`, `src/library.jsx`, `src/placement.jsx`, `src/guardian-details.jsx`, `src/admin-studio.jsx`, and the other files that had an English eyebrow, `index.html`, `server/app.mjs` (manifest type), `scripts/ui-gate/copy-lint.mjs`, `tests/copy-lint.test.mjs`, `tests/brand-browser.e2e.mjs`, `package.json`, `docs/THIRD_PARTY.md`, `docs/execution/brand/logo.html`, `docs/execution/**`

## Data
none. No migration, no flag.

## Tests
- `tests/copy-lint.test.mjs`: an English-only eyebrow and an internal note are hits on public screens; staff screens may talk about the release; no public source file has either.
- `tests/brand-browser.e2e.mjs`: icon files and manifest are served with the right type, the page links them, the header shows the new symbol and the wordmark in both languages, headings use the new face (loaded for Arabic and Latin), 16 public pages have no English-only eyebrow on Arabic pages and no internal note, world icons are SVG.

## Acceptance map
- One logo as SVG, favicon, app icons, phone home screen, light and dark: `docs/execution/brand/logo.html` and its screenshot, `brand-browser` (files and links).
- Fonts self-hosted, `font-display: swap`: `@fontsource` files in `dist/assets`, `verify:fonts`.
- World icons are illustrated SVG: `brand-browser`.
- No English eyebrow on Arabic pages, no internal note on public pages, copy-lint rule: `copy-lint.test`, `brand-browser`.

## Rollback
Revert the PR. No data.

## Decisions needed
The owner may ask for changes to the logo (O20); nothing blocks.
