# Open-source decisions

The list with versions, licences and reasons is `data/oss_decisions.csv`. Versions and licences of the npm and PyPI packages were read from the registries on 2026-12-24.

**Add now:** `blockly` (coding maker), `inkjs` (stories), `katex` (band D math), `mjml` (emails, build time), `promptfoo` (safety tests, development only), Uptime Kuma (on another machine).

**Test before a decision:** NeMo Guardrails and Presidio in VP-20, CAMeL Tools in T070, the Egyptian and Standard Arabic models of Habibi-TTS in T034. The other Habibi models are for non-commercial use and must not be installed.

**Not now:** Phaser, Rive, TensorFlow.js, MediaPipe, Tone.js, 3D. `@react-three/fiber` 9 needs React 19 and the app is on 18.

**No:** AGPL editors, session recording, a second billing system.

Rules: one library in one PR. Pin the exact version. Record the name, version and licence in the PR and in `docs/THIRD_PARTY.md`. Load it only on the page that needs it and show the size before and after. If a small function of our own does the job, no library.
