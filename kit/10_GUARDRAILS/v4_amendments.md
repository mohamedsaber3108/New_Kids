# v4.0 Amendments Register (overrides older text)

> If any file in this kit disagrees with a line below, **this file wins**. Kiro reads it in every task's Plan step.
> Every amendment comes from the v4 critical review (4 reviewer agents from agency-agents + owner instructions of 2026-12-09). Source of each: `02_RESEARCH/04_agency_review_v4.md`.

## A. Build order (fixes a blocking dependency inversion)
| # | Amendment | Supersedes |
|---|---|---|
| A1 | Execute tasks **only** in `12_EXECUTION/task_index.json` order (T001–T071, 10 phases). | `00_START_HERE.md` §5 table and §6 tracker (kept for history) |
| A2 | P-22 (CMS), P-63 (roles, 2FA, vault) and P-67 (engine room + bindings) move **before** the factory. | old phase 3/4 order |
| A3 | P-49 (canary to real children) moves **after** P-30 and P-45 (safety). No child sees generated content before safety is merged. | old phase 3 |
| A4 | P-40 implements **only**: the validator CLI + CMS draft states. Its own prompt file, human review states and 0–24 rubric are **superseded** by P-50/P-51/P-71 and `05_CONTENT_FACTORY/10_prompt_contracts.md`. | P-40 §2–3 |

## B. Factory, determinism and cost
| # | Amendment | Supersedes |
|---|---|---|
| B1 | The factory lives at repo root `factory/` with its own entrypoint and process. `server/app.mjs` only enqueues jobs (`factory_jobs` table). Checker fails if `server/app.mjs` imports `factory/`. | P-51 "server/factory/council" |
| B2 | Factory data lives in a **separate SQLite file** `data/factory.db` (WAL, `busy_timeout=5000`). Only published items are promoted into the main DB by one short transaction. | implicit shared DB |
| B3 | **The model fills text leaves only.** Code builds a skeleton from the spec + `05_CONTENT_FACTORY/templates/<template_id>.json`; the model never adds/removes steps, options, ids or fields. | C1 free authoring |
| B4 | Every payload validates against `04_MISSION_ENGINE/schemas/payload/<type>.schema.json` (strict, `additionalProperties:false`). Keys live in a server-only `keys` block validated by `schemas/keys/<archetype>.keys.schema.json`. `activity.payload: {type:object}` is superseded. | mission.schema.json payload |
| B5 | Gateway requests use strict structured output (`response_format: json_schema`, or `guided_json`/GBNF for vLLM). A model that cannot do constrained decoding cannot qualify as Writer. | — |
| B6 | Sampling policy: Writer temp 0.3, top_p 0.9, `seed = hash(spec_id, attempt)`; every judge role temp 0 with fixed seed. Store `{provider, model, quantization, params, prompt_hash}` on every call. Accepted items are frozen and content-addressed; never regenerated. "Identical quality" = identical gates + identical frozen artifact. | only L2 temp 0 |
| B7 | Qualify the tuple **(provider, model, quantization)**, not the model name. Router fallbacks off (`allow_fallbacks:false`). Re-qualify automatically when the tuple changes or 2 critical canaries fail in a row. | D11 qualification per model |
| B8 | Retry policy (code): schema failure → 1 repair call with validator errors, then 1 fresh call new seed; gate failure → Enhancer gets only failed check ids, max 2 repairs + 3 regenerations, then spec = `pending`; 429/5xx → backoff, not counted. First-pass acceptance < 40% sustained → model de-qualified for cost. | unspecified |
| B9 | Reviewer scoring = **yes / no / not_applicable** only; every "no" must quote a verbatim substring of the item; arbiter verifies the substring exists, else counts it "unsure" → re-ask once → reject. The 0–24 rubric and `review.rubric_score` are removed. | 04 §L2, mission.schema review.rubric_score |
| B10 | Cost cuts: simulated learners **3** (low/mid/high, temp 0) not 12; keep only U29 (strong learners agree with key) + U31 (guessing fails) as gates; difficulty comes from real data (Elo, L7). Minimum qualified families **2** (writer family ≠ judge family), not 4. One cheap reviewer per check; escalate to 3 only on "no"/unverifiable quote. No debate round. Critic C4 skipped on constructive items (solver guarantees key). Meta-auditor runs per batch + on tuple change, not daily. | D11, C5, 06 §debate |
| B11 | Gold set bootstrap (breaks the circularity): owner-approved seed = `09_DATA/sample_missions.json` + P-46 writes 2 gold fills per (type, band pair) with the strongest available model, an automated + owner spot review of 10%, then frozen by hash. Qualification thresholds need n ≥ 200 labelled defects per role and a Wilson lower bound ≥ 0.90. | P-46/P-52 thresholds without n |
| B12 | Arabic readability gate = deterministic proxy first (words per sentence + off-list word share per band, `09_DATA/style_guide.json`); BAREC-style classifier advisory only. | U08 BAREC dependency |
| B13 | Register, numerals, diacritics, names, glossary and parity rules are fixed in `09_DATA/style_guide.json`, `09_DATA/glossary/*.json`, `09_DATA/names.json`, `09_DATA/copy_lexicon.json`. Code checks them; the model is only told the subset it needs. | P14 "simple MSA" |

## C. Product, UX and characters
| # | Amendment | Supersedes |
|---|---|---|
| C1 | Max choices per band = **A 3, B 4, C 5, D 6** (blueprint §4.3 corrected to match the grammar). | blueprint 2/3/5/7 |
| C2 | Characters only appear in bands where `09_DATA/characters/_band_matrix.json` gives them a role. Spec generator and runtime reject violations (v3.2 put Byte/Atlas/Rex/Zein/Rami in band A; fixed). | v3.2 specs |
| C3 | Every activity renders inside the shared frame + one of 10 archetypes (`09_DATA/layout_archetypes.json`). No custom layouts. UI uses `09_DATA/design_tokens.json` only (checker: no raw colours, no px font sizes). | P-00 "design tokens" sentence |
| C4 | Feedback states fixed by `09_DATA/feedback_states.json`. Never autostart the next mission; "stop here" is shown first. | — |
| C5 | Ethical nudge rules: `13_DOCS/PRD.md` §7. No daily-streak loss copy, no countdowns in core learning, no random rewards, no leaderboards, no push to children, no guilt characters. | P-20 gamification details where they conflict |
| C6 | Character sheets `09_DATA/characters/<id>.json` are locked; change needs owner approval + persona evals (`10_GUARDRAILS/persona_evals.md`). | voice_bible one-line personas |

| B14 | P-52 (calibration): runs **per batch and on tuple change** (not daily); **no fallback model** (a failing role binding is disabled, its jobs wait); disable rule = 2 critical canary misses in a row; thresholds = Wilson lower bound ≥ 0.90 with n ≥ 200 (B11). P-52 runs **after P-71** because it needs the ModelGateway. | P-52 §daily, fallback, 1-in-20 rule, raw recall |

## E. Precedence and binding documents
| # | Amendment |
|---|---|
| E1 | `14_CONTRACTS/contracts.d.ts`, `13_DOCS/flows.md` and `14_CONTRACTS/sync_manifest.json` are **binding**. Precedence when two texts disagree: **v4_amendments > contracts.d.ts > flows.md > step pack > task card > prompt > older docs**. A disagreement the order does not settle → "Decisions needed". |
| E2 | Synced kit data is never edited in the repo; it is excluded from forbidden-pattern scans (it is hash-checked instead). |

## D. Platform, security, voice, deploy
| # | Amendment | Supersedes |
|---|---|---|
| D1 | Every engine that calls an external service resolves provider/model/secret through `engine_bindings` (`06_ENGINES/engine_registry.json`). Admin shows one binding slot per engine role. Unbound → documented safe fallback. | P-67 config schema only |
| D2 | Master key in AWS Secrets Manager **before** any key is added to the vault (no env-var "temporary" key in production). KEK rotation runbook in TDR-003. | D19 "temporarily" |
| D3 | Voice service = **RAWI** (Apache-2.0, OpenAI-compatible `/v1/audio/speech` + `/v1/audio/transcriptions`) as a sidecar container, models pinned by revision SHA, commercial-licence models only (allowlist in TDR-004). | E34 model list |
| D4 | Deploy: Docker Compose services `web`, `factory`, `voice` with `cpus`/`mem_limit`, health checks, restart policies; blue/green-lite via two web containers + nginx switch; runbook `10_GUARDRAILS/deploy_runbook.md`. | blueprint "Compose + Nginx" sentence |
| D5 | Migrations: reserve number in `docs/execution/MIGRATION_LEDGER.md` before coding; checker enforces unique + reserved. Rollback = flag off + snapshot restore (no down migrations). | "next free number" |
| D6 | P-01 pre-check: grep the schema for a birth-year/age column. If only an age band exists, record under "Decisions needed" and stop. | P-01 assumption |
| D7 | P-70 numbers: LCP ≤ 2.5 s (Moto G Power profile, 4G), p95 API ≤ 300 ms at 200 virtual users for 10 min, error rate < 0.5%, k6 script `tests/load/launch.k6.js`, output `docs/execution/evidence/T071-load.json`. | P-70 unquantified |
| D8 | The kit is read-only. Progress is tracked only in the app repo (`docs/execution/KIT_TRACKER.md`). | P-00 "tick the tracker in the kit" |
| D9 | Engine ids are E01–E35 (not E36). Situational learner ability levels = 3. | 02_admin §3 row 10; C5 "4 levels" |

## F. Baseline = GitHub `main` at `bdfe4c0` (v4.2, checked 2026-12-09)
The kit was first written against local commit `b22dad4`. GitHub `main` is **141 commits ahead** (PRs #32–#45: staff roles, audit of staff reads, admin overview, resume world, CI gates, closeout docs). These amendments align the kit with that real baseline.
| # | Amendment | Supersedes |
|---|---|---|
| F1 | Every task branches from the latest `origin/main`. Before T001: `git fetch origin && git checkout main && git pull --ff-only`. | "latest main" (ambiguous) |
| F2 | **Migrations are objects in `server/migrate.mjs`** (`{version, name, up, down}`), versions 1–7 exist; **the next free version is 8**. Never edit an existing version block; append only. Reserve the version in `docs/execution/MIGRATION_LEDGER.md` (`| 8 | T### | table | rollback |`). There is no `server/migrations/` folder. | TDR-001 / D5 wording about migration files |
| F3 | **Staff roles already exist** (migration 7 `staff_roles`): `SUPER_ADMIN, ADMIN, CONTENT_EDITOR, SAFETY_MODERATOR, SUPPORT`, deny-by-default for narrow roles, SUPER_ADMIN bootstrap. P-63 **extends** this, never replaces it. Mapping: OWNER = `SUPER_ADMIN`, CONTENT_LEAD = `CONTENT_EDITOR`, MODERATOR = `SAFETY_MODERATOR`, SUPPORT = `SUPPORT`, ADMIN = `ADMIN`. **FINANCE is not a new role at launch** (the CHECK constraint would need a table rebuild): billing screens are allowed to `SUPER_ADMIN` and `ADMIN` only. | P-63 role list |
| F4 | `docs/execution/` already holds PROGRESS.md, BASELINE.md, DEPLOYMENT_RUNBOOK.md and others. Keep them; kit files (KIT_TRACKER.md, MIGRATION_LEDGER.md, ENGINE_BINDINGS.md, plans/, evidence/) are added next to them. `docs/execution/DEPLOYMENT_RUNBOOK.md` stays the deploy source; `10_GUARDRAILS/deploy_runbook.md` adds the blue/green steps to it in the deploy task. | — |
| F5 | **The kit lives in the repo at `kit/`** (read-only, imported by one PR), so Kiro on EC2 reads it from the clone. Commands become `node kit/10_GUARDRAILS/kiro_checker.mjs --repo . --task T###`. Any change under `kit/` outside a dedicated `kit/update-*` PR fails the checker. | `<KIT_PATH>` outside the repo |
| F6 | CI (`.github/workflows/ci.yml`) gets one job in T001: on branches `kit/t*`, run `kit_selfcheck` and `kiro_checker --task <from branch name>`. | — |
| F7 | `tools/site-reconstruction/` (vendored scanner toolkit) is **not** part of kit execution. No task copies pages, assets, names or layouts from any third-party product; designs come only from `09_DATA/design_tokens.json` + `layout_archetypes.json`. | — |

## G. v5.0 — knowledge, briefs, voices, UI gate, living avatars (2026-12-09)
| # | Amendment | Supersedes |
|---|---|---|
| G1 | **Knowledge cards are the locked teaching truth** (`03_CURRICULUM/knowledge/<domain>.json`, 504 cards). No mission may state a fact, misconception, worked example or context that contradicts its skill's card. Precedence for content: amendments > knowledge card > brief > spec > prompt. | free generation from skill name |
| G2 | **Every one of the 2,688 specs has a full brief** (`03_CURRICULUM/briefs/briefs.jsonl` + `briefs/<domain>/L<NN>.md`, generated by `build_briefs.mjs`; never edited by hand). A generated item without a valid `spec_id`, or whose distractors do not map to the brief's misconception ids, fails the checker. | specs only |
| G3 | **Evidence rules** (`03_CURRICULUM/evidence/mission_design_rules.json`, MDR-xx) are binding parameters for engines E04–E10, E30; numbers marked `design_default` are tuned only through E23/E24 experiments, never by hand. | blueprint numbers that conflict (e.g. band D working-memory 5–7 → 4) |
| G4 | Content sources: only `07_OSS_LIBRARIES/content_sources.csv` rows with `commercial_ok=yes`; rejected list is binding (Khan Academy, Code.org, CK-12, OpenStax current, etc.). | — |
| G5 | **Voices:** `04_MISSION_ENGINE/08_character_voices.md` + `09_DATA/voice_casting.json` replace the voice choices of `07_voice_service_rawi.md` (RAWI stays the service). habibi-egy = test-only (amber); lahgtna-omnivoice = rejected; only commercially licensed code AND weights reach production. | 07 licence table |
| G6 | One voice identity per character across ar-EG / MSA / en; no real child's voice; consent file required before an identity is enabled. | "adult-warm" timbres |
| G7 | **UI gate:** every task touching UI runs `npm run ui:gate` and records "## UI gate" in its evidence (checker-enforced). New pages only from `13_DOCS/ui/page_patterns.md`. | — |
| G8 | Adopted design tools only (Vercel guidelines, Impeccable, Emil Kowalski's 4 skills, Make Interfaces Feel Better), pinned, telemetry off, no MCP design servers. | — |
| G9 | **Living avatars:** `09_DATA/avatars/*` + `14_CONTRACTS/avatar.d.ts` amend blueprint §8.3 and P-16: 3D stylized-realistic primary, Rive optional, sprite fallback; locked identity fields per character; customization and nickname within the catalogue. | P-16 2D-only plan |
| G10 | New prompts P-72 (knowledge + briefs in factory), P-73 (character voices), P-74 (UI gate + landing), P-75 (all pages), P-76 (avatars) are in the task list; task numbers follow phase order (see `12_EXECUTION/task_index.json`, now 76 tasks). Generated items carry `spec_id` and `misconception_map` {option_id: mc id}. | — |
| G11 | **Character age and voice consistency:** `09_DATA/voice_casting.json` `age_impression` is authoritative. Avatar files (`09_DATA/avatars/characters/*.avatar.json`, `voice_timbre`) and `voice_bible.json` timbres are regenerated from it in a `kit/update-*` PR **after D37 is decided**. T065 (P-76) and T034 (P-73 identity enabling) are blocked until D37 is answered; record "blocked: D37" and continue other tasks. The owner asked for companions that feel like real young children: the default proposal under D37 is peers that look about 9–12 with child-like (actor-performed) voices; mentors older. | avatar_design_system.md §3 "no companion under 12" until D37 |
| G12 | **Order:** no generated content is saved to the content tables or published before T028 (P-72) is done. Generator tasks before T028 test with fixtures only. | — |
| G13 | **Activity fit:** briefs may replace a spec's activity when the skill is not about it (`activity_overrides` in each brief, e.g. a fractions skill never gets `geometry_construct`). The brief wins over the spec (G1 precedence). | spec activity rotation |
| G14 | **Text register:** stories and reading texts follow MDR-24: bands A/B dialogue in Egyptian colloquial, narration and reading passages in simplified MSA with full tashkeel for band A and key words for B; C/D simplified MSA. | style_guide.json gaps |
| G15 | **UI gate in CI:** the CI job of UI-00 runs `npm run ui:gate` on every `kit/*` PR touching `src/`, `public/` or `index.html`; the evidence text alone is not enough. | — |

### Owner decisions applied (2026-12-09, final)
| # | Amendment | Supersedes |
|---|---|---|
| G16 | **D37 answered:** every human companion looks like a child aged **6–15**; the child picks the age look with the `age_look` slider (default by band: A 8, B 10, C 12, D 14). Byte stays a robot. Bright, attractive colours; animated reactions (wink, wave, hop, thinking pose) are mandatory. G11's block on T034/T065 is lifted; avatar files are already aligned. | G11 block; `avatar_design_system.md` §3 age floor 12 |
| G17 | **D34 answered:** voices come only from **existing open-source pretrained models running on the EC2 server** (`voice_casting.json` → `strategy`). No voice actors, no training from scratch, no cloning of any real person. Each character's voice is designed once with an open voice-design model (or a built-in preset speaker), saved as a synthetic reference, and rendered with the primary engines so the voice is identical in ar-EG, MSA and en. Pitch follows `age_look`. | actor recording spec and consent paperwork in `08_character_voices.md` §5 (kept only as reference if a human recording is ever used) |
| G18 | P-73 step 3 (consent gate) applies only if a human recording is ever added; with G17 it is replaced by a licence gate: every reference voice must be synthetic from a commercially licensed model, recorded in `docs/voice/identities/<character>.md` (model, licence, prompt used, date). | P-73 step 3 |
