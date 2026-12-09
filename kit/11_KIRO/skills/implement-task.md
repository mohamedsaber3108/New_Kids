# Skill 02 — implement-task
1. Create branch `kit/t###-p-xx` from the latest `main`.
2. For each acceptance line: write the failing test, run it (red), implement the minimum, run it (green).
3. Only the files in the plan. If a new file is truly needed, add it to the plan first with a one-line reason.
4. Shapes from kit files: payload/keys schemas, `09_DATA/*.json`, `engine_registry.json`. Copy them into the repo by a script (`scripts/sync-kit-data.mjs`), never by hand.
5. UI: shared frame + archetype from `layout_archetypes.json`, tokens from `design_tokens.json`, copy from i18n files in ar + en, checked against `copy_lexicon.json`.
6. External services only through the engine binding resolver (`getBinding(engineId, role)`); handle the unbound fallback.
7. Run the full test suite. Fix everything you broke. Never delete or weaken an existing test.
