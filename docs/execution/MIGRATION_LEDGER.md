# MIGRATION_LEDGER

Additive migrations only. Reserve the number here in the plan step, before writing the migration.
Existing migrations live in `server/migrate.mjs` and are never edited.

| number | task | table/columns | rollback note |
|---|---|---|---|
| 8 | T001 | learners.experience_band (TEXT, CHECK), learners.band_override (INTEGER -1/0/1, default 0) | down drops both columns; flag off keeps old behaviour; or restore the snapshot |
| 9 | T002 | new table learning_events (+ index idx_le_learner_at), UNIQUE(learner_id,dedupe_key), ON DELETE CASCADE | down drops the table (events also hold facts not stored elsewhere, so the snapshot is the full rollback); existing evidence tables untouched |
| 10 | T003 | new tables skills (+ idx_skills_world) and skill_prerequisites; rows written at boot from shared/data/skills.json | down drops both tables; nothing else reads them yet; or restore the snapshot |
| 11 | T004 | new table levels (+ idx_levels_domain); skills.retired_at added; rows written at boot from server/content/curriculum/generated | down drops levels and skills.retired_at (retired skills show again); skills stay; the snapshot is the full rollback |
| 12 | T006 | new table skill_mastery (PK learner_id+skill_id, CHECKs on p_known and state), ON DELETE CASCADE from learners | down removes the table; learning events stay, so it can be rebuilt; or restore the snapshot |
| 13 | T007 | new tables evidence_attempts (PK learner_id+attempt_ref) and evidence_observations (UNIQUE learner_id+attempt_ref+observable, CHECKs on direction and weight), ON DELETE CASCADE from learners | down removes both tables; mastery keeps what observables added until rebuildMastery runs; or restore the snapshot |
| 14 | T008 | new table review_items (PK learner_id+item_type+item_id, CHECKs on item_type and state, index on due), ON DELETE CASCADE from learners | down removes the table; NEEDS_REVIEW then never shows; or restore the snapshot |
| 15 | T010 | learning_events.flags (TEXT, JSON list of fixed codes) | down drops the column; events stay. Rolling back migration 9 alone after 15 recreates learning_events without flags: roll back 15 first, then 9 |
| 16 | T011 | new tables elo_learner_skills (PK learner_id+skill_id, CHECK n >= 0, ON DELETE CASCADE from learners) and elo_items (PK item_id, CHECK n >= 0) | down removes both tables; item ratings hold no child data; learner ratings can be rebuilt from learning events; or restore the snapshot |
| 17 | T013 | new table learner_level_position (PK learner_id+domain, CHECK current_level 1..24, ON DELETE CASCADE from learners) | down removes the table; placement starts from the band entry again; or restore the snapshot |
| 18 | T014 | new table mission_step_progress (PK learner_id+mission_id+step, CHECK step >= 1, ON DELETE CASCADE from learners) | down removes the table; v2 mission progress and resume start over; or restore the snapshot |
| 19 | T015 | new table content_items (PK id+version, CHECK on kind and status) and two nullable columns on learning_sessions (content_version, content_snapshot) | down drops both columns and the table; sessions then score against the JS content as before; or restore the snapshot |
| 20 | T016 | staff_roles rebuilt with the wider CHECK (OWNER, CONTENT_LEAD, FINANCE added, rows copied); new tables staff_totp (PK user_id, ON DELETE CASCADE from users) and staff_stepup | down moves the three new roles to ADMIN, restores the old CHECK and removes both tables; staff then sign in with the password only |
| 21 | T016 | new table secrets (ciphertext only, CHECK on provider and status, index on provider+name+status) | down removes the table; every stored secret is lost, so back up first; the environment variables keep working |
| 22 | T017 | new tables engine_state (PK engine_id), engine_config_versions (PK engine_id+version), engine_events (CHECK on kind) and cost_ledger (CHECK cost_usd >= 0) | down removes the four tables; engines run as before because no pause row means active; config history and the cost ledger are lost, so back up first |
| 23 | T017 | new tables automation_rules, automation_runs (ON DELETE CASCADE from rules), alerts (unique open dedupe key) and alert_thresholds | down removes the four tables; rules, run history and alerts are lost, so back up first |
| 24 | T018 | new table generator_state (PK generator_id, CHECK on enabled and tests_passed): the switch and the last property-test result of each registered generator | down removes the table; every generator is then OFF and untested, which is the starting state |
| 25 | T019 | new table practice_items (token PK, learner FK ON DELETE CASCADE, generator id and version, seed, target, difficulty, public_hash, answer result); the key is never stored, it is made again from the seed | down removes the table; the generated practice history is lost (the learning events and ratings it wrote stay), so back up first; the route is behind `GENERATED_PRACTICE` (OFF) |
