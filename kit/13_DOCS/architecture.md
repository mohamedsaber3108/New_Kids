# Architecture — USAM Kids (v4.0, fixed)

```
                 ┌────────────── EC2 (production) ──────────────────────────────┐
 browser (PWA) ──▶ nginx ──▶ web (Node http, server/app.mjs, React build)        │
                 │              │ enqueue jobs        ▲ read published items    │
                 │              ▼                     │                          │
                 │   data/app.db (node:sqlite, WAL) ◀─┘  promote (1 short txn)   │
                 │              ▲                                                │
                 │   factory (worker, factory/index.mjs) ── data/factory.db      │
                 │      │ model gateway (OpenAI-compatible) ──▶ owner's model APIs│
                 │      └ voice jobs ──▶ voice (RAWI sidecar :11435) ──▶ S3 clips │
                 │   AWS Secrets Manager (vault KEK)   S3 (uploads, audio, backups)│
                 └───────────────────────────────────────────────────────────────┘
```

## Fixed decisions (each has a TDR)
| Area | Decision | TDR |
|---|---|---|
| Database | Keep `node:sqlite`; WAL, `busy_timeout=5000`, short writes; factory in its own DB file; Node version pinned | TDR-001 |
| Factory | Separate worker process + `factory_jobs` queue (lease + heartbeat, resume after kill); web only enqueues | TDR-002 |
| Models & keys | Model gateway, engine bindings, vault with KEK in Secrets Manager; no model names in code | TDR-003 |
| Voice | RAWI sidecar; pre-render fixed lines; commercial-licence allowlist; child mic on device | TDR-004 |
| Content shape | Strict payload/keys schemas + template skeletons; model fills text leaves only | TDR-005 |
| Deploy | Docker Compose (web×2 blue/green-lite, factory, voice), resource limits, runbook, snapshots | TDR-006 |
| Language | Register/numerals/diacritics/glossary/names/parity fixed in data, enforced in code | TDR-007 |
| UI | Tokens + 10 layout archetypes + shared frame; no custom layouts | TDR-008 |

## Module map (app repo)
| Path | Owns |
|---|---|
| `server/app.mjs` + `server/routes/*` | HTTP, auth, child/parent/admin APIs; never imports `factory/` |
| `server/engines/E##-*/` | one folder per engine from `06_ENGINES/engine_registry.json` |
| `server/bindings.mjs` | `getBinding(engineId, role)` → {provider, model, secret} or fallback |
| `server/vault.mjs` | AES-256-GCM, write-only secrets, KEK from Secrets Manager |
| `factory/` | worker: skeleton builder, gateway client, gates, council, arbiter, voice jobs |
| `src/player/archetypes/A1…A10` | the 10 layouts; activity types plug into them |
| `src/design/tokens.(css|js)` | generated from `09_DATA/design_tokens.json` by `scripts/sync-kit-data.mjs` |
| `shared/schemas/` | copied from kit schemas by the same script; used by server, factory and tests |
