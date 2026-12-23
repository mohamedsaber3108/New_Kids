// T004 (P-32): the curriculum levels and the production coverage view.
//   GET /api/curriculum/levels?domain=             LEARNER (own progress), GUARDIAN (?learnerId= of a linked child), ADMIN (no child)
//   GET /api/admin/curriculum/coverage             ADMIN: per level, what is authored against the target
// Progress is counts only: how many of the level's skills the child has worked on (see routes/skills.mjs).
import {readFileSync} from 'node:fs';
import {PILLAR_DOMAINS} from '../content/pillars.mjs';
import {LEVELS, WORLDS} from '../content/curriculum/levels.mjs';
import {skillEvidence} from './skills.mjs';
import {masteryRecords} from '../engines/mastery-store.mjs';
import {catalogSummary, catalogLevel, catalogList, catalogOrphans, isDomain, STATUSES, LEVELS_PER_DOMAIN} from '../content/curriculum/catalog.mjs';
import {entryLevelFor, levelPath, runPlacement, startPlacement} from '../engines/level-path.mjs';
import {getPresentation} from './band.mjs';
import {BAND_LETTER} from '../../src/presentation.js';
import {questionsForDomain} from '../../src/placement.js';

const letterOf = band => BAND_LETTER[band] || band || null;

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

/** T013: one position row per domain for a child. */
export function levelPositions(db, learnerId) {
  if (!learnerId) return {};
  const out = {};
  for (const r of db.prepare('SELECT domain,current_level,placed_at FROM learner_level_position WHERE learner_id=?').all(learnerId)) {
    out[r.domain] = {currentLevel: r.current_level, placedAt: r.placed_at};
  }
  return out;
}

function levelNodes(db, learnerId, band, domain = null) {
  const records = masteryRecords(db, learnerId);
  const skillStates = Object.fromEntries(Object.entries(records).map(([id, r]) => [id, r.state]));
  const names = Object.fromEntries(db.prepare('SELECT id,name_ar,name_en FROM skills').all().map(s => [s.id, {nameAr: s.name_ar, nameEn: s.name_en}]));
  const positions = levelPositions(db, learnerId);
  const retired = new Set(db.prepare('SELECT id FROM levels WHERE retired_at IS NOT NULL').all().map(r => r.id));
  const byDomain = new Map();
  for (const l of LEVELS) {
    if (retired.has(l.id) || (domain && l.domain !== domain)) continue;
    if (!byDomain.has(l.domain)) byDomain.set(l.domain, []);
    byDomain.get(l.domain).push(l);
  }
  const out = {};
  for (const [dom, rows] of byDomain) {
    const entry = band ? entryLevelFor(LEVELS, dom, band) : null;
    if (!entry) continue;
    const path = levelPath({levels: rows, position: positions[dom] ? {current_level: positions[dom].currentLevel} : null, entryLevel: entry, skillStates});
    for (const n of path.nodes) out[n.id] = {nodeState: n.state, skills: n.skills.map(s => ({...s, ...(names[s.id] || {})}))};
  }
  return {nodes: out, positions};
}

export function levelsView(db, {domain = null, learnerId = null, band = null, includePath = false} = {}) {
  const progress = progressOf(db, learnerId);
  const path = learnerId && includePath ? levelNodes(db, learnerId, band, domain) : null;
  const retired = new Set(db.prepare('SELECT id FROM levels WHERE retired_at IS NOT NULL').all().map(r => r.id));
  const levels = LEVELS.filter(l => (!domain || l.domain === domain) && !retired.has(l.id) && (!path || path.nodes[l.id])).map(l => ({
    id: l.id, domain: l.domain, level: l.level, band: l.band, titleAr: l.titleAr, titleEn: l.titleEn, world: l.world, skillIds: l.skillIds,
    ...(progress ? {progress: progress(l)} : {}),
    ...(path ? {nodeState: path.nodes[l.id].nodeState, skills: path.nodes[l.id].skills} : {}),
  }));
  return {levels, worlds: WORLDS, progressSource: progress ? 'events' : null, ...(path ? {positions: path.positions} : {})};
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
  const {db, s, method, p, url, res, json, fail, requireRole, linked, body, now, req, limited, clientIp} = h;

  // T013 (P-33): place this child on one domain's path. Answers are correctness only (the client runs the
  // existing placement items); the server owns the entry level, the ±3 span and the stored position.
  if (method === 'POST' && p === '/api/placement/domain') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const b = await body(req);
    if (!b || typeof b !== 'object' || !PILLAR_DOMAINS.includes(b.domain)) return fail(res, 400, 'invalid_domain'), true;
    const questions = questionsForDomain(b.domain);
    if (!questions.length) return fail(res, 400, 'placement_unavailable'), true;
    if (!Array.isArray(b.answers) || b.answers.length !== questions.length || b.answers.some((a, i) => !Number.isInteger(a) || a < 0 || a >= questions[i].optionsEn.length)) return fail(res, 400, 'invalid_answers'), true;
    if (limited('placement-domain:' + s.learner_id + ':' + b.domain, 5)) return fail(res, 429, 'rate_limited'), true;
    const presentation = getPresentation(db, s.learner_id);
    if (!presentation?.band) return fail(res, 400, 'band_unknown'), true;
    const band = letterOf(presentation.band);
    const entry = entryLevelFor(LEVELS, b.domain, band);
    if (!entry) return fail(res, 400, 'placement_unavailable'), true;
    const correctness = questions.map((q, i) => b.answers[i] === q.answer);
    const result = runPlacement(startPlacement({domain: b.domain, entryLevel: entry}), correctness);
    // A later check can raise the starting point but never takes away levels the child already reached.
    const previous = db.prepare('SELECT current_level FROM learner_level_position WHERE learner_id=? AND domain=?').get(s.learner_id, b.domain);
    const currentLevel = Math.max(result.level, previous?.current_level || 0);
    db.prepare(`INSERT INTO learner_level_position(learner_id,domain,current_level,placed_at) VALUES(?,?,?,?)
      ON CONFLICT(learner_id,domain) DO UPDATE SET current_level=excluded.current_level,placed_at=excluded.placed_at`)
      .run(s.learner_id, b.domain, currentLevel, now());
    return json(res, 201, {domain: b.domain, entryLevel: entry, currentLevel, asked: result.asked, correct: result.correct, band}), true;
  }

  // T013: the guardian's read-only view of a linked child's positions.
  const positionsRoute = p.match(/^\/api\/guardians\/learners\/([^/]+)\/level-positions$/);
  if (method === 'GET' && positionsRoute) {
    if (!requireRole(res, s, ['GUARDIAN'])) return true;
    const learnerId = positionsRoute[1];
    if (!linked(res, s, learnerId)) return true;
    const presentation = getPresentation(db, learnerId);
    return json(res, 200, {learnerId, band: letterOf(presentation?.band), positions: levelPositions(db, learnerId)}), true;
  }

  // VP-10: every mission brief is visible to everyone. No sign-in; titles, objectives, status only (never an answer, a card or a hint).
  if (method === 'GET' && (p === '/api/curriculum/catalog' || p.startsWith('/api/curriculum/catalog/'))) {
    const who = typeof clientIp === 'function' ? clientIp(req) : (req?.socket?.remoteAddress || 'x');
    if (limited((p === '/api/curriculum/catalog' ? 'catalog-sum:' : 'catalog-lvl:') + who, 240)) return fail(res, 429, 'rate_limited'), true;
    const cache = {'Cache-Control': 'public, max-age=60'};   // the briefs change only when the file or a status changes
    if (p === '/api/curriculum/catalog') return json(res, 200, catalogSummary(db), cache), true;
    const m = p.match(/^\/api\/curriculum\/catalog\/([a-z]{2,4})\/(\d{1,2})$/);
    if (!m || !isDomain(m[1])) return fail(res, 404, 'not_found'), true;
    const level = Number(m[2]);
    if (level < 1 || level > LEVELS_PER_DOMAIN) return fail(res, 404, 'not_found'), true;
    const missions = catalogLevel(db, m[1], level);
    // VP-8: the skills of the level, by name, so the public page can say what a child learns here (names only: no card, no key)
    const ids = [...new Set(missions.flatMap(x => Array.isArray(x.skills) ? x.skills : []))].filter(id => /^[a-z]+\.L\d\d\.s\d$/.test(id)).sort();
    const rows = ids.length ? db.prepare(`SELECT id,name_ar,name_en FROM skills WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY id`).all(...ids) : [];
    return json(res, 200, {domain: m[1], level, missions, skills: rows.map(r => ({id: r.id, nameAr: r.name_ar, nameEn: r.name_en}))}, cache), true;
  }
  if (method === 'GET' && p === '/api/admin/curriculum/catalog') {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const q = k => url.searchParams.get(k);
    const status = q('status'), domain = q('domain'), band = q('band'), level = q('level') === null ? null : Number(q('level'));
    if ((status && !STATUSES.includes(status)) || (domain && !isDomain(domain)) || (band && !['A', 'B', 'C', 'D'].includes(band)) || (level !== null && !(Number.isInteger(level) && level >= 1 && level <= LEVELS_PER_DOMAIN))) return fail(res, 400, 'invalid_filter'), true;
    const num = (k, d) => { const n = Number(q(k)); return Number.isFinite(n) && q(k) !== null ? Math.trunc(n) : d; };
    return json(res, 200, {summary: {...catalogSummary(db), orphans: catalogOrphans(db)}, missions: catalogList(db, {status, domain, level, band, limit: num('limit', 100), offset: num('offset', 0), staff: true})}), true;
  }
  if (method === 'GET' && p === '/api/curriculum/levels') {
    if (!requireRole(res, s, ['LEARNER', 'GUARDIAN', 'ADMIN'])) return true;
    const domains = url.searchParams.getAll('domain'), askedAll = url.searchParams.getAll('learnerId');
    if (domains.length > 1 || askedAll.length > 1) return fail(res, 400, 'repeated_parameter'), true;
    const domain = domains.length ? domains[0] : null;
    if (domain !== null && !PILLAR_DOMAINS.includes(domain)) return fail(res, 400, 'invalid_domain'), true;
    const pathFlag = url.searchParams.get('path');
    if (pathFlag !== null && !['0', '1'].includes(pathFlag)) return fail(res, 400, 'invalid_path'), true;
    const includePath = pathFlag === '1';
    const asked = askedAll.length ? askedAll[0] : null;
    if (s.learner_id) {
      if (asked && asked !== s.learner_id) return fail(res, 403, 'learner_not_linked'), true;
      const band = letterOf(getPresentation(db, s.learner_id)?.band);
      if (includePath && !band) return fail(res, 400, 'band_unknown'), true;
      return json(res, 200, levelsView(db, {domain, learnerId: s.learner_id, band, includePath})), true;
    }
    if (s.role === 'GUARDIAN') {
      if (!asked) return fail(res, 400, 'learner_required'), true;
      if (!linked(res, s, asked)) return true;
      const band = letterOf(getPresentation(db, asked)?.band);
      if (includePath && !band) return fail(res, 400, 'band_unknown'), true;
      return json(res, 200, levelsView(db, {domain, learnerId: asked, band, includePath})), true;
    }
    return json(res, 200, levelsView(db, {domain})), true;
  }
  if (method === 'GET' && p === '/api/admin/curriculum/coverage') {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    return json(res, 200, coverageView()), true;
  }
  return false;
}
