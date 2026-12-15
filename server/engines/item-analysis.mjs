// T011 (P-41), engine E23: item analysis per authored mission step. Aggregate only: no learner id, no per-learner
// value; a step seen by fewer learners than the privacy cohort reports no numbers.
// Thresholds: shared/data/mission_design_rules.json MDR-36 (p-value, discrimination, one distractor), and
// kit/05_CONTENT_FACTORY/02_quality_rubric.md (hint rate, abandonment, "this is wrong" reports).
import {readFileSync} from 'node:fs';
import {pearson} from './evidence.mjs';

const rules = JSON.parse(readFileSync(new URL('../../shared/data/mission_design_rules.json', import.meta.url), 'utf8'));
const mdr36 = (Array.isArray(rules) ? rules : rules.rules || Object.values(rules).flat()).find(r => r && r.id === 'MDR-36');
export const THRESHOLDS = Object.freeze({
  pMin: mdr36.params.D.p_min, pMax: mdr36.params.D.p_max,
  minDiscrimination: mdr36.params.D.min_discrimination, maxDistractorShare: mdr36.params.D.max_single_distractor_share,
  maxHintRate: 0.6, maxAbandonment: 0.25, maxWrongReports: 3,
  minForDiscrimination: 30,
});

/**
 * Pure. `firstAttempts`: [{learnerId, missionId, answers: [choice per step]}] (each learner's first attempt of each
 * mission); `missions`: [{id, questions: [{answer, choices}]}]; `hints`: [{missionId, step, learnerId}];
 * `sessions`: [{missionId, learnerId, answered: number, complete: boolean, stale: boolean}].
 * Returns one row per step with the measures and the flags it crosses.
 */
export function analyseItems({firstAttempts, missions, hints = [], sessions = [], minCohort}) {
  const out = [];
  for (const m of missions) {
    const rows = firstAttempts.filter(a => a.missionId === m.id && Array.isArray(a.answers));
    m.questions.forEach((q, step) => {
      const resp = rows.filter(a => Number.isInteger(a.answers[step]));
      const n = resp.length;
      const base = {itemId: 'mission:' + m.id + ':' + step, missionId: m.id, step, link: '/admin/studio?mission=' + encodeURIComponent(m.id) + '&step=' + step};
      if (n < minCohort) { out.push({...base, learners: null, suppressed: true, flags: []}); return; }
      const correct = resp.map(a => (a.answers[step] === q.answer ? 1 : 0));
      const p = correct.reduce((s, x) => s + x, 0) / n;
      // point-biserial: this step against the rest of the attempt (corrected item-total), only with 30 or more
      let discrimination = null;
      if (n >= THRESHOLDS.minForDiscrimination) {
        const rest = resp.map(a => m.questions.reduce((s, qq, i) => s + (i !== step && a.answers[i] === qq.answer ? 1 : 0), 0));
        discrimination = pearson(correct, rest);
      }
      const options = (q.choices || q.optionsEn || q.options || []).length || Math.max(...resp.map(a => a.answers[step])) + 1;
      const distractors = [];
      for (let o = 0; o < options; o++) if (o !== q.answer) distractors.push({option: o, share: resp.filter(a => a.answers[step] === o).length / n});
      const learnersHinted = new Set(hints.filter(h => h.missionId === m.id && h.step === step).map(h => h.learnerId)).size;
      const hintRate = learnersHinted / n;
      const started = sessions.filter(s => s.missionId === m.id && s.answered >= step);
      const stopped = started.filter(s => !s.complete && s.stale && s.answered === step).length;
      const abandonment = started.length ? stopped / started.length : 0;
      const flags = [];
      if (p < THRESHOLDS.pMin) flags.push('too_hard');
      if (p > THRESHOLDS.pMax) flags.push('too_easy');
      if (discrimination !== null && discrimination < THRESHOLDS.minDiscrimination) flags.push('low_discrimination');
      if (distractors.some(d => d.share > THRESHOLDS.maxDistractorShare)) flags.push('dominant_distractor');
      if (hintRate > THRESHOLDS.maxHintRate) flags.push('high_hint_rate');
      if (abandonment > THRESHOLDS.maxAbandonment) flags.push('high_abandonment');
      const r2 = x => (x === null ? null : Math.round(x * 100) / 100);
      out.push({...base, learners: n, suppressed: false, pValue: r2(p), discrimination: r2(discrimination), distractors: distractors.map(d => ({option: d.option, share: r2(d.share)})), hintRate: r2(hintRate), abandonment: r2(abandonment), wrongReports: null, flags});
    });
  }
  return out;
}

/** Reads the stores and runs the analysis. `missions` from src/data.js. */
export function itemAnalysisReport(db, missions, minCohort, now = new Date()) {
  const firstAttempts = [];
  const seen = new Set();
  for (const a of db.prepare('SELECT learner_id, mission_id, answers_json FROM attempts ORDER BY created_at, id').all()) {
    const key = a.learner_id + '\u0000' + a.mission_id;
    if (seen.has(key)) continue;
    seen.add(key);
    let answers = null;
    try { answers = JSON.parse(a.answers_json); } catch { answers = null; }
    firstAttempts.push({learnerId: a.learner_id, missionId: a.mission_id, answers});
  }
  const hints = db.prepare("SELECT learner_id, item_id, step FROM hint_events WHERE source='MISSION' AND step IS NOT NULL").all().map(h => ({learnerId: h.learner_id, missionId: h.item_id, step: h.step}));
  const dayAgo = new Date(now.getTime() - 864e5).toISOString();
  const sessions = db.prepare('SELECT learner_id, mission_id, status, answers_json, updated_at FROM learning_sessions').all().map(s => {
    let answered = 0;
    try { const a = JSON.parse(s.answers_json); answered = Array.isArray(a) ? a.length : 0; } catch { answered = 0; }
    return {learnerId: s.learner_id, missionId: s.mission_id, answered, complete: s.status === 'COMPLETE', stale: s.updated_at < dayAgo};
  });
  const rows = analyseItems({firstAttempts, missions, hints, sessions, minCohort});
  return {minCohort, thresholds: THRESHOLDS, items: rows, flagged: rows.filter(r => r.flags.length).length, note: '"This is wrong" reports from children have no item link yet (the reports table holds no item id), so that measure is null.'};
}
