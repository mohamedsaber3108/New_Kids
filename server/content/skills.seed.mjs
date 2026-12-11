// T003 (P-03): the skill map foundation for the five pillars (AI, coding, English, entrepreneurship,
// critical thinking), per band. The 360 skills come from the kit's skills.json, which is copied byte for byte
// into shared/data/skills.json by scripts/sync-kit-data.mjs (never retyped here). T004 adds the other
// domains (math, life), the levels table and the coverage view.
import {readFileSync} from 'node:fs';

const file = JSON.parse(readFileSync(new URL('../../shared/data/skills.json', import.meta.url), 'utf8'));
const map = JSON.parse(readFileSync(new URL('./skills.map.json', import.meta.url), 'utf8'));

export const PILLAR_DOMAINS = Object.freeze(['ai', 'code', 'eng', 'ent', 'ct']);
// The skill domain of the kit and the world id the app already uses for that pillar.
export const DOMAIN_WORLD = Object.freeze({ai: 'ai', code: 'coding', eng: 'english', ent: 'creativity', ct: 'thinking'});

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
 * Nothing is ever deleted here (a skill that learners have evidence for must stay).
 */
export function seedSkills(db) {
  const upsert = db.prepare(`INSERT INTO skills(id,pillar,world,name_ar,name_en,bands,level,framework_ref,bkt_params,version)
    VALUES(?,?,?,?,?,?,?,?,NULL,1)
    ON CONFLICT(id) DO UPDATE SET pillar=excluded.pillar,world=excluded.world,name_ar=excluded.name_ar,name_en=excluded.name_en,bands=excluded.bands,level=excluded.level,framework_ref=excluded.framework_ref`);
  const link = db.prepare('INSERT OR IGNORE INTO skill_prerequisites(skill_id,requires_id) VALUES(?,?)');
  db.exec('BEGIN');
  try {
    for (const s of SKILLS) upsert.run(s.id, s.pillar, s.world, s.nameAr, s.nameEn, JSON.stringify([s.band]), s.level, s.frameworkRef);
    for (const s of SKILLS) for (const req of s.prerequisites) link.run(s.id, req);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return SKILLS.length;
}
