// T017: shared helper for the admin tests (not a test file: npm test only runs tests/*.test.mjs).
// Starts the real app on a random port, makes staff accounts of any role, and offers fetch helpers with the Origin header on writes.
import {randomBytes, randomUUID, createHash} from 'node:crypto';
import {createApp} from '../server/app.mjs';

export const ADMIN_PW = 'Admin-Password-Long-123';

export async function startAdminApp(options = {}) {
  const app = createApp({
    database: ':memory:', secureCookies: false, publicOrigin: options.publicOrigin ?? '', adminEmail: 'admin@example.test', adminPassword: ADMIN_PW,
    vaultKey: 'vaultKey' in options ? options.vaultKey : randomBytes(32), emailSender: options.emailSender ?? null, aiGuide: options.aiGuide ?? null, ...(options.generatorDefinitions ? {generatorDefinitions: options.generatorDefinitions} : {}),
    ...(options.fetchImpl ? {fetchImpl: options.fetchImpl} : {}), ...(options.paymentsEnv ? {paymentsEnv: options.paymentsEnv} : {}),
  });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie, origin = true} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body !== undefined ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' && origin ? {Origin: typeof origin === 'string' ? origin : base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body !== undefined ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0], headers: res.headers};
  };
  const hash = app.db.prepare("SELECT password_hash FROM users WHERE email='admin@example.test'").get().password_hash;
  const emailOf = role => 'staff-' + role.toLowerCase() + '@example.test';
  const addStaff = role => {
    app.db.prepare('INSERT OR IGNORE INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('u-' + role, role === 'SAFETY_MODERATOR' ? 'MODERATOR' : 'ADMIN', emailOf(role), hash, role, new Date().toISOString());
    app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run('u-' + role, role, 'x', new Date().toISOString());
  };
  const staff = async role => { addStaff(role); return (await call('/api/auth/login', {method: 'POST', body: {email: emailOf(role), password: ADMIN_PW}})).cookie; };
  const flag = (key, on) => app.db.prepare('UPDATE feature_flags SET enabled=? WHERE key=?').run(on ? 1 : 0, key);
  /** A guardian with one child, both signed in, made directly in the database (no email or approval flow needed). */
  const mintLearner = ({liveAi = false} = {}) => {
    const at = new Date().toISOString(), gid = randomUUID(), lid = randomUUID(), h = t => createHash('sha256').update(t).digest('hex');
    const learnerToken = randomBytes(32).toString('base64url'), guardianToken = randomBytes(32).toString('base64url');
    app.db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,guardian_approved_at,created_at) VALUES(?,?,?,?,?,?,?)').run(gid, 'GUARDIAN', gid + '@example.test', 'x', 'Parent Name', at, at);
    app.db.prepare('INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES(?,?,?,?,?,?)').run(lid, gid, 'Secret Nickname', '10-12', 10, at);
    if (liveAi) app.db.prepare('INSERT INTO learner_controls(learner_id,guides_enabled,voice_enabled,live_ai_allowed,updated_at) VALUES(?,1,1,1,?)').run(lid, at);
    app.db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(h(learnerToken), gid, lid, Date.now() + 3600_000, at);
    app.db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(h(guardianToken), gid, null, Date.now() + 3600_000, at);
    return {guardianId: gid, learnerId: lid, learner: 'kids_session=' + learnerToken, guardian: 'kids_session=' + guardianToken};
  };
  return {app, base, call, staff, addStaff, flag, mintLearner, stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}
