// VP-7: GET /api/parents/week (GUARDIAN). For each child of the signed-in parent: what was finished this week, what is ready to
// look at again, about how long the child worked, and the next step. Only the parent's own children are read. It returns titles
// and counts, never answers, keys or the child's own text.
import {loadedMissions, isV2} from '../engines/activities/runtime.mjs';
import {dueForLearner} from '../engines/review-store.mjs';
import {today} from './today.mjs';
import {completedAt} from '../engines/finished-missions.mjs';

const WEEK_MS = 7 * 864e5;
const GAP_MS = 5 * 60e3; // a pause longer than five minutes is not counted as work

/** About how many minutes the child worked: the gaps between events that are shorter than five minutes. */
export function minutesWorked(db, learnerId, since) {
  const rows = db.prepare("SELECT at FROM learning_events WHERE learner_id=? AND at>=? AND verb IN ('started','answered','hinted','completed','reviewed','reflected') ORDER BY at").all(learnerId, since.toISOString());
  let ms = 0;
  for (let i = 1; i < rows.length; i++) {
    const gap = new Date(rows[i].at) - new Date(rows[i - 1].at);
    if (gap > 0 && gap <= GAP_MS) ms += gap;
  }
  return Math.round(ms / 60e3);
}

function finishedThisWeek(db, learnerId, since) {
  const byId = new Map(loadedMissions().filter(isV2).map(m => [m.id, m]));
  const ok = new Map(db.prepare('SELECT mission_id, SUM(correct) AS ok FROM mission_step_progress WHERE learner_id=? GROUP BY mission_id').all(learnerId).map(r => [r.mission_id, r.ok]));
  const from = since.toISOString();
  return [...completedAt(db, learnerId)]
    .filter(([id, at]) => at >= from && byId.has(id) && (ok.get(id) || 0) >= byId.get(id).steps.length)
    .sort((a, b) => (a[1] < b[1] ? 1 : -1))
    .map(([id, at]) => ({id, at, domain: byId.get(id).domain, level: byId.get(id).level, title: byId.get(id).title}));
}

function reviewSkills(db, learnerId, now) {
  const due = dueForLearner(db, learnerId, now);
  const ids = due.items.filter(i => i.type === 'skill').map(i => i.id).slice(0, 3);
  const rows = ids.length ? db.prepare(`SELECT id,name_ar,name_en FROM skills WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids) : [];
  const names = ids.map(id => rows.find(r => r.id === id)).filter(r => r && r.name_ar && r.name_en);
  return {due: due.total, skills: names.map(n => ({id: n.id, ar: n.name_ar, en: n.name_en}))};
}

export function weekFor(db, child, snap, now, planGate) {
  const since = new Date(now.getTime() - WEEK_MS);
  const day = today(db, child.id, snap, now, planGate);
  const finished = finishedThisWeek(db, child.id, since);
  return {
    id: child.id,
    nickname: child.nickname,
    finished: {count: finished.length, items: finished.slice(0, 8)},
    review: reviewSkills(db, child.id, now),
    minutes: minutesWorked(db, child.id, since),
    streak: day.streak,
    next: day.plan ? {id: day.plan.id, domain: day.plan.domain, level: day.plan.level, title: day.plan.title} : null,
    totals: day.totals,
  };
}

export async function handleWeekSummaryRoutes({db, s, method, p, res, json, requireRole, snapshot, now, planGateFor}) {
  if (method === 'GET' && p === '/api/parents/week') {
    if (!requireRole(res, s, ['GUARDIAN'])) return true;
    const children = db.prepare('SELECT id,nickname FROM learners WHERE guardian_id=? ORDER BY created_at, id').all(s.user_id);
    const at = new Date(now());
    return json(res, 200, {since: new Date(at.getTime() - WEEK_MS).toISOString(), children: children.map(c => weekFor(db, c, snapshot(c.id), at, planGateFor(c.id)))}), true;
  }
  return false;
}
