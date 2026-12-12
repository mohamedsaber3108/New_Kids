// T003 (P-03) and T004 (P-32): the skill map for the seven domains (AI, coding, English, entrepreneurship,
// critical thinking, math, life), per band. The 504 skills come from the kit's skills.json, which is copied byte for
// byte into shared/data/skills.json by scripts/sync-kit-data.mjs (never retyped here). T003 seeded the first five
// domains; T004 adds math and life, the levels table and the coverage view.
import {readFileSync} from 'node:fs';
import {PILLAR_DOMAINS, DOMAIN_WORLD} from './pillars.mjs';

export {PILLAR_DOMAINS, DOMAIN_WORLD};

function readJson(url, how) {
  try { return JSON.parse(readFileSync(url, 'utf8')); } catch (err) { throw new Error(`${how}: ${err.message}`); }
}
const file = readJson(new URL('../../shared/data/skills.json', import.meta.url), 'skills file missing or broken (run node scripts/sync-kit-data.mjs)');
const map = readJson(new URL('./skills.map.json', import.meta.url), 'skills map missing or broken (run node scripts/build-skill-map.mjs)');

export const SKILLS = Object.freeze(file.skills
  .filter(s => PILLAR_DOMAINS.includes(s.domain))
  .map(s => Object.freeze({
    id: s.id, pillar: s.domain, world: DOMAIN_WORLD[s.domain], band: s.band, level: s.level,
    nameAr: s.name_ar, nameEn: s.name_en, frameworkRef: s.framework_ref, prerequisites: Object.freeze([...s.prerequisites]),
  })));
export const SKILL_IDS = new Set(SKILLS.map(s => s.id));

/** Skill ids for a content item key such as 'mission:coding-square' or 'age:age-9-coding-3'. Empty list when unknown. */
export function skillsForKey(key) {
  return map.items[key] ? [...map.items[key]] : [];
}

/** The item key of an activity the child just did, from its kind and payload (fields are already validated by the scorer). */
export function activityItemKey(kind, payload) {
  const p = payload || {};
  switch (kind) {
    case 'AGE_CHALLENGE': return 'age:' + p.id;
    case 'ENGLISH_SKILL': return `english:${p.track}:${p.level}`;
    case 'AI_TOPIC': return `ai:${p.topic}:${p.level}`;
    case 'CODE_CHALLENGE': return 'coding:' + p.challengeId;
    case 'THINKING_CASE': return 'thinking:' + p.caseId;
    case 'STORY_PATH': return 'story:' + p.id;
    case 'SIMULATION_CASE': return 'simulation:' + p.id;
    default: return 'activity:' + kind;
  }
}

/** The item key of a hint, from the hint source and item id. */
export function hintItemKey(source, itemId) {
  if (source === 'MISSION') return 'mission:' + itemId;
  if (source === 'AGE_CHALLENGE') return 'age:' + itemId;
  if (source === 'CODE_CHALLENGE') return 'coding:' + itemId;
  return '';
}

/**
 * Write the skills and their prerequisites. Safe to run on every boot: the same file gives the same rows.
 * A skill is never deleted here (a skill that learners have evidence for must stay): one the file no longer has
 * is marked retired, and it comes back if the file has it again. The links between seeded skills follow the file
 * exactly: a link the file no longer has is removed, because it is derived data.
 */
export function seedSkills(db) {
  const upsert = db.prepare(`INSERT INTO skills(id,pillar,world,name_ar,name_en,bands,level,framework_ref,bkt_params,version)
    VALUES(?,?,?,?,?,?,?,?,NULL,1)
    ON CONFLICT(id) DO UPDATE SET pillar=excluded.pillar,world=excluded.world,name_ar=excluded.name_ar,name_en=excluded.name_en,bands=excluded.bands,level=excluded.level,framework_ref=excluded.framework_ref,retired_at=NULL`);
  const link = db.prepare('INSERT OR IGNORE INTO skill_prerequisites(skill_id,requires_id) VALUES(?,?)');
  const existing = db.prepare('SELECT requires_id FROM skill_prerequisites WHERE skill_id=?');
  const unlink = db.prepare('DELETE FROM skill_prerequisites WHERE skill_id=? AND requires_id=?');
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const s of SKILLS) upsert.run(s.id, s.pillar, s.world, s.nameAr, s.nameEn, JSON.stringify([s.band]), s.level, s.frameworkRef);
    const retire = db.prepare('UPDATE skills SET retired_at=? WHERE id=? AND retired_at IS NULL');
    const now = new Date().toISOString();
    for (const row of db.prepare('SELECT id FROM skills WHERE retired_at IS NULL').all()) if (!SKILL_IDS.has(row.id)) retire.run(now, row.id);
    for (const s of SKILLS) {
      for (const req of s.prerequisites) link.run(s.id, req);
      for (const row of existing.all(s.id)) if (!s.prerequisites.includes(row.requires_id)) unlink.run(s.id, row.requires_id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return SKILLS.length;
}
