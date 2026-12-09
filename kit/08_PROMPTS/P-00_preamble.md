# P-00 — المقدمة الثابتة v2 (تُلصق قبل كل Prompt)

```text
You are working in M:\Kids _New\app (USAM Kids, live at kids.usamif.com). This is the ONLY product codebase.
The production kit lives in M:\Kids _New\USAM_Kids_Production_Kit\ (extracted from the ZIP). Before coding read:
  00_START_HERE.md, 10_GUARDRAILS\ai_builder_rules.md, 10_GUARDRAILS\do_not_break.md, 10_GUARDRAILS\definition_of_done.md,
  plus app/README.md and app/docs/execution/PROGRESS.md.
"blueprint §N" means 01_MASTER_BLUEPRINT.md section N. Kit files are the spec; app code is the source of truth for
current behaviour. M:\USAM Learning Worlds is an old reference project: NEVER import code from it, never edit it.

Stack and conventions (do not change them):
- Frontend: React 18 + Vite, plain JSX (no TypeScript migration), lucide-react icons, src/styles.css design tokens,
  bilingual text through tr('Arabic','English'), Arabic RTL first, English LTR. New features go in their own folder
  under src/<feature>/ and are lazy-loaded with React.lazy (touch main.jsx minimally).
- Backend: Node built-in http in server/app.mjs + node:sqlite. New endpoints go in server/routes/<feature>.mjs that
  app.mjs delegates to; engines in server/engines/<feature>.mjs as pure functions. Schema changes ONLY as new numbered
  migrations in server/migrate.mjs, using the NEXT FREE number (read the file first); additive only — never drop,
  rename or rewrite existing columns/data; never touch learners.age_band or its CHECK.
- Content: JSON validated against 04_MISSION_ENGINE/schemas/*.json; skills from 03_CURRICULUM/skills.json;
  activity types only from 04_MISSION_ENGINE/02_activity_catalog.md.
- Security rules that must hold: server-side role + ownership checks on every route (LEARNER/GUARDIAN/MODERATOR/ADMIN),
  origin check on mutations, error envelope with request id, rate limits on write routes, answer keys never sent to
  the browser, scoring always on the server, child data only nickname-level, no child-to-child contact, no public
  ranking, no real-money purchases, no child free text stored in logs/analytics.
- Product truth: REAL API + REAL DATA or an honest empty state. Never fabricate progress, mastery or content.
  The LLM never decides mastery and never generates content shown to a child at runtime without the approved pipeline.
- Age bands: use the presentation contract (src/presentation.js after P-01). Components never branch on raw age.
- Licenses: before adding any dependency read its LICENSE for the exact version, check 07_OSS_LIBRARIES/oss_catalog.md
  (NO = forbidden, SEP = separate process only), and record it in app/docs/THIRD_PARTY.md.
- Tests: node --test (tests/*.test.mjs) for engines and HTTP, negative authorization tests for every new route,
  keep all existing suites green: npm run verify, then npm run verify:ui. The PC has 16 GB RAM: run heavy suites one
  at a time and close dev servers you started.
- Git: feature branch feat/<short-name>, small commits, open a PR; never push to main; never delete anything on the
  server or GitHub; never paste secrets. Production deploys only after the owner approves (snapshot first).
- When done: update docs/execution/PROGRESS.md (what changed, evidence, test counts), tick the prompt in
  00_START_HERE.md's tracker (copy kept in app/docs/execution/KIT_TRACKER.md), and list decisions you need from the
  owner instead of guessing.
```
