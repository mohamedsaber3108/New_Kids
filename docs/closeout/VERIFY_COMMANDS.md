# kids verify commands, 2026-12-05

No secrets here. Env var names only.

## 1. On a laptop

```
git fetch --all --prune
git branch -r --no-merged origin/main
git rev-parse origin/main
```

You should see: one branch, `origin/kids/migration-users-roles`. Main is `f0d16a1bc90a40d5db131203410228e7fd9c545e` (or a newer sha if the closeout PR is merged).

## 2. On the server (EC2 New_kids, /opt/usam-new)

```
cd /opt/usam-new
sudo git rev-parse HEAD
sudo cat .deploy/current .deploy/previous
sudo docker compose ps
sudo docker compose logs --tail 80 usam-kids-api
```

Expected if the deploy worked: HEAD and `.deploy/current` are f0d16a1bc90a40d5db131203410228e7fd9c545e, previous is f125614e016980e1454ccaf2b57658f8b1791219.
Last seen on 2026-12-04 about 22:00: f125614e016980e1454ccaf2b57658f8b1791219. If you still see f125614, the deploy of f0d16a1 did not finish or it rolled back. Send the output to chat-3 (P1).

Compare with main on a laptop:

```
git merge-base --is-ancestor f0d16a1bc90a40d5db131203410228e7fd9c545e <live sha>
echo $?
```

0 means the live sha has all of f0d16a1.

## 3. Public checks

```
curl -s https://kids.usamif.com/api/health/ready
curl -s -o /dev/null -w "%{http_code}\n" https://kids.usamif.com/
curl -s -o /dev/null -w "%{http_code}\n" https://kids.usamif.com/api/admin/overview
curl -s -o /dev/null -w "%{http_code}\n" https://kids.usamif.com/api/admin/staff
curl -s -o /dev/null -w "%{http_code}\n" -X POST -H "Content-Type: application/json" -H "Origin: https://kids.usamif.com" -d '{}' https://kids.usamif.com/api/learner/return-to-guardian
```

| Check | Now (2026-12-05 14:07 UTC, chat-3) | After f0d16a1 is live |
|---|---|---|
| health ready | 200, ready true | 200, ready true |
| home page | not recorded | 200 |
| /api/admin/overview | 401 | 401 |
| /api/admin/staff | 404 | 401 |
| return-to-guardian POST | not recorded | 401 |

The staff row is the proof: 404 means old code, 401 means new code.

## 4. Build and test (repo root, Node 24 or later)

```
npm ci
npm run lint
npm test
npm run test:e2e
npm run build
```

Full gate: `npm run verify`. UI checks: `npm run verify:ui`. Tests on main f0d16a1 (2026-12-04 15:31 UTC): 248 tests, 246 pass, 0 fail, 2 todo. GitHub Actions is disabled, so CI runs locally.

## 5. Redeploy

The sheet that covers live f125614 to main f0d16a1 is `DEPLOY_NOW_f0d16a1.part1.md`, `.part2.md` and `.part3.md` in `/home/ec2-user/projects/usam-ops-status/outputs/kids/`. Do not run the older sheets (efe59c4, f50b7cd).

Order, with the backup first:

1. Step 1: live state and Node check (stop below Node 22.16).
2. Step 2: backup. Writes `backups/pre-<STAMP>/` with the data volume archive, env copy and row counts.
3. Step 3: fetch and runtime-diff check.
4. Step 4: build the new image and start it on a copy of the data.
5. Step 5: check the copy (migrations 1-7, integrity ok, foreign_keys 0, SUPER_ADMIN 1). Then clean up the copy.
6. Step 6: deploy.

```
cd /opt/usam-new
sudo deploy/deploy.sh f0d16a1bc90a40d5db131203410228e7fd9c545e
```

7. Steps 7 and 8, then the live checks above.

Env names the sheet relies on: ADMIN_EMAIL. No new names. PAYMENTS_ENABLED stays off.

Undo, code only (first choice). Migrations 6 and 7 can stay: old code ignores them.

```
cd /opt/usam-new
sudo deploy/deploy.sh rollback
sudo git rev-parse HEAD
curl -fsS http://127.0.0.1:8080/api/health/ready
```

You should see f125614e016980e1454ccaf2b57658f8b1791219 and `"ready":true`. The data restore (loses everything after the backup) is in part 3 of the sheet under "Data too". Use it only if the data itself is wrong.

Note: a backup `pre-20261204T220814Z` and a passed copy test exist from 2026-12-04. Take a new backup before a new run.
