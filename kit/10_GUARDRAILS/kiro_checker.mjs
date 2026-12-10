#!/usr/bin/env node
// USAM Kids — the big checker (v4.0). Runs INSIDE the app repo after every task; Kiro cannot mark a task done without "CHECKER PASS".
// Usage:  node <kit>/10_GUARDRAILS/kiro_checker.mjs --repo <app repo> --task T012 [--base origin/main] [--content <dir of generated items>]
// Exit 0 = PASS, 1 = FAIL. Zero dependencies (Node 22+). Read-only: never modifies the repo.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const REPO = arg('--repo', '.'); const TASK = arg('--task'); const BASE = arg('--base', 'origin/main'); const CONTENT = arg('--content');
const fails = []; const warns = []; const ok = [];
const F = (m) => fails.push(m); const Wn = (m) => warns.push(m); const OK = (m) => ok.push(m);
const git = (...a) => { try { return execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }); } catch { return null; } };
const read = (p) => readFileSync(p, 'utf8');
if (!TASK || !/^T\d{3}$/.test(TASK)) { console.error('usage: --task T### required'); process.exit(1); }
const index = JSON.parse(read(join(KIT, '12_EXECUTION', 'task_index.json')));
const task = index.tasks.find((t) => t.id === TASK); if (!task) { console.error('unknown task ' + TASK); process.exit(1); }

// 1. branch hygiene
const branch = (git('rev-parse', '--abbrev-ref', 'HEAD') || '').trim();
if (!/^kit\/t\d{3}-p-\d+$/.test(branch) || !branch.startsWith(`kit/${TASK.toLowerCase()}-`)) F(`branch "${branch}" must be kit/${TASK.toLowerCase()}-${task.prompt.toLowerCase()}`); else OK(`branch ${branch}`);
if (git('rev-parse', '--verify', BASE) === null) F(`base ref "${BASE}" not found: fetch it or pass --base <ref>; refusing to scan an empty diff`);
let _briefs = null; const BRIEFS = () => { if (_briefs) return _briefs; _briefs = new Map(); const bp = join(KIT, '03_CURRICULUM', 'briefs', 'briefs.jsonl'); if (existsSync(bp)) for (const l of read(bp).split(/\r?\n/)) if (l.trim()) { const b = JSON.parse(l); _briefs.set(b.spec_id, b); } return _briefs; };
const MAN = JSON.parse(read(join(KIT, '14_CONTRACTS', 'sync_manifest.json')));
const isSynced = (f) => MAN.entries.some((e) => f === e.to || f.startsWith(e.to + '/'));

// 2. dependency order: required tasks ticked in tracker
const trackerP = join(REPO, 'docs', 'execution', 'KIT_TRACKER.md');
if (!existsSync(trackerP)) F('docs/execution/KIT_TRACKER.md missing'); else {
  const tr = read(trackerP);
  for (const r of task.requires) { if (r === 'ALL') { const undone = index.tasks.filter((t) => t.id !== TASK && !new RegExp(`\\[x\\]\\s*${t.id}\\b`, 'i').test(tr)); if (undone.length) F(`launch gate needs all tasks done; missing: ${undone.map((t) => t.id).join(',')}`); continue; }
    const rt = index.tasks.find((t) => t.prompt === r); if (rt && !new RegExp(`\\[x\\]\\s*${rt.id}\\b`, 'i').test(tr)) F(`requires ${rt.id} (${r}) ticked [x] in KIT_TRACKER.md`); }
  OK('dependency check ran');
}

// 3. plan + scope: changed files must be listed in the plan
const planP = join(REPO, 'docs', 'execution', 'plans', `${TASK}.md`);
const changed = [...new Set([
  ...(git('diff', '--name-only', `${BASE}...HEAD`) || '').split('\n'),
  ...(git('diff', '--name-only', 'HEAD') || '').split('\n'),
  ...(git('ls-files', '--others', '--exclude-standard') || '').split('\n')].map((x) => x.trim()).filter(Boolean))];
if (!changed.length) F('no changed files found against base: nothing to verify');
if (!existsSync(planP)) F(`plan missing: docs/execution/plans/${TASK}.md`); else {
  const plan = read(planP);
  const allowed = [...plan.matchAll(/`([^`\s]+\.[a-z0-9]+|[^`\s]+\/\*\*?)`/gi)].map((m) => m[1]);
  const okPath = (f) => f.startsWith('docs/execution/') || allowed.some((a) => a.endsWith('/**') ? f.startsWith(a.slice(0, -3)) : a.endsWith('/*') ? dirname(f) === a.slice(0, -2) : f === a);
  const out = changed.filter((f) => !okPath(f)); if (out.length) F(`files changed outside the plan: ${out.join(', ')}`); else OK(`${changed.length} changed files all in plan`);
  if (!/Decisions needed/i.test(plan)) Wn('plan has no "Decisions needed" section (write "none" if none)');
}

// 4. never touched: kit, existing migrations, lockfile churn without reason
for (const f of changed) {
  if ((/(^|\/)USAM_Kids_Production_Kit\//.test(f) || /^kit\//.test(f)) && !/^kit\/update-/.test(branch)) F(`kit file modified: ${f} (kit is read-only; only kit/update-* PRs change it)`);
}

// 4b. migrations live in server/migrate.mjs as {version, name, up, down} (amendment F2)
{ const blocks = (src) => { const m = new Map(); if (!src) return m; const parts = src.split(/\n\s*\{\s*\n\s*version:\s*/).slice(1); for (const p of parts) { const v = Number((p.match(/^(\d+)/) || [])[1]); if (v) { if (m.has(v)) m.set(-v, 'dup'); m.set(v, p.replace(/\s+/g, ' ').slice(0, 4000)); } } return m; };
  const headSrc = existsSync(join(REPO, 'server', 'migrate.mjs')) ? read(join(REPO, 'server', 'migrate.mjs')) : null; const baseSrc = git('show', `${BASE}:server/migrate.mjs`);
  const H = blocks(headSrc), B = blocks(baseSrc);
  if ([...H.keys()].some((k) => k < 0)) F('duplicate migration version in server/migrate.mjs');
  for (const v of B.keys()) if (v > 0 && !H.has(v)) F(`migration ${v} removed from server/migrate.mjs`);
  const removed = (git('diff', '-U0', '--ignore-cr-at-eol', BASE, '--', 'server/migrate.mjs') || '').split('\n').filter((l) => /^-(?!--)/.test(l) && l.trim() !== '-' && !/^-\s*\];\s*$/.test(l));
  if (removed.length) F(`existing migration code changed (append-only, amendment F2): ${removed.slice(0, 2).join(' | ')}`);
  const added = [...H.keys()].filter((v) => v > 0 && !B.has(v)).sort((a, b) => a - b); const maxBase = Math.max(0, ...[...B.keys()].filter((v) => v > 0));
  if (added.length) { added.forEach((v, i) => { if (v !== maxBase + 1 + i) F(`new migration version ${v} is not the next free number (expected ${maxBase + 1 + i})`); });
    const ledgerP = join(REPO, 'docs', 'execution', 'MIGRATION_LEDGER.md'); if (!existsSync(ledgerP)) F('docs/execution/MIGRATION_LEDGER.md missing'); else { const L = read(ledgerP); for (const v of added) if (!new RegExp(`\\|\\s*${v}\\s*\\|\\s*${TASK}\\b`).test(L)) F(`migration ${v} not reserved for ${TASK} in MIGRATION_LEDGER.md`); } }
  if (headSrc) OK(`migrations: base max ${maxBase}, added [${added.join(',')}]`); }

// 5. forbidden patterns in changed source files
const SRC = changed.filter((f) => /\.(m?js|jsx|ts|tsx|json|css|html|md|sql|ya?ml|env)$/.test(f) && existsSync(join(REPO, f)) && !f.startsWith('docs/') && !f.startsWith('.kiro/') && !f.startsWith('kit/') && !f.startsWith('.claude/') && !f.startsWith('tools/site-reconstruction/') && !isSynced(f));
const LEX = JSON.parse(read(join(KIT, '09_DATA', 'copy_lexicon.json'))); const LEX_RE = LEX.banned_patterns_regex.map((x) => new RegExp(x, 'i'));
const MODEL_NAME = /\b(gpt-[0-9o]|claude-[a-z0-9]|kimi-k\d|moonshot|llama-?\d|qwen\d|deepseek-[a-z0-9]|gemini-\d|mistral-(large|small|medium))/i;
const SECRET = /(sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|xox[bp]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,})/;
for (const f of SRC) {
  const s = read(join(REPO, f));
  if (SECRET.test(s)) F(`secret-looking value in ${f}`);
  if (MODEL_NAME.test(s) && !/(^|\/)(tests?|fixtures)\//.test(f)) F(`hard-coded model name in ${f}: models come only from admin bindings`);
  if (/\.(jsx|tsx|css)$/.test(f) && !/tokens|theme/i.test(f)) { if (/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(s)) F(`raw colour in ${f}: use design tokens`); if (/font-size:\s*\d+px/.test(s)) F(`px font-size in ${f}: use type scale tokens`); }
  if (/[٠-٩]/.test(s)) F(`Arabic-Indic digits in ${f}: Western digits only (style_guide.numerals)`);
  if (/(^|\/)(factory|generators?)\//.test(f) && /Math\.random\(/.test(s)) F(`Math.random in ${f}: generators must use the seeded RNG`);
  if (/^src\//.test(f) && /answer_key|correct_ids|hidden_tests|reference_solution/.test(s)) F(`answer-key field referenced in client code ${f}`);
  if (/^server\/app\.mjs$/.test(f) && /from ['"][./]*factory\//.test(s)) F('server/app.mjs imports factory/: the factory is a separate worker process');
  if (!/(^|\/)(tests?|fixtures)\//.test(f)) { for (const b of [...LEX.banned_ar, ...LEX.banned_en]) if (s.includes(b)) F(`banned child copy "${b}" in ${f}`); for (const re of LEX_RE) if (re.test(s)) F(`banned copy pattern ${re} in ${f}`); }
}
OK(`${SRC.length} source files scanned`);


// 7. evidence file
const evP = join(REPO, 'docs', 'execution', 'evidence', `${TASK}.md`);
if (!existsSync(evP)) F(`evidence missing: docs/execution/evidence/${TASK}.md`); else {
  const ev = read(evP);
  for (const h of ['## Tests', '## Acceptance', '## Reviewers', '## Rollback', '## Checker']) if (!ev.includes(h)) F(`evidence missing section "${h}"`);
  // G7: any UI change needs the UI gate result
  let hasUiGate = false; try { hasUiGate = !!JSON.parse(read(join(REPO, 'package.json'))).scripts?.['ui:gate']; } catch {}
  const uiTouched = changed.some((f) => /^src\/.*\.(jsx|tsx|js|ts|css)$/.test(f) || /^public\//.test(f) || /^index\.html$/.test(f));
  if (uiTouched && !hasUiGate) Wn('UI files changed before the ui:gate script exists (it is created by P-74): attach 375/1280 ar/en screenshots in the evidence');
  if (uiTouched && hasUiGate) { const m = ev.match(/## UI gate[\s\S]*?(?=\n## |$)/); if (!m) F('UI files changed but evidence has no "## UI gate" section (G7: run npm run ui:gate)'); else if (!/ui:gate[^\n]*\b(PASS|exit 0)\b/i.test(m[0]) || /\bFAIL\b/.test(m[0])) F('"## UI gate" section does not show a passing npm run ui:gate run'); else OK('UI gate recorded'); }
  if (!/(#\s*pass\s+\d+|\b\d+\s+(passing|passed)\b|\btests?\s+\d+\b[^\n]*\bpass\s+\d+)/i.test(ev)) F('evidence has no real test-runner output (expected e.g. "# pass 42" or "42 passing")');
  for (const r of task.reviewers) if (!new RegExp(`###\\s*${r}\\s*[—-]\\s*(PASS|NEEDS WORK)`).test(ev)) F(`reviewer ${r} has no "### ${r} — PASS|NEEDS WORK" verdict`);
  if (/NEEDS WORK/.test(ev) && !/NEEDS WORK[^\n]*(fixed|resolved)/i.test(ev)) F('a reviewer verdict is NEEDS WORK and not resolved');
  if (/TODO|TBD|lorem/i.test(ev)) F('evidence contains TODO/TBD/lorem');
}

// 8. generated content (optional): strict schema validation of every item
const schemaCache = {};
const loadSchema = (t) => schemaCache[t] ||= JSON.parse(read(join(KIT, '04_MISSION_ENGINE', 'schemas', 'payload', `${t}.schema.json`)));
function validate(s, v, root, path = '$') {
  const errs = []; if (s.$ref) { const k = s.$ref.split('/').pop(); return validate(root.$defs[k], v, root, path); }
  if (s.const !== undefined && v !== s.const) errs.push(`${path} != ${s.const}`);
  if (s.enum && !s.enum.includes(v)) errs.push(`${path} not in enum`);
  const t = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v;
  if (s.type && !(s.type === t || (s.type === 'number' && t === 'integer'))) return [`${path} type ${t} != ${s.type}`];
  if (t === 'object') { for (const r of s.required || []) if (!(r in v)) errs.push(`${path}.${r} required`);
    for (const [k, x] of Object.entries(v)) { if (s.properties?.[k]) errs.push(...validate(s.properties[k], x, root, `${path}.${k}`)); else if (s.additionalProperties === false) errs.push(`${path}.${k} not allowed`); } }
  if (t === 'array') { if (s.minItems && v.length < s.minItems) errs.push(`${path} < minItems`); if (s.maxItems && v.length > s.maxItems) errs.push(`${path} > maxItems`); if (s.items) v.forEach((x, i) => errs.push(...validate(s.items, x, root, `${path}[${i}]`))); }
  if (t === 'string') { if (s.minLength && v.length < s.minLength) errs.push(`${path} too short`); if (s.maxLength && v.length > s.maxLength) errs.push(`${path} too long`); if (s.pattern && !new RegExp(s.pattern).test(v)) errs.push(`${path} pattern`); }
  return errs;
}
if (CONTENT) { let n = 0; const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); if (statSync(p).isDirectory()) return walk(p); if (extname(p) !== '.json') return;
    const item = JSON.parse(read(p));
    const checkPair = (type, pub, key) => { if (!existsSync(join(KIT, '04_MISSION_ENGINE', 'schemas', 'payload', `${type}.schema.json`))) { F(`${p}: unknown activity type ${type}`); return; }
      const ps = loadSchema(type); n++; const e = validate(ps, pub, ps); if (e.length) F(`${p}: payload ${e.slice(0, 3).join('; ')}`);
      if (key !== undefined) { const ks = JSON.parse(read(join(KIT, '04_MISSION_ENGINE', 'schemas', 'keys', `${ps['x-archetype']}.keys.schema.json`))); const ke = validate(ks, key, ks); if (ke.length) F(`${p}: keys ${ke.slice(0, 3).join('; ')}`); }
      if (/"(correct_ids|correct_id|solution|hidden_tests|reference_solution|answer)"/.test(JSON.stringify(pub))) F(`${p}: key field inside public payload`); };
    if (item.public) { checkPair(item.activity_type || item.public.type, item.public, item.key);                       // generated_item
      // G2: every generated item belongs to a brief; every distractor maps to a targeted misconception
      const br = item.spec_id && BRIEFS().get(item.spec_id);
      if (!item.spec_id) F(`${p}: generated item has no spec_id (G2)`); else if (!br) F(`${p}: spec_id ${item.spec_id} not in briefs.jsonl`);
      else { const allowed = new Set(br.misconceptions_targeted);
        const opts = item.public.options || item.public.choices || item.public.items; const keyIds = new Set([].concat(item.key?.correct_ids || item.key?.correct_id || []));
        if (Array.isArray(opts) && allowed.size) for (const o of opts) { const id = o && (o.id ?? o); if (id !== undefined && !keyIds.has(id) && !(item.misconception_map || {})[id]) F(`${p}: wrong option ${id} has no misconception_map entry (G2)`); } for (const [opt, mc] of Object.entries(item.misconception_map || {})) if (!allowed.has(mc)) F(`${p}: option ${opt} maps to ${mc}, not targeted by ${item.spec_id}`);
        if (br.skills && item.skills && item.skills.some((s) => !br.skills.includes(s))) F(`${p}: skills differ from brief ${item.spec_id}`); } }                       // generated_item
    for (const step of item.steps || []) { const a = step.activity || {}; if (a.payload) checkPair(a.payload.type || a.type, a.payload, a.keys); } }); // mission
  walk(CONTENT); OK(`${n} payloads validated against strict schemas`); }

// 9. engine bindings documented
const bindP = join(REPO, 'docs', 'execution', 'ENGINE_BINDINGS.md');
if (index.tasks.findIndex((t) => t.id === TASK) >= index.tasks.findIndex((t) => t.prompt === 'P-67')) { if (!existsSync(bindP)) F('docs/execution/ENGINE_BINDINGS.md missing (required from P-67 on)'); else { const b = read(bindP); const reg = JSON.parse(read(join(KIT, '06_ENGINES', 'engine_registry.json'))); for (const e of reg.engines) if (!b.includes(e.id)) F(`engine ${e.id} not listed in ENGINE_BINDINGS.md`); } }

// 10. synced kit data must be byte-identical to the kit (no retyping, no local edits)
{ const { createHash } = await import('node:crypto'); const h = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
  const man = MAN; let n = 0;
  const cmp = (from, to) => { if (!existsSync(to)) { F(`synced kit file missing: ${to.replace(REPO, '.')} (run scripts/sync-kit-data.mjs)`); return; } if (statSync(from).isDirectory()) { for (const f of readdirSync(from)) cmp(join(from, f), join(to, f)); return; } n++; if (h(from) !== h(to)) F(`synced kit data drifted: ${to.replace(REPO, '.')} differs from kit ${from.replace(KIT, '<kit>')}`); };
  for (const e of man.entries) cmp(join(KIT, e.from), join(REPO, e.to)); OK(`${n} synced kit files match`); }

console.log(`kiro_checker ${TASK} (${task.prompt})`); ok.forEach((m) => console.log('  ok   ' + m)); warns.forEach((m) => console.log('  warn ' + m)); fails.forEach((m) => console.log('  FAIL ' + m));
console.log(fails.length ? `CHECKER FAIL (${fails.length})` : 'CHECKER PASS'); process.exit(fails.length ? 1 : 0);
