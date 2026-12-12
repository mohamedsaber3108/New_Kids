// T004 (P-32): the curriculum levels and the production coverage view.
//   GET /api/curriculum/levels?domain=             LEARNER (own progress), GUARDIAN (?learnerId= of a linked child), ADMIN (no child)
//   GET /api/admin/curriculum/coverage             ADMIN: per level, what is authored against the target
// Progress is counts only: how many of the level's skills the child has worked on (see routes/skills.mjs).
import {readFileSync} from 'node:fs';
import {PILLAR_DOMAINS} from '../content/pillars.mjs';
import {LEVELS, WORLDS} from '../content/curriculum/levels.mjs';
import {skillEvidence} from './skills.mjs';

const legacy = JSON.parse(readFileSync(new URL('../content/curriculum/legacy-map.json', import.meta.url), 'utf8')).items;

// What each kind of existing content counts as. Age challenges come from templates, not from authors, so they are
// counted apart and never added to the authored missions.
const KIND_OF = key => {
  const kind = key.split(':')[0];
  if (kind === 'simulation') return 'simulations';
  if (kind === 'age') return 'ageChallenges';
  return 'missions'; // mission, coding, english, ai, thinking, story, activity
};

const ITEMS_BY_LEVEL = new Map();
for (const [key, item] of Object.entries(legacy)) {
  if (!ITEMS_BY_LEVEL.has(item.level)) ITEMS_BY_LEVEL.set(item.level, {missions: 0, simulations: 0, ageChallenges: 0});
  ITEMS_BY_LEVEL.get(item.level)[KIND_OF(key)] += 1;
}

const generatorIds = text => [...new Set(text.match(/gen\.[a-z0-9_.*]+/g) || [])];

function progressOf(db, learnerId) {
  if (!learnerId) return null;
  const worked = skillEvidence(db, learnerId);
  return level => {
    const touched = level.skillIds.filter(id => worked.has(id)).length;
    return {skillsTotal: level.skillIds.length, skillsLearning: touched};
  };
}

export function levelsView(db, {domain = null, learnerId = null} = {}) {
  const progress = progressOf(db, learnerId);
  const retired = new Set(db.prepare('SELECT id FROM levels WHERE retired_at IS NOT NULL').all().map(r => r.id));
  const levels = LEVELS.filter(l => (!domain || l.domain === domain) && !retired.has(l.id)).map(l => ({
    id: l.id, domain: l.domain, level: l.level, band: l.band, titleAr: l.titleAr, titleEn: l.titleEn, world: l.world, skillIds: l.skillIds,
    ...(progress ? {progress: progress(l)} : {}),
  }));
  return {levels, worlds: WORLDS, progressSource: progress ? 'events' : null};
}

export function coverageView() {
  const rows = LEVELS.map(l => {
    const have = ITEMS_BY_LEVEL.get(l.id) || {missions: 0, simulations: 0, ageChallenges: 0};
    return {
      id: l.id, domain: l.domain, level: l.level, band: l.band, titleEn: l.titleEn, world: l.world, wave: l.productionWave,
      target: {coreMissions: l.coreMissions, projects: l.projects, situations: l.situations, simulations: l.simulations},
      authored: {missions: have.missions, projects: 0, situations: 0, simulations: have.simulations},
      ageChallenges: have.ageChallenges,
      missionsMissing: Math.max(0, l.coreMissions - have.missions),
      generators: generatorIds(l.generators).map(id => ({id, available: false})),
    };
  });
  const sum = pick => rows.reduce((n, r) => n + pick(r), 0);
  return {
    rows,
    totals: {
      levels: rows.length,
      targetCoreMissions: sum(r => r.target.coreMissions), authoredMissions: sum(r => r.authored.missions),
      targetSimulations: sum(r => r.target.simulations), authoredSimulations: sum(r => r.authored.simulations),
      ageChallenges: sum(r => r.ageChallenges),
      levelsWithNoAuthoredMission: rows.filter(r => r.authored.missions === 0).length,
    },
    note: 'Authored counts are the existing hand-written content mapped to levels (see docs/execution/plans/T004.md). Projects and situations are not counted yet. Age challenges are template generated and are listed apart. No generator exists yet, so every generator shows available: false.',
  };
}

/** Returns true when the request was handled. */
export async function handleCurriculumRoutes(h) {
  const {db, s, method, p, url, res, json, fail, requireRole, linked} = h;
  if (method === 'GET' && p === '/api/curriculum/levels') {
    if (!requireRole(res, s, ['LEARNER', 'GUARDIAN', 'ADMIN'])) return true;
    const domain = url.searchParams.get('domain');
    if (domain !== null && !PILLAR_DOMAINS.includes(domain)) return fail(res, 400, 'invalid_domain'), true;
    const asked = url.searchParams.get('learnerId');
    if (s.learner_id) {
      if (asked && asked !== s.learner_id) return fail(res, 403, 'learner_not_linked'), true;
      return json(res, 200, levelsView(db, {domain, learnerId: s.learner_id})), true;
    }
    if (s.role === 'GUARDIAN') {
      if (!asked) return fail(res, 400, 'learner_required'), true;
      if (!linked(res, s, asked)) return true;
      return json(res, 200, levelsView(db, {domain, learnerId: asked})), true;
    }
    return json(res, 200, levelsView(db, {domain})), true;
  }
  if (method === 'GET' && p === '/api/admin/curriculum/coverage') {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    return json(res, 200, coverageView()), true;
  }
  return false;
}
