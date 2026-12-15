// T012: database side of the pedagogy engine. Reads only; the mode is never stored per child.
import { chooseMode, MODES, MODE_FLAGS } from './pedagogy.mjs';

export const PEDAGOGY_FLAG_KEYS = Object.freeze(Object.values(MODE_FLAGS));

/** Seed one flag row per mode, default OFF. Existing rows are kept. */
export function seedPedagogyFlags(db, nowIso) {
  const ins = db.prepare('INSERT OR IGNORE INTO feature_flags VALUES(?,?,?)');
  for (const key of PEDAGOGY_FLAG_KEYS) ins.run(key, 0, nowIso);
}

export function readPedagogyFlags(db) {
  const out = {};
  for (const r of db.prepare('SELECT key,enabled FROM feature_flags').all()) if (PEDAGOGY_FLAG_KEYS.includes(r.key)) out[r.key] = !!r.enabled;
  return out;
}

/**
 * Aggregate only: for each domain and band, how many learner-skill pairs the engine would put in each mode today.
 * A cell under minCohort distinct learners is hidden (null), the same rule as the other admin reports.
 */
export function modeDistribution(db, skills, minCohort) {
  const meta = new Map(skills.map(s => [s.id, s]));
  const flags = readPedagogyFlags(db);
  const cells = new Map();
  for (const r of db.prepare('SELECT learner_id,skill_id,state FROM skill_mastery').all()) {
    const s = meta.get(r.skill_id);
    if (!s) continue;
    const mode = chooseMode(r.state, s.band, {}, flags);
    const key = s.pillar + '|' + s.band;
    const cell = cells.get(key) || { domain: s.pillar, band: s.band, learners: new Set(), counts: Object.fromEntries(MODES.map(m => [m, 0])) };
    cell.learners.add(r.learner_id);
    cell.counts[mode]++;
    cells.set(key, cell);
  }
  const rows = [...cells.values()]
    .sort((a, b) => (a.domain + a.band).localeCompare(b.domain + b.band))
    .map(c => c.learners.size < minCohort
      ? { domain: c.domain, band: c.band, learners: null, counts: null, hidden: true }
      : { domain: c.domain, band: c.band, learners: c.learners.size, counts: c.counts, hidden: false });
  return { flags, minCohort, rows, unit: 'learner-skill pairs', note: 'Counts show the mode the engine would pick today, in learner-skill pairs (not learners). The runtime does not use it yet. The report cannot show productive_failure or project because authored skills have no conceptual or projectDue field: those modes only come from a caller passing that metadata. Learners with no skill_mastery row are not included.' };
}
