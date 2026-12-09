---
inclusion: always
---
# USAM Kids: tech stack (existing, keep it)

- Frontend: React 18 + Vite, plain JSX in `src/`. Backend: Node `http` in `server/app.mjs`, `node:sqlite`.
- Migrations: `server/migrate.mjs` (additive only). Engines: pure functions in `server/engines/<name>.mjs`.
- Tests: `node --test`; scripts `verify`, `verify:ui`, `test`, `test:e2e`, `verify:routes`, `verify:forms`,
  `verify:navigation`, `verify:browser`, `smoke`, `verify:docker`. All must stay green.
- Existing flags/controls to respect: `VOICE_PLAYBACK`, `learner_controls.voice_enabled`, `FREE_ACCESS` billing mode.
- Factory worker (P-71) is a separate process ON THE SERVER with a model gateway (OpenAI-compatible, any provider the
  owner adds later). Nothing runs on the owner's PC. Content is produced only by filling the fixed specs in
  `03_CURRICULUM/specs/` using the fixed contracts in `05_CONTENT_FACTORY/10_prompt_contracts.md`.
