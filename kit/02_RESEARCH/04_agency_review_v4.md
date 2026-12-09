# v4.0 critical review with agency-agents (2026-12-09)

Four reviews ran in parallel on the v3.2 kit, each adopting agency-agents personas: (1) Reality Checker + Software Architect, (2) Game Designer + UX Architect + Narrative Designer + Behavioral Nudge Engine, (3) AI Engineer + Model QA + Multi-Agent Systems Architect, (4) market research. Verdict on v3.2: **NEEDS WORK (C+)** — well guarded, not executable without guessing. Every finding below was either fixed in v4.0 or recorded as an amendment (`10_GUARDRAILS/v4_amendments.md`).

## Real defects found and fixed
| # | Defect (v3.2) | Fix in v4.0 |
|---|---|---|
| 1 | Build order inverted: P-71 needed the vault (P-63) and admin (P-66) from a later phase; P-40 extended P-22 from a later phase | New order T001–T071; generator fails on any order violation (A1–A2) |
| 2 | Real children could see generated content (canary P-49) before safety (P-30/P-45) | P-49 moved after safety (A3) |
| 3 | 1,200+ specs referenced 65 template families that did not exist | `05_CONTENT_FACTORY/templates/*.json` generated; selfcheck verifies every reference |
| 4 | `activity.payload` was `{type:object}` → each model invents a shape | 66 strict payload schemas + 10 server-only key schemas (B4) |
| 5 | Specs put Byte/Atlas/Rex/Zein/Rami in band A, against the crew table | band-aware companion picker + band matrix + selfcheck (C2) |
| 6 | Max choices contradicted (2/3/5/7 vs 3/4/5/6) | unified to 3/4/5/6 (C1) |
| 7 | 9 of 66 activity types were never used by any spec | spec generator now fails unless all 66 are used |
| 8 | No API-key slot per engine | `engine_bindings` + `06_ENGINES/engine_registry.json` (D1) |
| 9 | Two competing factory pipelines (P-40 vs P-51/P-71) and two factory locations | one factory, root `factory/`, separate DB (A4, B1, B2) |
| 10 | Reviewer scoring contradicted itself (0–2/24 vs yes/no) | yes/no/NA with verified quotes (B9) |
| 11 | Gold set circular (needs a council to make, council needs gold) | bootstrap procedure + n ≥ 200, Wilson bound (B11) |
| 12 | No temperature/seed/provider-drift policy | B6–B8 |
| 13 | No layouts, no tokens, no feedback states, characters = one-line personas | 10 archetypes, tokens, feedback states, 15 locked sheets (C3–C6) |
| 14 | Arabic readability depended on an unshipped model | deterministic proxy + style guide (B12–B13) |
| 15 | No deploy/rollback, no resource limits, SQLite contention | TDR-001/006 + deploy runbook (D4) |
| 16 | P-70 launch gate had no numbers | quantified (D7) |
| 17 | Migration numbers would collide | ledger + checker (D5) |

## Cost cuts accepted (B10)
Simulated learners 12 → 3; model families 4 → 2; 3 reviewers only on escalation; no debate round; critic skipped on constructive items; meta-audit per batch. Estimated model calls per published item fall by roughly 60–70% with the same gates.

## Self-critique: what v4.0 still cannot guarantee
- **Egyptian voice quality is unproven** until the server bake-off runs (habibi-egy / lahgtna / NAMAA). tiny-voca, tested here, is MSA-only.
- **"Identical quality with any model"** means identical gates and frozen output. A weak model will simply fail more items and cost more retries; if it cannot pass the qualification exam it cannot be bound.
- Child Arabic speech recognition stays weak → voice input is optional, always with a tap alternative.
- Market numbers marked [UNVERIFIED] in `03_market_and_competition.md` need checking before investor use.
- Legal (PDPL 151/2020, Decree 816/2025 consent) needs a lawyer before paid launch.

## v4.1 review (Reality Checker on step packs, contracts, flows, checker) — all fixed
| Defect | Fix |
|---|---|
| Contracts/flows not binding, no precedence | Amendment E1: amendments > contracts > flows > step pack > task card > prompt |
| Arbiter type wrong; no quote/attempt inputs; no pending/reask | New `GateResult`, `Arbiter.decide({item, schema_ok, results, attempts}) -> {action, failed_ids}` |
| Flows called functions without contracts | Added MissionPublic, AttemptResult, HintLadder, Enhancer, JobQueue, Freezer, Promoter, CostLedger, Diacritizer, Qualifier, VoicePlayer |
| Binding had no enabled/qualified state | `enabled`, `qualified_tuple`; getBinding null rules documented |
| F1 used the factory voice client for children | `VoicePlayer.play(voice_line_id)` in F1 |
| Generator output ≠ generated_item schema | aligned; checker validates `public` + `key` of generated items |
| mission.schema kept rubric_score + untyped payload | removed rubric_score, statuses per B9, payload/keys bound to strict schemas |
| P-52 before the gateway it needs; daily calibration; fallback model | P-52 moved after P-71; amendment B14 |
| Step packs filled only by phase | per-prompt contracts, data, flows, pitfalls, tests |
| Checker false FAILs on synced data/.kiro | synced paths and `.kiro/` excluded (hash-checked instead) |
| Checker false PASSes (missing base, untracked files, missing synced copy, weak reviewer/test regex, any branch, unused regex list) | all fixed; `10_GUARDRAILS/checker_selftest.sh` proves a clean task PASSES and a dirty one FAILS with 6 reasons |
