// Guardian-facing learning insights for USAM_New (Phase A, backend only).
//
// Original implementation for USAM_New. Concepts reviewed in the USAM Learning World reference
// (evidence diversity, spacing, forgetting) were re-designed here from scratch; no code copied.
//
// Rules:
//  - Pure functions over data USAM_New already stores (attempts, activities, projects, usage).
//  - The existing deterministic masteryStatus() stays the single authority for "mastered".
//    These insights explain progress to GUARDIANS; children never receive raw confidence numbers.
//  - Every number is derived from recorded evidence; no evidence -> null, never a guess.

const DAY = 86400000;

/** Evidence taxonomy: what kind of learning an item demonstrates. */
export const EVIDENCE_KINDS = ['knowledge','application','problem_solving','production','reflection','creation'];

export function evidenceKind(item) {
  if (item.source === 'project') return 'creation';
  if (item.source === 'reflection') return 'reflection';
  switch (item.kind) {
    case 'quiz': return 'knowledge';
    case 'ENGLISH_SKILL': return ['writing','dictation'].includes(item.detail?.track) ? 'production' : 'knowledge';
    case 'CODE_CHALLENGE': case 'CODE_LAB': return 'problem_solving';
    case 'STORY_PATH': case 'STORY': return 'reflection';
    case 'AI_TOPIC': case 'THINKING_CASE': case 'AI_TRUTH': case 'SIMULATION': case 'SIMULATION_CASE': case 'AGE_CHALLENGE': return 'application';
    default: return 'knowledge';
  }
}

const utcDay = at => new Date(at).toISOString().slice(0, 10);

/** Stable next-step codes (the guardian UI translates them); English text kept for API clients. */
export const NEXT_STEP_TEXT = {
  FIRST_MISSION: 'Try a first mission in this world.',
  REVIEW: 'Revisit an earlier mission: it has been a while.',
  PRACTISE_LOW_SCORES: 'Practise the missions with lower scores before moving on.',
  MAKE_PROJECT: 'Turn what was learned into a small project.',
  ADD_REFLECTION: 'Add a reflection about what was learned.',
  SPREAD_PRACTICE: 'Spread practice over a few more days.',
  NEXT_LEVEL: 'Keep going with the next level.',
};

/**
 * Per-world evidence profile and confidence (0..1, 2 decimals) for guardians.
 *   confidence = (0.6 * successRate + 0.2 * kindDiversity + 0.2 * spacing) * recency
 *   successRate   = mean(score/total) over the 20 most recent scored items in the world
 *   kindDiversity = distinct evidence kinds / 4 (capped at 1): mastery needs varied evidence
 *   spacing       = distinct learning days / 5 (capped at 1): rewards practice over cramming
 *   recency       = max(0.5, e^(-daysSinceLast/14)): knowledge fades without review
 * status (guardian language, not shown to children as numbers):
 *   no evidence -> NOT_STARTED; recency < 0.7 with prior strength -> REVIEW_NEEDED;
 *   <0.35 LEARNING; <0.55 PRACTICING; <0.75 GETTING_STRONGER; else ALMOST_MASTERED;
 *   MASTERED only when the authoritative masteryStatus() already says so.
 */
export function worldInsights({evidence, projects = [], worlds, worldOfMission, authoritativeMastery = {}, now = Date.now()}) {
  const items = [
    ...evidence.map(e => ({...e, source: 'evidence', world: e.world || worldOfMission(e.missionId)})),
    ...projects.map(p => ({source: 'project', world: p.world, at: p.updatedAt || p.at})),
    ...projects.flatMap(p => (p.notes || []).filter(n => n.stage === 'REFLECTION').map(n => ({source: 'reflection', world: p.world, at: n.updatedAt}))),
  ].filter(i => i.world && i.at);

  return Object.fromEntries(worlds.map(w => {
    const own = items.filter(i => i.world === w.id);
    if (!own.length) return [w.id, {status: 'NOT_STARTED', confidence: null, evidenceCount: 0, kinds: [], learningDays: 0, lastActivityAt: null, nextStepCode: 'FIRST_MISSION', nextStep: NEXT_STEP_TEXT.FIRST_MISSION}];
    const scored = own.filter(i => i.source === 'evidence' && Number(i.total) > 0).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 20);
    const successRate = scored.length ? scored.reduce((s, i) => s + Math.min(1, Math.max(0, i.score / i.total)), 0) / scored.length : 0;
    const kinds = [...new Set(own.map(evidenceKind))];
    const days = new Set(own.map(i => utcDay(i.at))).size;
    const last = Math.max(...own.map(i => new Date(i.at).getTime()));
    const daysSince = Math.max(0, (now - last) / DAY);
    const recency = Math.max(0.5, Math.exp(-daysSince / 14));
    const base = 0.6 * successRate + 0.2 * Math.min(1, kinds.length / 4) + 0.2 * Math.min(1, days / 5);
    const confidence = Number((base * recency).toFixed(2));
    let status;
    if (authoritativeMastery[w.id] === 'MASTERED') status = 'MASTERED';
    else if (recency < 0.7 && base >= 0.55) status = 'REVIEW_NEEDED';
    else status = confidence < 0.35 ? 'LEARNING' : confidence < 0.55 ? 'PRACTICING' : confidence < 0.75 ? 'GETTING_STRONGER' : 'ALMOST_MASTERED';
    const missing = ['knowledge','application','creation','reflection'].filter(k => !kinds.includes(k));
    const nextStepCode = status === 'REVIEW_NEEDED' ? 'REVIEW'
      : successRate < 0.6 && scored.length ? 'PRACTISE_LOW_SCORES'
      : missing.includes('creation') ? 'MAKE_PROJECT'
      : missing.includes('reflection') ? 'ADD_REFLECTION'
      : days < 3 ? 'SPREAD_PRACTICE'
      : 'NEXT_LEVEL';
    return [w.id, {status, confidence, successRate: scored.length ? Number(successRate.toFixed(2)) : null, evidenceCount: own.length, kinds, learningDays: days, lastActivityAt: new Date(last).toISOString(), nextStepCode, nextStep: NEXT_STEP_TEXT[nextStepCode]}];
  }));
}

/** Last 7 UTC days of measured learning minutes (from server heartbeat) + 28-day world balance. */
export function weeklyActivity({usageByDay, evidence, worlds, worldOfMission, now = Date.now()}) {
  const minutes = new Map(usageByDay.map(r => [r.day, r.minutes]));
  const days = Array.from({length: 7}, (_, i) => utcDay(now - (6 - i) * DAY));
  const since = now - 28 * DAY;
  const recent = evidence.filter(e => new Date(e.at).getTime() >= since);
  const counts = Object.fromEntries(worlds.map(w => [w.id, 0]));
  for (const e of recent) { const world = e.world || worldOfMission(e.missionId); if (world in counts) counts[world]++; }
  const total = recent.length;
  return {
    days: days.map(day => ({day, minutes: minutes.get(day) || 0})),
    totalMinutes: days.reduce((s, d) => s + (minutes.get(d) || 0), 0),
    activeDays: days.filter(d => (minutes.get(d) || 0) > 0).length,
    worldBalance: worlds.map(w => ({worldId: w.id, activities: counts[w.id], share: total ? Number((counts[w.id] / total).toFixed(2)) : 0})),
    windowDays: 28,
    source: 'server-measured minutes (heartbeat) and recorded evidence',
  };
}

/**
 * Hint-usage summary for guardians (Phase B). Counts hint_events rows (already de-duplicated at
 * write time). Windows are whole UTC days ending today: last 7 days and last 28 days.
 * Neutral by design: counts only, no score or judgement.
 */
export function hintSummary({events, worlds, now = Date.now()}) {
  const start = days => Date.parse(utcDay(now - (days - 1) * DAY) + 'T00:00:00.000Z');
  const in7 = events.filter(e => Date.parse(e.at) >= start(7)), in28 = events.filter(e => Date.parse(e.at) >= start(28));
  const count = (list, key) => list.reduce((m, e) => (m[e[key]] = (m[e[key]] || 0) + 1, m), {});
  const byWorld = count(in28, 'world'), bySource = count(in28, 'source');
  const missions = count(in28.filter(e => e.source === 'MISSION'), 'itemId');
  return {
    last7Days: in7.length,
    last28Days: in28.length,
    byWorld: worlds.map(w => ({worldId: w.id, count: byWorld[w.id] || 0})),
    bySource: {MISSION: bySource.MISSION || 0, AGE_CHALLENGE: bySource.AGE_CHALLENGE || 0, CODE_CHALLENGE: bySource.CODE_CHALLENGE || 0},
    topMissions: Object.entries(missions).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([missionId, n]) => ({missionId, count: n})),
    windows: {shortDays: 7, longDays: 28, timezone: 'UTC'},
  };
}

/** Report month: 'YYYY-MM', a real month, not in the future (UTC). */
export function validReportMonth(month, now = Date.now()) {
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return false;
  const [y, m] = month.split('-').map(Number);
  return y >= 2020 && Date.UTC(y, m - 1, 1) <= now;
}

/**
 * Monthly guardian report (order 019 6.7, matrix NEW-01) for one UTC calendar month.
 * Counts and averages from recorded evidence only. No child-written text, no nickname.
 * Informal summary: never presented as a test score or an IQ measure.
 *   strengths        = worlds with >= 3 scored items and average >= 0.75 (top 3)
 *   improvementAreas = worlds with >= 2 scored items and average < 0.6
 *   notTried         = worlds with no activity in the month
 *   skills           = worldInsights() status per world, from evidence up to the month end
 * Thresholds are default taken, owner may change.
 */
export function monthlyReport({evidence, projects = [], usageByDay = [], hintEvents = [], worlds, worldOfMission, month, authoritativeMastery = {}, now = Date.now()}) {
  const [y, m] = month.split('-').map(Number);
  const start = Date.UTC(y, m - 1, 1), end = Date.UTC(y, m, 1);
  const inMonth = at => { const t = Date.parse(at); return t >= start && t < end; };
  const tagged = evidence.map(e => ({...e, world: e.world || worldOfMission(e.missionId)})).filter(e => e.world && e.at);
  const own = tagged.filter(e => inMonth(e.at));
  const avg = list => list.length ? Number((list.reduce((s, e) => s + Math.min(1, Math.max(0, e.score / e.total)), 0) / list.length).toFixed(2)) : null;
  const byWorld = worlds.map(w => {
    const items = own.filter(e => e.world === w.id), scored = items.filter(e => Number(e.total) > 0);
    return {worldId: w.id, activities: items.length, scored: scored.length, averageScore: avg(scored)};
  });
  const strengths = byWorld.filter(w => w.scored >= 3 && w.averageScore >= 0.75)
    .sort((a, b) => b.averageScore - a.averageScore || a.worldId.localeCompare(b.worldId)).slice(0, 3).map(w => w.worldId);
  const improvementAreas = byWorld.filter(w => w.scored >= 2 && w.averageScore < 0.6)
    .sort((a, b) => a.averageScore - b.averageScore || a.worldId.localeCompare(b.worldId)).map(w => w.worldId);
  const notTried = byWorld.filter(w => w.activities === 0).map(w => w.worldId);
  const firstDay = utcDay(start), afterDay = utcDay(end);
  const days = usageByDay.filter(r => r.day >= firstDay && r.day < afterDay);
  const projectsTouched = projects.filter(p => inMonth(p.updatedAt || p.at)).length;
  const isCurrent = end > now;
  const skillsAt = Math.min(now, end - 1);
  const skills = worldInsights({
    evidence: tagged.filter(e => Date.parse(e.at) < end),
    projects: projects.filter(p => Date.parse(p.updatedAt || p.at) < end),
    worlds, worldOfMission, authoritativeMastery: isCurrent ? authoritativeMastery : {}, now: skillsAt,
  });
  return {
    month,
    period: {start: new Date(start).toISOString(), end: new Date(end).toISOString(), timezone: 'UTC', current: isCurrent},
    hasData: own.length > 0 || projectsTouched > 0 || days.some(d => d.minutes > 0),
    missionsCompleted: new Set(own.filter(e => e.kind === 'quiz').map(e => e.missionId)).size,
    activities: own.length,
    averageScore: avg(own.filter(e => Number(e.total) > 0)),
    projectsTouched,
    hintsUsed: hintEvents.filter(e => inMonth(e.at)).length,
    engagement: {
      activeDays: days.filter(d => d.minutes > 0).length,
      totalMinutes: days.reduce((s, d) => s + (d.minutes || 0), 0),
      learningDays: new Set(own.map(e => utcDay(e.at))).size,
    },
    byWorld,
    strengths,
    improvementAreas,
    notTried,
    skills: worlds.map(w => ({worldId: w.id, status: skills[w.id].status, nextStepCode: skills[w.id].nextStepCode})),
    note: 'Informal summary of recorded activity. Not a test score and not an IQ measure.',
    source: 'recorded attempts and activities, server-measured minutes, hint events',
  };
}
