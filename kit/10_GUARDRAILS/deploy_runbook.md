# Deploy runbook (production EC2) — v4.0
Owner rule: never change the live site without a fresh snapshot. Never push to `main` from Kiro; the owner merges.

## Release
1. `aws ec2 create-snapshot` of the data volume (or AMI) → record id in `docs/execution/DEPLOY_LOG.md`.
2. `docker compose build web factory voice` on the instance (or pull the tagged image).
3. Start the idle colour: `docker compose up -d web-green` (if blue is live).
4. Smoke: `curl -fsS http://127.0.0.1:<green>/healthz` + `node tests/smoke/prod-smoke.mjs --base http://127.0.0.1:<green>` (login, open level map, play 1 mission, parent report loads).
5. Switch nginx upstream to green, `nginx -s reload`. Watch error rate 15 min in Admin → Operations.
6. Keep blue 24 h, then stop it.

## Rollback (target ≤ 2 min)
- App problem: switch nginx back to blue, reload.
- Data problem: feature flag OFF first; if data damaged → stop web, restore snapshot volume, start. Restore drill monthly.

## Secrets
- KEK lives in AWS Secrets Manager; instance role has read on that one secret only.
- Rotation: new KEK version → `node scripts/vault-rewrap.mjs` → verify decrypt of all secrets → retire old version.

## Resource limits (compose)
web ×2: cpus 1.0, mem 1.5g · factory: cpus 1.0, mem 2g, nice 10 · voice: cpus 1.5, mem 4g · nginx: cpus 0.25.
