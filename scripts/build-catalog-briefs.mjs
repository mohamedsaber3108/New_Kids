#!/usr/bin/env node
// VP-10 step 1: the 2,688 mission briefs of the kit (168 levels x 16) as one small file the server can read at boot.
// Source: kit/03_CURRICULUM/briefs/briefs.jsonl (objective, band, skills) and kit/03_CURRICULUM/specs/*.jsonl (skill names, activity types).
// Output: server/content/curriculum/catalog.json. Run `node scripts/build-catalog-briefs.mjs` to write it, or with --check to compare (the test does this).
// Only what a child or parent may see is copied: titles, the band, the skills and the primary activity type. The objective text is NOT copied: in a brief it is the
// key sentence of the lesson (learn) or the mastery evidence (practice), which a child must not read before playing. Knowledge cards, answer material,
// misconceptions and factory acceptance rules stay in the kit.
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {DOMAIN_WORLD} from '../server/content/pillars.mjs';

const root = new URL('../', import.meta.url);
const jsonl = rel => readFileSync(new URL(rel, root), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const OUT = new URL('server/content/curriculum/catalog.json', root);

export const SLOT_ORDER = ['learn', 'practice', 'apply', 'challenge', 'level_project', 'situation', 'simulation'];
const SLOT_AR = {learn: 'تعلّم', practice: 'تدريب', apply: 'تطبيق', challenge: 'تحدٍّ', level_project: 'مشروع المستوى', situation: 'موقف', simulation: 'محاكاة'};
const SLOT_EN = {learn: 'Learn', practice: 'Practice', apply: 'Apply', challenge: 'Challenge', level_project: 'Level project', situation: 'Situation', simulation: 'Simulation'};

export function buildCatalog() {
  const briefs = jsonl('kit/03_CURRICULUM/briefs/briefs.jsonl');
  const missions = new Map(jsonl('kit/03_CURRICULUM/specs/missions.jsonl').map(s => [s.spec_id, s]));
  const others = new Map([...jsonl('kit/03_CURRICULUM/specs/projects.jsonl'), ...jsonl('kit/03_CURRICULUM/specs/situations.jsonl'), ...jsonl('kit/03_CURRICULUM/specs/simulations.jsonl')].map(s => [s.spec_id, s]));
  const skillNames = new Map([...missions.values()].map(s => [s.skill_id, {ar: s.skill_ar, en: s.skill_en}]));
  const entries = briefs.map(b => {
    const spec = missions.get(b.spec_id) || others.get(b.spec_id);
    if (!spec) throw new Error('no spec for ' + b.spec_id);
    const first = skillNames.get((b.skills || [])[0]) || {ar: '', en: ''};
    const core = b.kind === 'core_mission';
    const goalOk = b.kind === 'level_project' || b.kind === 'situation';   // their goal is a readable phrase; a simulation's is a code name
    const titleEn = core ? spec.skill_en : (SLOT_EN[b.slot] + ': ' + (goalOk && typeof b.goal === 'string' && b.goal ? b.goal : first.en));
    const titleAr = core ? spec.skill_ar : (SLOT_AR[b.slot] + ': ' + first.ar);
    return {
      id: b.spec_id, kind: b.kind, slot: b.slot, domain: b.domain, world: DOMAIN_WORLD[b.domain], level: b.level, band: b.band,
      skills: b.skills, titleAr, titleEn,
      activity: core ? (spec.activities?.primary || null) : (spec.activity?.type || spec.activity || b.kind),
    };
  });
  // a stable order: domain, level, slot order, then the id
  const rank = Object.fromEntries(SLOT_ORDER.map((s, i) => [s, i]));
  // inside a level: each skill in turn (learn, practice, apply, challenge), then the level project, the situations and the simulation
  const core = e => (e.kind === 'core_mission' ? 0 : 1);
  entries.sort((a, c) => a.domain.localeCompare(c.domain) || a.level - c.level || core(a) - core(c) || (core(a) === 0 ? a.skills[0].localeCompare(c.skills[0]) : 0) || rank[a.slot] - rank[c.slot] || a.id.localeCompare(c.id));
  const seq = new Map();
  for (const e of entries) { const k = e.domain + e.level; seq.set(k, (seq.get(k) || 0) + 1); e.seq = seq.get(k); }
  return {version: 1, source: 'kit/03_CURRICULUM/briefs/briefs.jsonl (brief@5.0)', note: 'Built by scripts/build-catalog-briefs.mjs. Do not edit by hand.', count: entries.length, items: entries};
}

const text = o => JSON.stringify(o) + '\n';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const built = text(buildCatalog());
  if (process.argv.includes('--check')) {
    let have = ''; try { have = readFileSync(OUT, 'utf8'); } catch { /* missing */ }
    if (have !== built) { console.error('catalog.json is out of date: run node scripts/build-catalog-briefs.mjs'); process.exit(1); }
    console.log('catalog.json is up to date');
  } else { writeFileSync(OUT, built); console.log('wrote', OUT.pathname, buildCatalog().count, 'entries'); }
}
