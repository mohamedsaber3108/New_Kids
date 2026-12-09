# Contracts and sync (v4.1)

- `contracts.d.ts` — the exact module signatures (types only). The app implements them in JS with JSDoc `@type` / `@implements` comments pointing back to this file. A signature change is a "Decisions needed" item.
- `sync_manifest.json` — kit files copied byte-for-byte into the repo by `scripts/sync-kit-data.mjs` (written in T001, ~40 lines: read manifest, copy, print sha256 per file). Never edit the synced copies; change the kit and re-sync. `kiro_checker` compares hashes and fails on drift.
- Diagrams of how the contracts connect: `13_DOCS/flows.md` (F1–F8).
