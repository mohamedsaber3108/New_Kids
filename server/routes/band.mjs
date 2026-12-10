// T001 (P-01) routes: the learner's presentation contract and the guardian's band override.
// app.mjs delegates here with the shared helpers; this file never opens a database or reads a session itself.
import { effectiveBand, toContract, validOverride } from '../../src/presentation.js';

export const BAND_FLAG = 'EXPERIENCE_BANDS';

/** Recompute and store learners.experience_band from age, legacy band and override. Returns the band. */
export function syncBand(db, learnerId) {
  const found = getPresentation(db, learnerId);
  if (!found) return null;
  db.prepare('UPDATE learners SET experience_band=? WHERE id=?').run(found.band, learnerId);
  return found.band;
}

/** contracts.d.ts getPresentation(childId): the contract for a child, or null when the child is unknown. */
export function getPresentation(db, learnerId) {
  const row = db.prepare('SELECT age_year,age_band,band_override FROM learners WHERE id=?').get(learnerId);
  if (!row) return null;
  const band = effectiveBand({ ageYear: row.age_year, ageBand: row.age_band, override: row.band_override });
  return { band, override: row.band_override, presentation: toContract(band) };
}

export function bandEnabled(db) {
  return !!db.prepare('SELECT enabled FROM feature_flags WHERE key=?').get(BAND_FLAG)?.enabled;
}

/**
 * Returns true when the request was handled. `h` carries: db, s (session), method, p, req, res,
 * json, fail, body, requireRole, limited, audit, now.
 */
export async function handleBandRoutes(h) {
  const { db, s, method, p, req, res, json, fail, body, requireRole, limited, audit, now } = h;

  if (method === 'GET' && p === '/api/learner/presentation') {
    if (!requireRole(res, s, ['LEARNER'])) return true;
    const found = getPresentation(db, s.learner_id);
    return json(res, 200, { enabled: bandEnabled(db), experienceBand: found?.band ?? null, presentation: found?.presentation ?? null }), true;
  }

  const route = p.match(/^\/api\/guardians\/learners\/([^/]+)\/band-override$/);
  if (method === 'PUT' && route) {
    if (!requireRole(res, s, ['GUARDIAN'])) return true;
    if (limited('band:' + s.user_id, 20)) return fail(res, 429, 'rate_limited'), true;
    const learnerId = route[1];
    if (!db.prepare('SELECT id FROM learners WHERE id=? AND guardian_id=?').get(learnerId, s.user_id)) return fail(res, 403, 'learner_not_linked'), true;
    const b = await body(req);
    if (!b || !validOverride(b.override)) return fail(res, 400, 'invalid_override'), true;
    let band;
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE learners SET band_override=? WHERE id=? AND guardian_id=?').run(b.override, learnerId, s.user_id);
      band = syncBand(db, learnerId);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    audit(s.user_id, 'LEARNER_BAND_OVERRIDE', 'learner', learnerId);
    return json(res, 200, { learnerId, bandOverride: b.override, experienceBand: band, updatedAt: now() }), true;
  }

  if (method === 'PATCH' && p === `/api/admin/feature-flags/${BAND_FLAG}`) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const b = await body(req);
    if (!b || typeof b.enabled !== 'boolean') return fail(res, 400, 'invalid_flag'), true;
    db.prepare('UPDATE feature_flags SET enabled=?,updated_at=? WHERE key=?').run(b.enabled ? 1 : 0, now(), BAND_FLAG);
    audit(s.user_id, 'FEATURE_FLAG_CHANGED', 'feature_flag', BAND_FLAG);
    return json(res, 200, { key: BAND_FLAG, enabled: b.enabled }), true;
  }
  return false;
}
