// Step 03 of kit v6.1: one answer to "what did this child finish?". The mission player v2 writes mission_step_progress and
// learning_events, the older player writes attempts. XP, badges, the daily goal, the family summary and the monthly report
// read the v2 part from here, so a finished mission counts everywhere.
import {loadedMissions, isV2} from './activities/runtime.mjs';
import {DOMAIN_WORLD} from '../content/pillars.mjs';

/** When each mission was finished: the time of its first "completed" event (a replayed step does not move it). */
export function completedAt(db, learnerId) {
  return new Map(db.prepare("SELECT object_id, MIN(at) AS at FROM learning_events WHERE learner_id=? AND verb='completed' AND object_type='mission' GROUP BY object_id").all(learnerId).map(r => [r.object_id, r.at]));
}

/**
 * The finished v2 missions, newest first, each one once: every step answered right.
 * score/total: steps that were right on the first try without a hint, out of the steps that have a right answer. Reflection steps do not count.
 */
export function finishedMissions(db, learnerId) {
  const rows = new Map();
  for (const r of db.prepare('SELECT mission_id, step, correct, hints_used, attempts, updated_at FROM mission_step_progress WHERE learner_id=?').all(learnerId)) {
    if (!rows.has(r.mission_id)) rows.set(r.mission_id, []);
    rows.get(r.mission_id).push(r);
  }
  if (!rows.size) return [];
  const at = completedAt(db, learnerId), out = [];
  for (const m of loadedMissions()) {
    const own = isV2(m) && rows.get(m.id);
    if (!own || own.filter(r => r.correct).length < m.steps.length) continue;
    const graded = own.filter(r => m.steps[r.step - 1] && m.steps[r.step - 1].activity.type !== 'reflect');
    out.push({
      id: 'v2:' + m.id, missionId: m.id, kind: 'mission', world: DOMAIN_WORLD[m.domain], domain: m.domain, level: m.level, titleAr: m.title.ar, titleEn: m.title.en,
      score: graded.filter(r => r.correct && r.attempts <= 1 && !r.hints_used).length, total: graded.length,
      at: at.get(m.id) || own.map(r => r.updated_at).sort().at(-1),
    });
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/**
 * For each world of the curriculum: missions finished and playable, the highest published level, and the level the child is in
 * (the first one from their start level with a mission left). starts: {world: level}.
 */
export function worldProgress(finished, starts = {}) {
  const done = new Set(finished.map(f => f.missionId)), out = {};
  for (const m of loadedMissions()) {
    if (!isV2(m) || !DOMAIN_WORLD[m.domain]) continue;
    const w = out[DOMAIN_WORLD[m.domain]] ||= {done: 0, total: 0, levels: {}};
    const l = w.levels[m.level] ||= {done: 0, total: 0};
    w.total++; l.total++;
    if (done.has(m.id)) { w.done++; l.done++; }
  }
  return Object.fromEntries(Object.entries(out).map(([id, {done: d, total, levels}]) => {
    const order = Object.keys(levels).map(Number).sort((a, b) => a - b), open = order.filter(n => levels[n].done < levels[n].total), level = open.find(n => n >= (starts[id] || 1)) ?? open[0] ?? order.at(-1);
    return [id, {done: d, total, level, levelDone: levels[level].done, levelTotal: levels[level].total, highest: order.at(-1)}];
  }));
}

/** The UTC days on which the child did some learning, from the event store. */
export function learningDays(db, learnerId) {
  return db.prepare("SELECT DISTINCT substr(at,1,10) AS d FROM learning_events WHERE learner_id=? AND verb IN ('answered','completed','reviewed')").all(learnerId).map(r => r.d);
}
