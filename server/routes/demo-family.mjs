// VP-9: a demo family for the owner, behind the flag DEMO_FAMILY (OFF). One parent and four children, one in each band, with the first
// questions already answered, so every screen can be tried on the live site without making accounts.
//   GET  /api/admin/demo-family   {enabled, exists, email, children}
//   POST /api/admin/demo-family   (flag ON, ADMIN) makes the family if it is missing and sets a NEW password, shown once
// The address is reserved (it can receive no mail), the password is random and only its hash is kept, the family sees every level, and nothing here
// touches a real family. Turning the flag OFF stops the route; the family stays and can be removed in the guardians list.
import {randomBytes} from 'node:crypto';
import {DEMO_EMAIL} from '../billing/plans.mjs';

const CHILDREN = [
  {nickname: 'Demo A (7)', ageYear: 7, band: '7-9'},
  {nickname: 'Demo B (9)', ageYear: 9, band: '7-9'},
  {nickname: 'Demo C (11)', ageYear: 11, band: '10-12'},
  {nickname: 'Demo D (14)', ageYear: 14, band: '13-15'},
];
const PLACEMENT_ANSWERS = [1, 2, 0, 1, 2, 0, 1, 2, 0, 1];

const view = (db) => {
  const g = db.prepare('SELECT id FROM users WHERE email=?').get(DEMO_EMAIL);
  const children = g ? db.prepare('SELECT id,nickname,age_year,age_band,experience_band FROM learners WHERE guardian_id=? ORDER BY age_year').all(g.id) : [];
  return {exists: !!g, email: DEMO_EMAIL, children: children.map(c => ({id: c.id, nickname: c.nickname, ageYear: c.age_year, ageBand: c.age_band, band: c.experience_band}))};
};

/** Makes the demo family (idempotent) and returns the new password. `deps` come from the app. */
export async function makeDemoFamily(deps) {
  const {db, id, now, passwordHashAsync, syncBand, scorePlacement, emit, audit, actor} = deps;
  const password = randomBytes(18).toString('base64url');
  const hash = await passwordHashAsync(password);
  const at = now();
  let g = db.prepare('SELECT id FROM users WHERE email=?').get(DEMO_EMAIL);
  if (g) db.prepare('UPDATE users SET password_hash=?, guardian_approved_at=COALESCE(guardian_approved_at,?), email_verified_at=COALESCE(email_verified_at,?) WHERE id=?').run(hash, at, at, g.id);
  else {
    const gid = id();
    db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,guardian_approved_at,email_verified_at,created_at) VALUES(?,?,?,?,?,?,?,?)').run(gid, 'GUARDIAN', DEMO_EMAIL, hash, 'Demo Family', at, at, at);
    g = {id: gid};
  }
  const have = new Set(db.prepare('SELECT age_year FROM learners WHERE guardian_id=?').all(g.id).map(r => r.age_year));
  for (const c of CHILDREN) {
    if (have.has(c.ageYear)) continue;
    const lid = id();
    db.prepare('INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES(?,?,?,?,?,?)').run(lid, g.id, c.nickname, c.band, c.ageYear, at);
    syncBand(db, lid);
    db.prepare('INSERT INTO learner_preferences VALUES(?,?,?) ON CONFLICT(learner_id) DO NOTHING').run(lid, JSON.stringify({language: 'ar', interest: 'coding', goal: 'explore', build: 'game', companion: 'azouz', completed: true}), at);
    if (!db.prepare('SELECT 1 FROM placements WHERE learner_id=?').get(lid)) {
      const result = scorePlacement(PLACEMENT_ANSWERS, c.band);
      db.prepare('INSERT INTO placements VALUES(?,?,?,?)').run(lid, JSON.stringify(PLACEMENT_ANSWERS), JSON.stringify(result), at);
      emit(lid, {verb: 'completed', objectType: 'placement', objectId: 'placement', source: 'placement', dedupeKey: 'placement'});
    }
  }
  audit(actor, 'DEMO_FAMILY_READY', 'user', g.id);
  return {password, ...view(db)};
}

/** h: db, s, method, p, res, json, fail, requireRole, flagOn, limited, + the deps of makeDemoFamily */
export async function handleDemoFamilyRoutes(h) {
  const {db, s, method, p, res, json, fail, requireRole, flagOn, limited} = h;
  if (p !== '/api/admin/demo-family') return false;
  if (!requireRole(res, s, ['ADMIN'])) return true;
  res.setHeader('Cache-Control', 'no-store');
  if (method === 'GET') return json(res, 200, {enabled: flagOn('DEMO_FAMILY'), ...view(db)}), true;
  if (method !== 'POST') return fail(res, 405, 'method_not_allowed'), true;
  if (!flagOn('DEMO_FAMILY')) return fail(res, 404, 'not_found'), true;
  if (limited('demo-family:' + s.user_id, 6)) return fail(res, 429, 'rate_limited'), true;
  return json(res, 200, await makeDemoFamily({...h, actor: s.user_id})), true;
}
