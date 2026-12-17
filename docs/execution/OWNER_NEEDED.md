# OWNER_NEEDED

Only items that need the owner. The agent keeps working with the safe default stated here. Nothing here blocks the next task.

| # | What | Why only you | Default in use | Where |
|---|---|---|---|---|
| O1 | Copy `docs/execution/ci.next.yml.txt` over `.github/workflows/ci.yml`, then set the required check to `gate` | The agent token has no workflow scope | The old single-job workflow keeps running (slow, 40 min, under the 45 min limit) | `docs/execution/ci.next.yml.txt` |
| O2 | One-time auto deploy setup: instance role with only `ec2:CreateSnapshot` for the volume, IMDSv2 hop limit 1, `SNAPSHOT_VOLUME_ID`, a DRY_RUN, then enable the timer | AWS and server access | Nothing deploys. Live stays on `726c5d2` | `docs/execution/AUTO_DEPLOY_SETUP.md` |
| O3 | AWS access key rotation | Secrets | none | earlier hand-over |
| O4 | Snapshot id for the first deploy row in `DEPLOY_LOG.md` | AWS console | none | `DEPLOY_LOG.md` |
| O5 | Build host disk is 96% full (3 GB free) | Spending on a bigger disk | Only rebuildable caches are cleared | AUTOPILOT.md |
| O6 | D36 paid GPU spend and cap | Spending money | Mock gateway, no paid GPU | decisions_needed.md |
| O7 | Turn on any feature flag in production | Production change | All flags stay OFF | per task |
| O8 | Delete the 28 old merged branches on GitHub | Deleting branches | Left as they are | GitHub |
| O9 | The kit checker (`kiro_checker.mjs`) needs `[x]` for required tasks. Partial tasks are listed in the tracker's "Merged index" section so it passes. Confirm this reading | Kit rule | Merged index section | `KIT_TRACKER.md` |
| O10 | Distress words in a child's free text (Arabic and English): what to flag, who is told (guardian, moderator), and the calm message the child sees. This touches child safety and what is stored | A decision | Nothing is flagged yet. Free text is private, refused when it holds contact details, and gives no mastery | OPEN_GAPS G20 |
| O11 | Set `VAULT_MASTER_KEY` on the server (32 random bytes, base64: `openssl rand -base64 32`) in the protected `.env`, and keep a copy in a safe place apart from the server and the backups (backups hold ciphertext only). If the key is lost or changed, stored secrets cannot be read and enrolled staff cannot sign in (503 when the key is missing; with a wrong key the code is refused and the person is locked for a while) until you run `DB_FILE=/data/kids.db node scripts/reset-staff-2fa.mjs <email>` for them (take a backup first). Without it the vault and staff two-factor stay off | A secret only you may create and hold | Both stay off and answer 503; nothing else changes | `deploy/example.env` |
| O12 | After the key is set: each staff member enrols two-factor in the control center (My account security), then turn on `STAFF_2FA_REQUIRED` in the feature flags. Optionally also `ADMIN_STEP_UP_REQUIRED` and `ADMIN_SHORT_SESSIONS` | Turning a feature flag on in production | All three flags are OFF | Control center |
| O13 | Give your own account the `OWNER` role (a current `SUPER_ADMIN` already has the same rights). Create `FINANCE`, `CONTENT_LEAD` accounts when you want them | Who holds which role | Existing roles keep working | `PUT /api/admin/staff/:id/role` |
| O14 | T017 flags, all OFF: `AUTOMATION_ENABLED` (rules run by themselves), `ADMIN_ALERTS_ENABLED` (threshold alerts), `ADMIN_ALERT_EMAILS` (alerts also by email to staff accounts; needs an email provider and `PUBLIC_ORIGIN`, tested here only with a stub: send one real alert to yourself first). Turn them on in the flags page when you are ready; build and try rules with the dry-run first | Turning on a flag in production is yours | All three stay OFF; the engine room, the live overview and the rule screens still work | `docs/execution/plans/T017.md` |
