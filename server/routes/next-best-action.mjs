// T009 (P-06): GET /api/next-best-action (LEARNER). The interest is the world chosen by placement at onboarding
// (no other interest is stored; see the plan). Builds the context from the stores and runs the rules of
// server/engines/next-best-action.mjs; when no rule applies (for example a child with no skill data yet) the old
// recommendNext() of src/engine.js is the fallback. The answer is one offer: it never starts anything.
import {nextBestAction, reasonFor} from '../engines/next-best-action.mjs';
import {BAND_LETTER} from '../engines/review.mjs';
import {masteryRecords} from '../engines/mastery-store.mjs';
import {dueForLearner, dueSkillIds} from '../engines/review-store.mjs';
import {stateOf} from '../engines/mastery-skill.mjs';
import {skillsForKey} from '../content/skills.seed.mjs';
import {missions, worlds} from '../../src/data.js';
import {recommendNext} from '../../src/engine.js';
import {entryLevelFor, startLevel} from '../engines/level-path.mjs';
import {loadedMissions, isV2} from '../engines/activities/runtime.mjs';
import {LEVELS} from '../content/curriculum/levels.mjs';
import {DOMAIN_WORLD} from '../content/pillars.mjs';
import {learningSignals} from '../../src/platform-engines.js';

const RECENT_DAYS = 30;

let published;
/** {world: level}: where this child starts in each of the seven worlds. One rule for the daily plan, the next step and the progress cards. */
export function startLevels(db, learnerId, band) {
  if (!published) { published = {}; for (const m of loadedMissions()) if (isV2(m) && DOMAIN_WORLD[m.domain]) (published[m.domain] ||= new Set()).add(m.level); }
  const placed = new Map(db.prepare('SELECT domain, current_level FROM learner_level_position WHERE learner_id=?').all(learnerId).map(r => [r.domain, r.current_level]));
  const level = new Map(loadedMissions().filter(isV2).map(m => [m.id, m])), touched = {};
  for (const r of db.prepare('SELECT mission_id, MAX(updated_at) AS at FROM mission_step_progress WHERE learner_id=? GROUP BY mission_id ORDER BY at').all(learnerId)) { const m = level.get(r.mission_id); if (m) touched[m.domain] = m.level; }
  return Object.fromEntries(Object.keys(published).map(d => [DOMAIN_WORLD[d], startLevel({
    wanted: placed.get(d) ?? entryLevelFor(LEVELS, d, BAND_LETTER[band] || 'A'), published: [...published[d]], lastTouched: touched[d] ?? null,
  })]));
}

/** Everything the rules need, read from the database and the learner snapshot. */
// The skill graph and the mission-to-skill map are written at boot (T003, T004) and do not change while the server
// runs, so they are read once per database.
const graphs = new WeakMap();
function staticGraph(db) {
  if (graphs.has(db)) return graphs.get(db);
  const skills = new Map();
  for (const s of db.prepare('SELECT id, world, level, retired_at FROM skills ORDER BY id').all()) skills.set(s.id, {world: s.world, level: s.level, retired: !!s.retired_at, prerequisites: []});
  for (const r of db.prepare('SELECT skill_id, requires_id FROM skill_prerequisites ORDER BY skill_id, requires_id').all()) skills.get(r.skill_id)?.prerequisites.push(r.requires_id);
  const graph = {skills, missions: missions.map(m => ({id: m.id, world: m.world, level: m.level, skills: skillsForKey('mission:' + m.id)}))};
  graphs.set(db, graph);
  return graph;
}

export function buildContext(db, learnerId, snap, now = new Date()) {
  const {skills, missions: missionSkills} = staticGraph(db);
  const records = masteryRecords(db, learnerId);
  const due = dueSkillIds(db, learnerId, now);
  const states = {};
  for (const [id, r] of Object.entries(records)) states[id] = r.everMastered && due.has(id) ? stateOf({...r, reviewDue: true}) : r.state;
  // recent independent answers per skill (no hint), from the event store
  const accuracy = {};
  const since = new Date(now.getTime() - RECENT_DAYS * 864e5).toISOString();
  for (const e of db.prepare("SELECT skill_ids, success FROM learning_events WHERE learner_id=? AND verb IN ('answered','completed') AND hints_used=0 AND success IS NOT NULL AND skill_ids IS NOT NULL AND at>=?").all(learnerId, since)) {
    let ids = [];
    try { ids = JSON.parse(e.skill_ids); } catch { ids = []; }
    for (const id of new Set(ids)) { accuracy[id] ||= {right: 0, total: 0}; accuracy[id].total++; if (e.success === 1) accuracy[id].right++; }
  }
  const lastWorld = db.prepare("SELECT object_id FROM learning_events WHERE learner_id=? AND object_type='mission' ORDER BY at DESC, id DESC LIMIT 1").get(learnerId)?.object_id;
  const currentWorld = missions.find(m => m.id === lastWorld)?.world || snap.placement?.recommendedWorld || null;
  const interestWorld = snap.placement?.recommendedWorld || null;
  const missionAttempts = [...(snap.attempts || [])].sort((a, b) => new Date(a.at) - new Date(b.at));
  let missionsSinceInterest = 0;
  for (const a of missionAttempts) missionsSinceInterest = missions.find(m => m.id === a.missionId)?.world === interestWorld ? 0 : missionsSinceInterest + 1;
  return {
    missions: missionSkills,
    skills, states, accuracy,
    startLevels: startLevels(db, learnerId, snap.learner?.experience_band),
    dueReviews: dueForLearner(db, learnerId, now).items,
    completed: snap.completed || {},
    projectWorlds: new Set((snap.projects || []).map(p => p.world).filter(Boolean)),
    currentWorld, interestWorld, missionsSinceInterest,
    shouldLevelUp: !!learningSignals(snap, now).shouldLevelUp,
    band: BAND_LETTER[snap.learner?.experience_band] || 'D',
  };
}

/** The action for a learner: the rules first, then the old recommender. */
export function actionFor(db, learnerId, snap, now = new Date()) {
  const ctx = buildContext(db, learnerId, snap, now);
  const act = nextBestAction(ctx);
  if (act) return {...act, source: 'rules'};
  // the old recommender's answer, in this engine's words: a review, a mission, a project or the worlds list
  const old = recommendNext(snap, now);
  const type = old.type === 'REVIEW' ? 'REVIEW' : old.type === 'PROJECT' ? 'PROJECT' : old.missionId ? 'NEXT_SKILL' : 'EXPLORE';
  const code = type === 'REVIEW' ? 'REVIEW_DUE' : type === 'PROJECT' ? 'PROJECT' : 'FALLBACK';
  const words = reasonFor(code, ctx.band);
  return {type, targetId: old.missionId || old.worldId || worlds[0].id, reasonCode: code, reasonAr: words.ar, reasonEn: words.en, alternatives: [], source: 'fallback'};
}

/** Returns true when the request was handled. */
export async function handleNextBestActionRoutes({db, s, method, p, res, json, requireRole, snapshot, now}) {
  if (method === 'GET' && p === '/api/next-best-action') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    return json(res, 200, actionFor(db, s.learner_id, snapshot(s.learner_id), new Date(now()))), true;
  }
  return false;
}
