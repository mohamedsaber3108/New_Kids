# MIGRATION_LEDGER

Additive migrations only. Reserve the number here in the plan step, before writing the migration.
Existing migrations live in `server/migrate.mjs` and are never edited.

| number | task | table/columns | rollback note |
|---|---|---|---|
| 8 | T001 | learners.experience_band (TEXT, CHECK), learners.band_override (INTEGER -1/0/1, default 0) | down drops both columns; flag off keeps old behaviour; or restore the snapshot |
