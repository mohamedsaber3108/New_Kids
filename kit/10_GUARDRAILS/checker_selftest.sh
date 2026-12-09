#!/usr/bin/env bash
# End-to-end test of kiro_checker: a clean task must PASS, a dirty one must FAIL with the expected reasons.
set -u
K="${1:?usage: checker_selftest.sh <kit path> <empty temp dir>}"
T="${2:?temp dir}"
rm -rf "$T"; mkdir -p "$T"; cd "$T"
g() { git -c user.email=a@b -c user.name=t -c core.autocrlf=false "$@"; }
g init -q -b main; echo x > README.md; g add .; g commit -qm init; g checkout -qb kit/t001-p-01
# simulate sync-kit-data
node -e '
const fs=require("fs"),path=require("path");const K=process.argv[1];const m=JSON.parse(fs.readFileSync(K+"/14_CONTRACTS/sync_manifest.json","utf8"));
const cp=(a,b)=>{if(fs.statSync(a).isDirectory()){fs.mkdirSync(b,{recursive:true});for(const f of fs.readdirSync(a))cp(path.join(a,f),path.join(b,f));}else{fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(a,b);}};
for(const e of m.entries)cp(path.join(K,e.from),e.to);' "$K"
mkdir -p docs/execution/plans docs/execution/evidence src content scripts
cat > docs/execution/plans/T001.md <<'EOF'
# T001
## Files
- `src/presentation.js`
- `scripts/sync-kit-data.mjs`
- `shared/**`
- `factory/**`
- `content/**`
## Decisions needed
none
EOF
printf 'export const x = 1;\n' > scripts/sync-kit-data.mjs
printf 'export function getPresentation(){ return { band: "A" }; }\n' > src/presentation.js
cat > content/item1.json <<'EOF'
{ "spec_id": "spec.math.L01.s1.learn.1", "misconception_map": { "opt_b": "mc.math.L01.s1.1" }, "generator_id": "gen.math.number_line", "activity_type": "number_line", "public": { "type": "number_line", "stem": { "ar": "حط 7 على الخط", "en": "Put 7 on the line" }, "tool": { "kind": "number_line", "min": 0, "max": 10, "step": 1 } }, "key": { "target": 7, "tolerance": 0 } }
EOF
printf '# tracker\n' > docs/execution/KIT_TRACKER.md
cat > docs/execution/evidence/T001.md <<'EOF'
# T001 evidence
## Tests
node --test -> # pass 12
## Acceptance
all lines mapped
## Reviewers
### engineering-software-architect — PASS
ok
### engineering-code-reviewer — PASS
ok
### testing-reality-checker — PASS
ok
## Rollback
flag off
## UI gate
npm run ui:gate -> PASS (1 route, 0 serious)
## Checker
CHECKER PASS
EOF
g add -A; g commit -qm t001
echo "=== CLEAN RUN (expect PASS)"; node "$K/10_GUARDRAILS/kiro_checker.mjs" --repo . --task T001 --base main --content content | grep -v "^  ok"; echo "exit $?"
# dirty: model name, key leak in public, drifted data, banned copy, file outside plan
printf 'const m = "kimi-k2"; const s = "غيرك سبقك";\n' > src/presentation.js
echo '{"x":1}' > shared/data/names.json
printf 'x\n' > src/outside.js
printf '.a{color:var(--usam-ink)}\n' > src/new.css   # UI change without "## UI gate" evidence (G7)
sed -i 's/"tolerance": 0 }/"tolerance": 0 }, "z":1/' content/item1.json
node -e 'const fs=require("fs");const p="content/item1.json";const j=JSON.parse(fs.readFileSync(p,"utf8"));j.public.solution=7;j.misconception_map={opt_c:"mc.ai.L01.s1.1"};fs.writeFileSync(p,JSON.stringify(j));'
echo "=== DIRTY RUN (expect FAIL)"; node "$K/10_GUARDRAILS/kiro_checker.mjs" --repo . --task T001 --base main --content content | grep -v "^  ok"
