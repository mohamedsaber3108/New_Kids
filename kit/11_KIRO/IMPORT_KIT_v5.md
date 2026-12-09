# Import the kit v5 into the repo (send this to Kiro on the server)

```text
You are working on the server clone of github.com/mohamedsaber3108/New_Kids. Do not change any app code in this task.
1. git fetch origin && git checkout main && git pull --ff-only origin main
2. git checkout -b kit/update-import-v5
3. rm -rf kit && unzip -q USAM_Kids_Production_Kit_v5.0.zip && mv USAM_Kids_Production_Kit kit   (kit/00_START_HERE.md must exist).
   If ./kit/ already exists from an earlier version, replace it completely with v5.
4. mkdir -p .kiro/steering .kiro/specs .claude/agents
   cp -r kit/11_KIRO/.kiro/steering/* .kiro/steering/
   cp -r kit/11_KIRO/.kiro/specs/* .kiro/specs/
   cp kit/12_AGENCY/agents/*.md .claude/agents/
5. Run from ./kit:  node 03_CURRICULUM/mission_specs.mjs && node 12_BLUEPRINT/build_blueprint.mjs &&
   node 03_CURRICULUM/build_briefs.mjs && node 10_GUARDRAILS/kit_selfcheck.mjs .
   Every command must end with "errors 0" (or "ok"). Then: git status must show changes only under kit/, .kiro/, .claude/.
   If any generator changed a file under kit/, stop and report it (the zip must already be in sync).
6. bash kit/10_GUARDRAILS/checker_selftest.sh "$(pwd)/kit" /tmp/usam-checker-selftest
   Expect "CHECKER PASS" for the clean run and "CHECKER FAIL (7)" for the dirty run.
7. git add kit .kiro .claude && git commit -m "Import production kit v5.0 (read-only)"
   git push -u origin kit/update-import-v5 and open a PR titled "Import production kit v5.0". Paste the outputs of 5 and 6
   into the PR description. Stop after the PR. Do not merge.
After the owner merges it: start T001 with the starter message in kit/12_EXECUTION/00_EXECUTION_PROTOCOL.md.
```
