// Monthly guardian report (order 019 6.7, matrix NEW-01), one CAIRO calendar month.
// Counts and averages from recorded evidence only. No child-written text, no nickname.
// Informal summary: never presented as a test score or an IQ measure.
//   missionsCompleted = distinct missions with a full-score attempt in the month (same rule as masteryStatus)
//                       plus the v2 missions finished in the month (kind 'mission', from finished-missions.mjs)
//   missionsTried     = distinct missions attempted in the month
//   strengths         = worlds with >= 3 scored items and average >= 0.75 (top 3)
//   improvementAreas  = worlds with >= 2 scored items and average < 0.6
//   notTried          = worlds with no activity in the month
//   change            = this month minus the previous month (null when either average is missing)
// Thresholds are default taken, owner may change.
// Minutes come from learner_usage_minutes.day, which the server records as a UTC date; a day is
// counted in the month of its date, so minutes near midnight can shift by up to 3 hours.
import {worldInsights} from './insights.mjs';

export const REPORT_TIMEZONE = 'Africa/Cairo';
const parts = new Intl.DateTimeFormat('en-US', {timeZone: REPORT_TIMEZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'});
const dayFormat = new Intl.DateTimeFormat('en-CA', {timeZone: REPORT_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit'});

function offsetMs(t) {
  const p = Object.fromEntries(parts.formatToParts(new Date(t)).filter(x => x.type !== 'literal').map(x => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
}

/** UTC instant of 00:00 Cairo time on day 1 of month m (1-12) of year y. */
export function cairoMonthStart(y, m) {
  const local = Date.UTC(y, m - 1, 1);
  let t = local - offsetMs(local);
  t = local - offsetMs(t);
  return t;
}

/** Cairo calendar day 'YYYY-MM-DD' of an instant. */
export function cairoDay(at) { return dayFormat.format(new Date(at)); }

/** Cairo calendar month 'YYYY-MM' of an instant (default: now). */
export function cairoMonth(at = Date.now()) { return cairoDay(at).slice(0, 7); }

export function monthBounds(month) {
  const [y, m] = month.split('-').map(Number);
  return {start: cairoMonthStart(y, m), end: m === 12 ? cairoMonthStart(y + 1, 1) : cairoMonthStart(y, m + 1)};
}

export function previousMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** Report month: 'YYYY-MM', a real month from 2020, not in the future (Cairo time). */
export function validReportMonth(month, now = Date.now()) {
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return false;
  if (Number(month.slice(0, 4)) < 2020) return false;
  return monthBounds(month).start <= now;
}

const avg = list => list.length ? Number((list.reduce((s, e) => s + Math.min(1, Math.max(0, e.score / e.total)), 0) / list.length).toFixed(2)) : null;

function summarize({tagged, projects, usageByDay, hintEvents, start, end}) {
  const inRange = at => { const t = Date.parse(at); return t >= start && t < end; };
  const own = tagged.filter(e => inRange(e.at));
  const quiz = own.filter(e => e.kind === 'quiz'), finished = own.filter(e => e.kind === 'mission');
  const firstDay = cairoDay(start), afterDay = cairoDay(end);
  const days = usageByDay.filter(r => r.day >= firstDay && r.day < afterDay);
  return {
    own,
    activities: own.length,
    missionsCompleted: new Set([...quiz.filter(e => Number(e.total) > 0 && e.score === e.total), ...finished].map(e => e.missionId)).size,
    missionsTried: new Set([...quiz, ...finished].map(e => e.missionId)).size,
    averageScore: avg(own.filter(e => Number(e.total) > 0)),
    projectsTouched: projects.filter(p => inRange(p.updatedAt || p.at)).length,
    hintsUsed: hintEvents.filter(e => inRange(e.at)).length,
    activeDays: days.filter(d => d.minutes > 0).length,
    totalMinutes: days.reduce((s, d) => s + (d.minutes || 0), 0),
    learningDays: new Set(own.map(e => cairoDay(e.at))).size,
  };
}

export function monthlyReport({evidence, projects = [], usageByDay = [], hintEvents = [], worlds, worldOfMission, month, authoritativeMastery = {}, now = Date.now()}) {
  const {start, end} = monthBounds(month);
  const prev = previousMonth(month), before = monthBounds(prev);
  const tagged = evidence.map(e => ({...e, world: e.world || worldOfMission(e.missionId)})).filter(e => e.world && e.at);
  const cur = summarize({tagged, projects, usageByDay, hintEvents, start, end});
  const old = summarize({tagged, projects, usageByDay, hintEvents, start: before.start, end: before.end});
  const byWorld = worlds.map(w => {
    const items = cur.own.filter(e => e.world === w.id), scored = items.filter(e => Number(e.total) > 0);
    return {worldId: w.id, activities: items.length, scored: scored.length, averageScore: avg(scored)};
  });
  const isCurrent = end > now;
  const skills = worldInsights({
    evidence: tagged.filter(e => Date.parse(e.at) < end),
    projects: projects.filter(p => Date.parse(p.updatedAt || p.at) < end),
    worlds, worldOfMission, authoritativeMastery: isCurrent ? authoritativeMastery : {}, now: Math.min(now, end - 1),
  });
  const delta = (a, b) => a === null || b === null ? null : Number((a - b).toFixed(2));
  return {
    month,
    previousMonth: prev,
    period: {start: new Date(start).toISOString(), end: new Date(end).toISOString(), timezone: REPORT_TIMEZONE, current: isCurrent},
    hasData: cur.activities > 0 || cur.projectsTouched > 0 || cur.totalMinutes > 0,
    missionsCompleted: cur.missionsCompleted,
    missionsTried: cur.missionsTried,
    activities: cur.activities,
    averageScore: cur.averageScore,
    projectsTouched: cur.projectsTouched,
    hintsUsed: cur.hintsUsed,
    engagement: {activeDays: cur.activeDays, totalMinutes: cur.totalMinutes, learningDays: cur.learningDays},
    change: {
      missionsCompleted: cur.missionsCompleted - old.missionsCompleted,
      missionsTried: cur.missionsTried - old.missionsTried,
      activities: cur.activities - old.activities,
      totalMinutes: cur.totalMinutes - old.totalMinutes,
      activeDays: cur.activeDays - old.activeDays,
      averageScore: delta(cur.averageScore, old.averageScore),
    },
    byWorld,
    strengths: byWorld.filter(w => w.scored >= 3 && w.averageScore >= 0.75).sort((a, b) => b.averageScore - a.averageScore || a.worldId.localeCompare(b.worldId)).slice(0, 3).map(w => w.worldId),
    improvementAreas: byWorld.filter(w => w.scored >= 2 && w.averageScore < 0.6).sort((a, b) => a.averageScore - b.averageScore || a.worldId.localeCompare(b.worldId)).map(w => w.worldId),
    notTried: byWorld.filter(w => w.activities === 0).map(w => w.worldId),
    skills: worlds.map(w => ({worldId: w.id, status: skills[w.id].status, nextStepCode: skills[w.id].nextStepCode})),
    note: 'Informal summary of recorded activity. Not a test score and not an IQ measure.',
    source: 'recorded attempts and activities, server-measured minutes, hint events',
  };
}
