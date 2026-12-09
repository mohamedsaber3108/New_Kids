---
inclusion: always
---
# USAM Kids: non-negotiable builder rules

Read and obey `M:\Kids _New\USAM_Kids_Production_Kit\10_GUARDRAILS\ai_builder_rules.md`, `do_not_break.md`
and `definition_of_done.md`. The short version:

1. Additive only: never edit existing migrations, ids or `age_band`; new migrations are new numbered files.
2. Scoring and mastery are server-side; the LLM never decides mastery or gives final answers.
3. Child safety: no child-to-child contact, no public ranking, no loot boxes, no notifications to children,
   uploads off by default and fail closed, child audio never stored, no voiceprints.
4. Secrets are write-only; never in code, logs, tests, chat or prompts.
5. Licences: obey `07_OSS_LIBRARIES` decisions (NO and SEP are binding); record installed licences in `docs/THIRD_PARTY.md`.
6. Every route: role + ownership check, origin check on writes, rate limit, error envelope, negative auth tests.
7. Every UI: AR + EN, RTL/LTR, 390px and 1280px, keyboard path, reduced motion.
8. Never fabricate results, counts, screenshots or research numbers. Run tests before claiming they pass.
9. Never push to `main`; never delete anything on servers or GitHub without the owner's explicit approval.
10. The dev PC has 16 GB RAM: run heavy test suites one at a time.
11. Never invent content tasks: every mission/project/situation/simulation comes from a fixed spec in
    `03_CURRICULUM/specs/*.jsonl`; never hard-code a model name.

Judgment zone: you may decide internal structure, algorithms, performance techniques, UI details inside the design
system and extra tests. Anything that changes what a child sees, what is stored, cost or legality is NOT yours:
write it under "Decisions needed" in `docs/execution/PROGRESS.md`.

## v4.0 (overrides anything above)
- Task order and cards: `<kit>/12_EXECUTION/task_index.json` and `12_EXECUTION/tasks/T###.md`. One task per run.
- `<kit>/10_GUARDRAILS/v4_amendments.md` overrides older kit text.
- Before a PR: `node <kit>/10_GUARDRAILS/kiro_checker.mjs --repo . --task T###` must print CHECKER PASS.
- Shapes: `<kit>/04_MISSION_ENGINE/schemas/payload/*`, `schemas/keys/*`, `<kit>/09_DATA/*`, `<kit>/06_ENGINES/engine_registry.json`. UI: tokens + 10 archetypes only.
- Design and architecture are fixed in `<kit>/13_DOCS/` (architecture.md + TDR-001…008). Do not redesign.
- Reviewer personas: `<kit>/12_AGENCY/agents/`.
