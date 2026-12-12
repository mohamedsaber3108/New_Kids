// T004 (P-32): the curriculum levels and the production coverage view.
//   GET /api/curriculum/levels?domain=             LEARNER (own progress), GUARDIAN (?learnerId= of a linked child), ADMIN (no child)
//   GET /api/admin/curriculum/coverage             ADMIN: per level, what is authored against the target
// Progress is counts only: how many of the level's skills the child has worked on (see routes/skills.mjs).
import {readFileSync} from 'node:fs';
import {PILLAR_DOMAINS} from '../content/pillars.mjs';
import {LEVELS, WORLDS} from '../content/curriculum/levels.mjs';
import {skillEvidence} from './skills.mjs';

let legacy;
try { legacy = JSON.parse(readFileSync(new URL('../content/curriculum/legacy-map.json', import.meta.url), 'utf8')).items; } catch (err) { throw new Error('legacy map missing or broken (run node scripts/build-skill-map.mjs): ' + err.message); }

// What each kind of existing content counts as. Age challenges come from templates, not from authors, and the four
// fixed activity kinds are not lessons, so both are counted apart and never added to the authored missions.
// `missions` here means hand-written lesson-sized items: missions, coding challenges, English and AI lessons, thinking cases, stories.
const KIND_OF = key => {
  const kind = key.split(':')[0];
  if (kind === 'simulation') return 'simulations';
  if (kind === 'age') return 'ageChallenges';
  if (kind === 'activity') return 'activities';
  return 'missions';
};

const ITEMS_BY_LEVEL = new Map();
for (const [key, item] of Object.entries(legacy)) {
  if (!ITEMS_BY_LEVEL.has(item.level)) ITEMS_BY_LEVEL.set(item.level, {missions: 0, simulations: 0, ageChallenges: 0, activities: 0});
  ITEMS_BY_LEVEL.get(item.level)[KIND_OF(key)] += 1;
}

const generatorIds = text => [...new Set((text.match(/gen\.[a-z0-9_.*]+/g) || []).map(id => id.replace(/\.+$/, '')))];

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
    const have = ITEMS_BY_LEVEL.get(l.id) || {missions: 0, simulations: 0, ageChallenges: 0, activities: 0};
    return {
      id: l.id, domain: l.domain, level: l.level, band: l.band, titleEn: l.titleEn, world: l.world, wave: l.productionWave,
      target: {coreMissions: l.coreMissions, projects: l.projects, situations: l.situations, simulations: l.simulations},
      authored: {missions: have.missions, projects: 0, situations: 0, simulations: have.simulations},
      fixedActivities: have.activities,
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
      ageChallenges: sum(r => r.ageChallenges), fixedActivities: sum(r => r.fixedActivities),
      levelsWithNoAuthoredMission: rows.filter(r => r.authored.missions === 0).length,
    },
    note: 'Authored counts are the existing hand-written content mapped to levels (see docs/execution/plans/T004.md). Projects and situations are not counted yet. Age challenges are template generated and the four fixed activity kinds are not lessons, so both are listed apart. No generator exists yet (shortcut: there is no generator registry), so every generator shows available: false.',
  };
}

/** Returns true when the request was handled. */
export async function handleCurriculumRoutes(h) {
  const {db, s, method, p, url, res, json, fail, requireRole, linked} = h;
  if (method === 'GET' && p === '/api/curriculum/levels') {
    if (!requireRole(res, s, ['LEARNER', 'GUARDIAN', 'ADMIN'])) return true;
    const domains = url.searchParams.getAll('domain'), askedAll = url.searchParams.getAll('learnerId');
    if (domains.length > 1 || askedAll.length > 1) return fail(res, 400, 'repeated_parameter'), true;
    const domain = domains.length ? domains[0] : null;
    if (domain !== null && !PILLAR_DOMAINS.includes(domain)) return fail(res, 400, 'invalid_domain'), true;
    const asked = askedAll.length ? askedAll[0] : null;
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
