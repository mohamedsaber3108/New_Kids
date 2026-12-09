# TDR-001 — Database: node:sqlite with WAL, separate factory DB
**Status:** accepted (v4.0). **Context:** three writers (web, factory, voice) would contend on one file; `node:sqlite` is synchronous.
**Decision:** `data/app.db` for the product, `data/factory.db` for factory state (jobs, drafts, verdicts, calls). Both: `PRAGMA journal_mode=WAL; busy_timeout=5000; foreign_keys=ON; synchronous=NORMAL`. Writes are short (< 50 ms). Published items are promoted from factory.db to app.db in one transaction by the worker. Pin Node 22 LTS (record exact version in `.nvmrc`). Nightly backup with `VACUUM INTO` to S3 (SSE-KMS), restore drill monthly.
**Revisit when:** > 3k concurrent children or p95 write > 50 ms → migrate to Postgres (RDS) using the same SQL subset; do not start with Postgres.
**Consequences:** migrations stay additive; checker enforces unique, ledger-reserved numbers.
