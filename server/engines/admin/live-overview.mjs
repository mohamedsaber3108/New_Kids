// T017 (P-67): the live overview. Aggregate numbers only: counts, sums and statuses. A learner id, a nickname, an email or any
// per-child row never leaves this module. A count below PRIVACY_MIN (5) is shown as "fewer than 5" so a single child cannot be picked out.
import {dayStart} from './engine-room.mjs';

export const PRIVACY_MIN = 5;
export const ACTIVE_WINDOW_MS = 15 * 60 * 1000;

/** Small counts are hidden: returns {value, hidden}. value is null when hidden. */
export const bucket = n => (n > 0 && n < PRIVACY_MIN ? {value: null, hidden: true} : {value: n, hidden: false});

/** liveOverview({db, room, alerts, now}) -> the whole payload. */
export function liveOverview({db, room, alerts, now = () => new Date().toISOString()}) {
  const at = Date.parse(now()), today = dayStart(at), recent = new Date(at - ACTIVE_WINDOW_MS).toISOString();
  const activeLearners = db.prepare('SELECT count(DISTINCT learner_id) AS n FROM learning_events WHERE at>=?').get(recent).n;
  // Minutes are shown only when at least PRIVACY_MIN children are behind them (today, and again for each hour), so one child's time is never visible.
  const today_ = db.prepare('SELECT COALESCE(SUM(duration_ms),0) AS ms, count(DISTINCT learner_id) AS kids FROM learning_events WHERE at>=? AND duration_ms>0').get(today);
  const minutes = today_.kids >= PRIVACY_MIN ? today_.ms / 60000 : null;
  const masteries = db.prepare("SELECT count(*) AS n FROM skill_mastery WHERE state='MASTERED' AND updated_at>=?").get(today).n;
  // Hourly learning minutes for the day, for the small chart: 24 numbers, no child data.
  const byHour = Array.from({length: 24}, () => 0);
  let suppressed = false;
  for (const r of db.prepare("SELECT substr(at,12,2) AS h, COALESCE(SUM(duration_ms),0) AS ms, count(DISTINCT learner_id) AS kids FROM learning_events WHERE at>=? AND duration_ms>0 GROUP BY h").all(today)) {
    if (r.kids >= PRIVACY_MIN) byHour[Number(r.h)] = Math.round(r.ms / 60000); else { suppressed = true; byHour[Number(r.h)] = null; }
  }
  // If any hour is hidden, the whole series is hidden: the day total minus the visible hours would otherwise give the hidden hour back.
  if (suppressed) byHour.fill(null);
  const factoryEngines = ['E14', 'E15'].map(id => room.card(id));
  const factory = factoryEngines.some(c => c.status === 'paused') ? 'paused' : factoryEngines.every(c => c.built) ? 'running' : 'not_built';
  return {
    generatedAt: now(),
    privacyMin: PRIVACY_MIN,
    activeLearners: {...bucket(activeLearners), windowMin: ACTIVE_WINDOW_MS / 60000},
    learningMinutesToday: minutes === null ? {value: null, hidden: true} : {value: Math.round(minutes), hidden: false},
    // null for an hour with fewer than PRIVACY_MIN children; the chart draws it as empty.
    learningMinutesByHour: byHour,
    newMasteriesToday: bucket(masteries),
    factory: {status: factory, engines: factoryEngines.map(c => ({id: c.id, status: c.status, built: c.built}))},
    costTodayUsd: Math.round(room.ledger.spentAllToday() * 100) / 100,
    incidents: {
      openReports: db.prepare("SELECT count(*) AS n FROM reports WHERE status='OPEN'").get().n,
      openAlerts: alerts.openCount(),
      pausedEngines: db.prepare('SELECT count(*) AS n FROM engine_state WHERE enabled=0').get().n,
    },
  };
}
