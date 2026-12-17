# ENGINE_BINDINGS

Filled from P-67 on: engines E01-E35 and F00 roles, slot, fallback.
Source: `kit/06_ENGINES/engine_registry.json` (synced to `shared/data/engine_registry.json`). Code never contains a model name.
Written by `node scripts/make-engine-bindings.mjs`; do not edit by hand.

| engine | role | slot | fallback |
|---|---|---|---|
| E01 Presentation contract | - | none (no external service) | when paused: use the fixed default text limits and motion for the age band |
| E02 Learning event log | - | none (no external service) | when paused: keep writing events; stop the views built from them |
| E03 Skill map | - | none (no external service) | when paused: serve the last synced skills file as it is |
| E04 Mastery (BKT) | - | none (no external service) | when paused: keep the current mastery states; stop moving them |
| E05 Memory (FSRS) | - | none (no external service) | when paused: keep existing due dates; plan no new reviews |
| E06 Next best step | - | none (no external service) | when paused: suggest the next mission in level path order |
| E07 Difficulty (Elo) | - | none (no external service) | when paused: use the fixed difficulty of the band; stop adjusting |
| E08 Hint ladder | - | none (no external service) | when paused: show the written hints in order |
| E09 Gaming detection | - | none (no external service) | when paused: count every attempt with full weight |
| E10 Mission player | - | none (no external service) | when paused: show missions as the simple question list |
| E11 Activity type registry | - | none (no external service) | when paused: offer only the basic choice activity |
| E12 Situations & decisions | - | none (no external service) | when paused: hide situation missions; keep the rest |
| E13 Submissions & uploads | moderation | engine_bindings(E13, moderation) | hold uploads in quarantine |
| E14 Generators | - | none (no external service) | when paused: start no new generation batches; published items stay |
| E15 Validator | - | none (no external service) | when paused: validate nothing and publish nothing new |
| E16 Character orchestrator | - | none (no external service) | when paused: show a fixed character line, no switching |
| E17 Live Socratic tutor | tutor | engine_bindings(E17, tutor) | disable live tutor; show approved hint ladder |
| E18 Safety & moderation | guardian | engine_bindings(E18, guardian) | block publish of new user content; queue for later |
| E19 Gamification economy | - | none (no external service) | when paused: keep balances; grant nothing new |
| E20 Avatar & My Island | - | none (no external service) | when paused: show the default avatar |
| E21 Portfolio & certificates | - | none (no external service) | when paused: show saved portfolios; make no new certificates |
| E22 Parent reports | email | engine_bindings(E22, email) | queue email; show in admin outbox |
| E23 Item analysis | - | none (no external service) | when paused: show the last report; run no new analysis |
| E24 Experiments & flags | - | none (no external service) | when paused: keep flags; run no experiment |
| E25 CMS | - | none (no external service) | when paused: serve the built-in missions only; ignore CMS versions (a session already started keeps its pinned copy) |
| E26 Voice abstraction | tts | engine_bindings(E26, tts) | play pre-rendered V0 clip; else captions only |
| E27 Offline PWA | - | none (no external service) | when paused: no offline cache; the app works online |
| E28 Accessibility | - | none (no external service) | when paused: use the default contrast and size |
| E29 Wellbeing guard | - | none (no external service) | when paused: keep the guardian time limits; add no break prompts |
| E30 Teaching modes | - | none (no external service) | when paused: use the plain order: explain, then practise |
| E31 AI cost | - | none (no external service) | when paused: keep counting AI calls; show no estimate |
| E32 Grand quests | - | none (no external service) | when paused: hide grand quests; keep the missions |
| E33 Simulation & animation | - | none (no external service) | when paused: show a still picture instead of a simulation |
| E34 Interactive voice | tts | engine_bindings(E34, tts) | play pre-rendered V0 clip; else captions only |
| E34 Interactive voice | stt | engine_bindings(E34, stt) | tap alternative only |
| E35 Admin control center | - | none (no external service) | when paused: the panel stays readable; changes need a restart of the engine |
| F00 Content factory worker | writer | engine_bindings(F00, writer) | no binding or no qualified tuple: the factory does not call a model (the batch waits) |
| F00 Content factory worker | verifier | engine_bindings(F00, verifier) | no binding or no qualified tuple: the factory does not call a model (the batch waits) |
| F00 Content factory worker | reviewer | engine_bindings(F00, reviewer) | no binding or no qualified tuple: the factory does not call a model (the batch waits) |
| F00 Content factory worker | critic | engine_bindings(F00, critic) | no binding or no qualified tuple: the factory does not call a model (the batch waits) |
| F00 Content factory worker | sim_learner | engine_bindings(F00, sim_learner) | no binding or no qualified tuple: the factory does not call a model (the batch waits) |
| F00 Content factory worker | guardian | engine_bindings(F00, guardian) | no binding or no qualified tuple: the factory does not call a model (the batch waits) |
| F00 Content factory worker | enhancer | engine_bindings(F00, enhancer) | no binding or no qualified tuple: the factory does not call a model (the batch waits) |
| F00 Content factory worker | variant_deriver | engine_bindings(F00, variant_deriver) | no binding or no qualified tuple: the factory does not call a model (the batch waits) |
