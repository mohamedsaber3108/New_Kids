# Third-party licences

## Runtime (API image)

| package | version | licence | use |
|---|---|---|---|
| ts-fsrs | 5.4.2 | MIT (LICENSE checked in `node_modules/ts-fsrs/LICENSE`) | FSRS-6 review scheduling (T008, `server/engines/review.mjs`); no dependencies |

## Development tools

Dev-only. None of this ships in the browser bundle or the API image.

| package | version | licence | use |
|---|---|---|---|
| impeccable | 4.13.2 | Apache-2.0 | design detector in the UI gate, telemetry off (`.impeccable/config.json`) |
| playwright | 1.56.1 | Apache-2.0 | browser runs in `scripts/ui-gate/run.mjs` |
| @axe-core/playwright | 4.14.1 | MPL-2.0 | accessibility checks (dev tool, not shipped; MPL file-level terms are met because it is unmodified) |
| pixelmatch | 8.0.0 | ISC | screenshot compare |
| pngjs | 7.0.0 | MIT | PNG read and write for the compare |
| @lhci/cli | 0.17.0 | Apache-2.0 | Lighthouse in `npm run ui:gate:full` |
| otplib | 13.6.0 | MIT | Staff two-factor codes (T016, runs in the API) |
| cmdk | 1.1.1 | MIT | The Ctrl+K command palette of the control center (T016) |

Agent skills copied into `.kiro/skills/` are listed with their commit and licence in `.kiro/skills/THIRD_PARTY.md`.
