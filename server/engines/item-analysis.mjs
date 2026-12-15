// T011 (P-41), engine E23: item analysis per authored mission step. Aggregate only: no learner id, no per-learner
// value; a step seen by fewer learners than the privacy cohort reports no numbers, and a measure whose own group is
// under the cohort (abandonment) is null.
// Thresholds: the post-publication table of kit/05_CONTENT_FACTORY/02_quality_rubric.md ("مؤشرات ما بعد النشر"),
// which P-41 names. They are the same for every band. A test reads that table and fails when it changes.
// MDR-36 (shared/data/mission_design_rules.json) is the design target before publication; it is not used here.
// Not covered here: mapping distractors to named misconceptions (MDR-36, content work), and "this is wrong" reports
// per item (the reports table holds no item id yet), so wrongReports is null and that flag cannot fire.
import {pearson} from './evidence.mjs';

export const THRESHOLDS = Object.freeze({
  pMin: 0.3, pMax: 0.97, minDiscrimination: 0.15, maxDistractorShare: 0.4,
  maxHintRate: 0.6, maxAbandonment: 0.25, maxWrongReports: 3,
  minForDiscrimination: 30,
  // the privacy cohort (5) only hides numbers; a flag needs enough learners to mean something (p has a standard
  // error near 0.2 at n = 5). Below this the numbers show without a flag.
  minForFlags: 20,
});
/** A session idle this long without finishing counts as stopped. */
export const STALE_MS = 864e5;

/** Options of an authored question: the English list (the Arabic list has the same length). */
const optionCount = q => (q.optionsEn || q.optionsAr || []).length;

/**
 * Pure. `firstAttempts`: [{learnerId, missionId, answers: [choice per step]}] (each learner's first attempt of each
 * mission); `missions`: [{id, questions: [{answer, optionsEn}]}]; `hints`: [{missionId, step, learnerId}];
 * `sessions`: [{missionId, learnerId, answered, complete, stale}] (one per learner and mission: the latest).
 * Returns one row per step with the measures and the flags it crosses.
 */
export function analyseItems({firstAttempts, missions, hints = [], sessions = [], minCohort}) {
  const byMission = new Map(), hintsAt = new Map(), sessionsOf = new Map();
  for (const a of firstAttempts) if (Array.isArray(a.answers)) (byMission.get(a.missionId) || byMission.set(a.missionId, []).get(a.missionId)).push(a);
  for (const h of hints) { const k = h.missionId + '\u0000' + h.step; (hintsAt.get(k) || hintsAt.set(k, new Set()).get(k)).add(h.learnerId); }
  for (const s of sessions) (sessionsOf.get(s.missionId) || sessionsOf.set(s.missionId, []).get(s.missionId)).push(s);
  const r2 = x => (x === null ? null : Math.round(x * 100) / 100);
  const out = [];
  for (const m of missions) {
    const rows = byMission.get(m.id) || [];
    // a learner who finished the mission once did not stop in it, whatever an older session says
    const finished = new Set(rows.map(a => a.learnerId));
    const latest = (sessionsOf.get(m.id) || []).filter(s => !finished.has(s.learnerId) || s.complete);
    m.questions.forEach((q, step) => {
      const options = optionCount(q);
      const valid = c => Number.isInteger(c) && c >= 0 && c < options;
      const resp = rows.filter(a => valid(a.answers[step]));
      const n = resp.length;
      const base = {itemId: 'mission:' + m.id + ':' + step, missionId: m.id, step, link: '/admin/missions/' + encodeURIComponent(m.id)};
      if (n < minCohort) { out.push({...base, learners: null, suppressed: true, flags: []}); return; }
      const correct = resp.map(a => (a.answers[step] === q.answer ? 1 : 0));
      const p = correct.reduce((s, x) => s + x, 0) / n;
      // point-biserial: this step against the rest of the attempt (corrected item-total), only with 30 or more
      let discrimination = null;
      if (n >= THRESHOLDS.minForDiscrimination) {
        const rest = resp.map(a => m.questions.reduce((s, qq, i) => s + (i !== step && a.answers[i] === qq.answer ? 1 : 0), 0));
        discrimination = pearson(correct, rest);
      }
      const distractors = [];
      for (let o = 0; o < options; o++) if (o !== q.answer) distractors.push({option: o, share: resp.filter(a => a.answers[step] === o).length / n});
      // hint rate over the same learners as p: hints from learners outside the first-attempt group are not counted
      const hinted = hintsAt.get(m.id + '\u0000' + step) || new Set();
      const hintRate = resp.filter(a => hinted.has(a.learnerId)).length / n;
      // abandonment: of the learners who reached this step, the share whose latest session stopped here and went idle
      const reached = latest.filter(s => s.answered >= step);
      const stopped = reached.filter(s => !s.complete && s.stale && s.answered === step).length;
      const abandonment = reached.length >= minCohort ? stopped / reached.length : null;
      const flags = [];
      const enough = n >= THRESHOLDS.minForFlags;
      if (enough && p < THRESHOLDS.pMin) flags.push('too_hard');
      if (enough && p > THRESHOLDS.pMax) flags.push('too_easy');
      if (discrimination !== null && discrimination < THRESHOLDS.minDiscrimination) flags.push('low_discrimination');
      if (enough && distractors.some(d => d.share > THRESHOLDS.maxDistractorShare)) flags.push('dominant_distractor');
      if (enough && hintRate > THRESHOLDS.maxHintRate) flags.push('high_hint_rate');
      if (reached.length >= THRESHOLDS.minForFlags && abandonment > THRESHOLDS.maxAbandonment) flags.push('high_abandonment');
      out.push({...base, learners: n, suppressed: false, lowN: !enough, pValue: r2(p), discrimination: r2(discrimination), distractors: distractors.map(d => ({option: d.option, share: r2(d.share)})), hintRate: r2(hintRate), abandonment: r2(abandonment), wrongReports: null, flags});
    });
  }
  return out;
}

/** Reads the stores and runs the analysis. `missions` from src/data.js. */
export function itemAnalysisReport(db, missions, minCohort, now = new Date()) {
  // each learner's first attempt of each mission, picked in SQL
  const firstAttempts = db.prepare(`SELECT learner_id, mission_id, answers_json FROM (
      SELECT learner_id, mission_id, answers_json, ROW_NUMBER() OVER (PARTITION BY learner_id, mission_id ORDER BY created_at, id) AS k FROM attempts)
    WHERE k = 1`).all().map(a => {
    let answers = null;
    try { answers = JSON.parse(a.answers_json); } catch { answers = null; }
    return {learnerId: a.learner_id, missionId: a.mission_id, answers};
  });
  const hints = db.prepare("SELECT DISTINCT learner_id, item_id, step FROM hint_events WHERE source='MISSION' AND step IS NOT NULL").all().map(h => ({learnerId: h.learner_id, missionId: h.item_id, step: h.step}));
  const idleSince = new Date(now.getTime() - STALE_MS).toISOString();
  // one session per learner and mission: the latest
  const sessions = db.prepare(`SELECT learner_id, mission_id, status, answers_json, updated_at FROM (
      SELECT learner_id, mission_id, status, answers_json, updated_at, ROW_NUMBER() OVER (PARTITION BY learner_id, mission_id ORDER BY updated_at DESC, id DESC) AS k FROM learning_sessions)
    WHERE k = 1`).all().map(s => {
    let answered = 0;
    try { const a = JSON.parse(s.answers_json); answered = Array.isArray(a) ? a.length : 0; } catch { answered = 0; }
    return {learnerId: s.learner_id, missionId: s.mission_id, answered, complete: s.status === 'COMPLETE', stale: s.updated_at < idleSince};
  });
  const rows = analyseItems({firstAttempts, missions, hints, sessions, minCohort});
  return {minCohort, thresholds: THRESHOLDS, items: rows, flagged: rows.filter(r => r.flags.length).length, note: '"This is wrong" reports from children have no item link yet (the reports table holds no item id), so that measure is null and its flag is not active.'};
}
