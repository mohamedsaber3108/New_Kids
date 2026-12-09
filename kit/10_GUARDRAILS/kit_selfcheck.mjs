// Kit self-check: validates 09_DATA samples against skills.json, the activity catalog and situation graph rules.
// Usage (from the kit root): node 10_GUARDRAILS/kit_selfcheck.mjs .
import { readFileSync, readdirSync } from 'node:fs';
const K = process.argv[2];
const skills = new Set(JSON.parse(readFileSync(`${K}/03_CURRICULUM/skills.json`, 'utf8')).skills.map(s => s.id));
const cat = readFileSync(`${K}/04_MISSION_ENGINE/02_activity_catalog.md`, 'utf8');
const types = new Set([...cat.matchAll(/^\| `([a-z_]+)` \|/gm)].map(m => m[1]));
const errs = [];
const m = JSON.parse(readFileSync(`${K}/09_DATA/sample_missions.json`, 'utf8'));
for (const { mission: x, keys } of m.items) {
  for (const f of ['id','version','domain','level','band','kind','skill_ids','objective','title','steps','provenance','review']) if (!(f in x)) errs.push(`${x.id} missing ${f}`);
  const band = x.level <= 6 ? 'A' : x.level <= 12 ? 'B' : x.level <= 18 ? 'C' : 'D';
  if (band !== x.band) errs.push(`${x.id} band mismatch`);
  x.skill_ids.forEach(s => { if (!skills.has(s)) errs.push(`${x.id} unknown skill ${s}`); });
  x.steps.forEach((st, i) => {
    if (!types.has(st.activity.type)) errs.push(`${x.id} step ${i} unknown type ${st.activity.type}`);
    const p = JSON.stringify(st.activity.payload || {});
    if (/"answer"|"correct"|"solution"/.test(p)) errs.push(`${x.id} step ${i} answer in payload`);
    if (st.activity.answer_key_ref && !keys[st.activity.answer_key_ref]) errs.push(`${x.id} missing key ${st.activity.answer_key_ref}`);
  });
}
const s = JSON.parse(readFileSync(`${K}/09_DATA/situations_sample.json`, 'utf8'));
for (const x of s.items) {
  x.skill_ids.forEach(id => { if (!skills.has(id)) errs.push(`${x.id} unknown skill ${id}`); });
  const seen = new Set(); const q = [x.start];
  while (q.length) { const n = q.shift(); if (seen.has(n)) continue; seen.add(n);
    if (x.endings[n]) continue; const node = x.nodes[n]; if (!node) { errs.push(`${x.id} dangling ${n}`); continue; }
    if (!node.choices.some(c => c.reasons.some(r => r.quality === "strong"))) errs.push(`${x.id} ${n} no strong choice`); node.choices.forEach((c, i) => { const strong = c.reasons.filter(r => r.quality === 'strong').length; if (strong > 1) errs.push(`${x.id} ${n}#${i} strong=${strong}`); q.push(c.next); }); }
  Object.keys(x.nodes).forEach(n => { if (!seen.has(n)) errs.push(`${x.id} unreachable ${n}`); });
}
const gq = JSON.parse(readFileSync(`${K}/09_DATA/grand_quests.json`, 'utf8'));
const doms = new Set(['ai','code','eng','ent','ct','math','life']);
gq.items.forEach(q => q.domains.forEach(d => { if (!doms.has(d)) errs.push(`${q.id} bad domain ${d}`); }));
const specDir = `${K}/03_CURRICULUM/specs`; let specN = 0; const specIds = new Set();
for (const f of ['missions', 'projects', 'situations', 'simulations']) for (const l of readFileSync(`${specDir}/${f}.jsonl`, 'utf8').trim().split('\n')) {
  const x = JSON.parse(l); specN++; if (specIds.has(x.spec_id)) errs.push(`dup spec ${x.spec_id}`); specIds.add(x.spec_id);
  (x.skill_ids || [x.skill_id]).forEach(id => { if (!skills.has(id)) errs.push(`${x.spec_id} unknown skill ${id}`); });
  if (x.activities) [x.activities.primary, x.activities.secondary].filter(Boolean).forEach(t => { if (!types.has(t)) errs.push(`${x.spec_id} unknown type ${t}`); });
  if (x.activity && !types.has(x.activity)) errs.push(`${x.spec_id} unknown type ${x.activity}`);
}
// v4.0: blueprint layer must exist and be consistent
{ const need = ['09_DATA/layout_archetypes.json', '09_DATA/design_tokens.json', '09_DATA/style_guide.json', '09_DATA/copy_lexicon.json', '09_DATA/names.json', '06_ENGINES/engine_registry.json', '12_EXECUTION/task_index.json', '10_GUARDRAILS/v4_amendments.md', '10_GUARDRAILS/kiro_checker.mjs'];
  for (const f of need) { try { readFileSync(`${K}/${f}`); } catch { errs.push(`missing ${f} (run node 12_BLUEPRINT/build_blueprint.mjs)`); } }
  try { const la = JSON.parse(readFileSync(`${K}/09_DATA/layout_archetypes.json`, 'utf8')); for (const t of types) { if (!la.type_to_archetype[t]) errs.push(`type ${t} has no archetype`); try { readFileSync(`${K}/04_MISSION_ENGINE/schemas/payload/${t}.schema.json`); } catch { errs.push(`no payload schema for ${t}`); } } } catch {}
  for (const f of ['missions']) for (const l of readFileSync(`${specDir}/${f}.jsonl`, 'utf8').trim().split('\n')) { const x = JSON.parse(l); if (x.generator && x.generator.kind === 'TEMPLATE_FAMILY') { try { readFileSync(`${K}/05_CONTENT_FACTORY/templates/${x.generator.template}.json`); } catch { errs.push(`${x.spec_id} template ${x.generator.template} missing`); } } }
  try { const bm = JSON.parse(readFileSync(`${K}/09_DATA/characters/_band_matrix.json`, 'utf8')).crew; for (const f of ['missions', 'projects', 'situations', 'simulations']) for (const l of readFileSync(`${specDir}/${f}.jsonl`, 'utf8').trim().split('\n')) { const x = JSON.parse(l); for (const c of [x.companion && x.companion.host, x.companion && x.companion.co]) if (c && (!bm[c] || bm[c][x.band] === 'none')) errs.push(`${x.spec_id} ${c} not allowed in band ${x.band}`); } } catch (e) { errs.push('band matrix check failed ' + e.message); }
  try { const ti = JSON.parse(readFileSync(`${K}/12_EXECUTION/task_index.json`, 'utf8')); if (ti.count !== 76) errs.push(`tasks ${ti.count} != 76`); } catch {}
}
// v5.0: knowledge cards (G1), briefs (G2), evidence rules (G3), voices (G5), avatars (G9), UI gate (G7)
{ const skillIds = JSON.parse(readFileSync(`${K}/03_CURRICULUM/skills.json`, 'utf8')).skills.map((s) => s.id); const seen = new Set();
  const req = JSON.parse(readFileSync(`${K}/03_CURRICULUM/knowledge/knowledge_card.schema.json`, 'utf8')).properties.cards.items.required;
  for (const d of ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life']) { try { const k = JSON.parse(readFileSync(`${K}/03_CURRICULUM/knowledge/${d}.json`, 'utf8'));
    for (const c of k.cards) { seen.add(c.skill_id); for (const r of req) if (c[r] === undefined) errs.push(`card ${c.skill_id} missing ${r}`); if (/[٠-٩]/.test(JSON.stringify(c))) errs.push(`card ${c.skill_id} has Arabic-Indic digits`); } } catch (e) { errs.push(`knowledge/${d}.json: ${e.message}`); } }
  for (const s of skillIds) if (!seen.has(s)) errs.push(`no knowledge card for ${s}`);
  try { const n = readFileSync(`${K}/03_CURRICULUM/briefs/briefs.jsonl`, 'utf8').trim().split('\n').length; if (n !== specN) errs.push(`briefs ${n} != specs ${specN} (run node 03_CURRICULUM/build_briefs.mjs)`); } catch { errs.push('briefs missing (run node 03_CURRICULUM/build_briefs.mjs)'); }
  for (const f of ['03_CURRICULUM/evidence/mission_design_rules.json', '09_DATA/voice_casting.json', '09_DATA/avatars/avatar_tokens.json']) { try { JSON.parse(readFileSync(`${K}/${f}`, 'utf8')); } catch (e) { errs.push(`${f}: ${e.message}`); } }
  for (const f of ['13_DOCS/ui/ui_quality_gate.md', '13_DOCS/ui/page_patterns.md', '12_EXECUTION/ui_tasks.md', '04_MISSION_ENGINE/08_character_voices.md', '09_DATA/avatars/avatar_design_system.md', '14_CONTRACTS/avatar.d.ts']) { try { readFileSync(`${K}/${f}`); } catch { errs.push(`missing ${f}`); } }
  try { const ch = readdirSync(`${K}/09_DATA/characters`).filter((f) => !f.startsWith('_')).map((f) => f.replace('.json', '')); for (const c of ch) { try { readFileSync(`${K}/09_DATA/avatars/characters/${c}.avatar.json`); } catch { errs.push(`no avatar spec for ${c}`); } } } catch {}
}
console.log('types', types.size, 'specs', specN, 'errors', errs.length); errs.forEach(e => console.log(' -', e));
