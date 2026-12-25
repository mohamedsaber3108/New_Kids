// VP-7: GET /api/learner/today (LEARNER). One answer for the child home: today's plan (a mission the child can play now),
// the reviews due, the streak and the daily goal, and for each of the seven worlds how far the child is.
// It only reads. It never starts anything and never returns an answer key (it names missions by id and title).
import {loadedMissions, isV2} from '../engines/activities/runtime.mjs';
import {actionFor, startLevels} from './next-best-action.mjs';
import {dueMistakes} from './mistakes.mjs';
import {dueForLearner} from '../engines/review-store.mjs';
import {completedAt, learningDays} from '../engines/finished-missions.mjs';
import {streakFrom} from '../../src/platform-engines.js';
import {DOMAIN_WORLD} from '../content/pillars.mjs';

const DOMAINS = ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life'];
// the placement of the first onboarding names one of the five older worlds; this is the world of the new curriculum it belongs to
const LEGACY_TO_DOMAIN = {english: 'eng', coding: 'code', ai: 'ai', creativity: 'ent', thinking: 'ct'};
const KIND_ORDER = {learn: 0, practice: 1, apply: 2, challenge: 3, project: 4, situation: 5};

const dayOf = d => new Date(d).toISOString().slice(0, 10);

/** The v2 missions in learning order: world, level, then the order they sit in the level file. */
function orderedMissions() {
  const list = loadedMissions().filter(isV2).filter(m => DOMAINS.includes(m.domain));
  const index = new Map(list.map((m, i) => [m.id, i]));
  return list.sort((a, b) => DOMAINS.indexOf(a.domain) - DOMAINS.indexOf(b.domain) || a.level - b.level || (index.get(a.id) - index.get(b.id)));
}

/** Missions the learner has finished: every step answered right. */
function doneIds(db, learnerId, missions) {
  const rows = db.prepare('SELECT mission_id, SUM(correct) AS ok FROM mission_step_progress WHERE learner_id=? GROUP BY mission_id').all(learnerId);
  const ok = new Map(rows.map(r => [r.mission_id, r.ok]));
  return new Set(missions.filter(m => (ok.get(m.id) || 0) >= m.steps.length).map(m => m.id));
}

function finishedToday(db, learnerId, done, now) {
  const today = dayOf(now);
  let n = 0;
  for (const [id, at] of completedAt(db, learnerId)) if (done.has(id) && String(at).slice(0, 10) === today) n++;
  return n;
}

const brief = m => ({id: m.id, domain: m.domain, world: DOMAIN_WORLD[m.domain], level: m.level, kind: m.kind, title: m.title, band: m.band, companion: m.companion || null});

/** The plan for today: the mission of the next-best-action skill, else the placement world, else the first world with a mission left. */
export function planFor(db, learnerId, snap, ordered, done, canPlay, now, starts = {}) {
  const open = ordered.filter(m => !done.has(m.id) && canPlay(m));
  // from the level that fits the child; the lower levels are offered only when nothing else is left
  const fits = open.filter(m => m.level >= (starts[DOMAIN_WORLD[m.domain]] || 1)), left = fits.length ? fits : open;
  if (!left.length) return null;
  let action = null;
  try { action = actionFor(db, learnerId, snap, now); } catch (e) { console.error('today: next-best-action failed:', e.message); action = null; }
  const bySkill = action?.skillId && left.filter(m => (m.skill_ids || []).includes(action.skillId)).sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9))[0];
  if (bySkill) return {mission: bySkill, reason: {ar: action.reasonAr, en: action.reasonEn}, code: action.reasonCode};
  const home = LEGACY_TO_DOMAIN[snap.placement?.recommendedWorld];
  const inHome = home && left.find(m => m.domain === home);
  const first = inHome || left[0];
  return {mission: first, reason: {ar: 'خطوتك التالية جاهزة إن أحببت.', en: 'Your next step is ready, if you like.'}, code: inHome ? 'PLACEMENT_WORLD' : 'FIRST_LEFT'};
}

export function today(db, learnerId, snap, now, planGate, practiceOn) {
  const ordered = orderedMissions();
  const done = doneIds(db, learnerId, ordered);
  const gates = new Map();
  const canPlay = m => { if (!planGate) return true; if (!gates.has(m.level)) gates.set(m.level, planGate(m.level).ok); return gates.get(m.level); };
  const starts = startLevels(db, learnerId, snap.learner?.experience_band);
  const plan = planFor(db, learnerId, snap, ordered, done, canPlay, now, starts);
  const flagRow = key => !!db.prepare('SELECT enabled FROM feature_flags WHERE key=?').get(key)?.enabled;
  const reviews = dueForLearner(db, learnerId, now);
  const target = snap.dailyGoal?.target || snap.dailyGoal || 2;
  // the snapshot counts everything the child finished today; the v2 count is the fallback
  const count = snap.dailyGoalProgress?.date === dayOf(now) ? snap.dailyGoalProgress.count : finishedToday(db, learnerId, done, now);
  const worlds = DOMAINS.map(id => {
    const all = ordered.filter(m => m.domain === id);
    const open = all.filter(m => !done.has(m.id) && canPlay(m)), next = open.find(m => m.level >= starts[DOMAIN_WORLD[id]]) || open[0];
    const inLevel = all.filter(m => m.level === (next ? next.level : all.at(-1)?.level));
    return {id, world: DOMAIN_WORLD[id], levelDone: inLevel.filter(m => done.has(m.id)).length, levelTotal: inLevel.length, total: all.length, done: all.filter(m => done.has(m.id)).length, level: next ? next.level : (all.at(-1)?.level ?? 1), next: next ? next.id : null, locked: all.length > 0 && !next && all.some(m => !done.has(m.id))};
  });
  return {
    plan: plan ? {...brief(plan.mission), reason: plan.reason, code: plan.code} : null,
    // no step to offer because a plan is needed for what is left (not because the child finished everything)
    gated: !plan && ordered.some(m => !done.has(m.id) && !canPlay(m)),
    // the skill of today's step, when generated practice is open for it (flag GENERATED_PRACTICE and a generator that is switched on)
    practice: plan && practiceOn && (plan.mission.skill_ids || []).find(id => practiceOn(id)) || null,
    ...(flagRow('MISTAKE_CARDS') ? {mistakes: dueMistakes(db, learnerId, now.toISOString())} : {}),
    reviews: {due: reviews.total, today: reviews.items.length, cap: reviews.cap, doneToday: reviews.doneToday},
    streak: snap.gamification?.streak ?? streakFrom(learningDays(db, learnerId), now),
    goal: {count, target: Number.isFinite(Number(target)) && Number(target) > 0 ? Number(target) : 2, met: count >= (Number(target) || 2)},
    worlds,
    totals: {done: done.size, playable: ordered.length},
  };
}

export async function handleTodayRoutes({db, s, method, p, res, json, requireRole, snapshot, now, planGate, practiceOn}) {
  if (method === 'GET' && p === '/api/learner/today') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    return json(res, 200, today(db, s.learner_id, snapshot(s.learner_id), new Date(now()), planGate, practiceOn)), true;
  }
  return false;
}
