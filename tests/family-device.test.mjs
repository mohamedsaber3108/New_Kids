// VP-1: sign-up that works without a person in the middle (a verified email approves the parent), the consent step when a child is added (flag CHILD_CONSENT_STEP),
// and a child's own sign-in on the family device (code, lock, no parent area).
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {migrations, rollbackMigration, runMigrations} from '../server/migrate.mjs';
import {weakCode} from '../server/routes/family.mjs';

const PW = 'Guardian-Password-123';
async function start({mail = true} = {}) {
  const mails = [];
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: mail ? 'http://kids.test' : '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123', ...(mail ? {emailSender: async m => { mails.push(m); }} : {})});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: mail ? 'http://kids.test' : base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    const setCookie = res.headers.getSetCookie?.() || [];
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0], setCookie};
  };
  const flag = (key, on) => app.db.prepare('UPDATE feature_flags SET enabled=? WHERE key=?').run(on ? 1 : 0, key);
  return {app, call, mails, flag, stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}
const register = async (t, email) => {
  const r = await t.call('/api/auth/register', {method: 'POST', body: {email, password: PW, displayName: 'Parent'}});
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.cookie;
};
const tokenOf = (t, email) => { const m = [...t.mails].reverse().find(x => x.to === email && x.verificationUrl); return m && new URL(m.verificationUrl).searchParams.get('token'); };
/** A parent that is verified and approved (the way the app does it now), with one child. */
async function family(t, email = 'p@example.test', {code} = {}) {
  const cookie = await register(t, email);
  const verified = await t.call('/api/auth/verify-email', {method: 'POST', body: {token: tokenOf(t, email)}});
  assert.equal(verified.status, 200);
  const kid = await t.call('/api/guardians/learners', {method: 'POST', cookie, body: {nickname: 'Mango', ageYear: 9}});
  assert.equal(kid.status, 201, JSON.stringify(kid.data));
  if (code) assert.equal((await t.call('/api/guardians/learners/' + kid.data.id + '/code', {method: 'PUT', cookie, body: {code, password: PW}})).status, 200);
  return {cookie, learnerId: kid.data.id};
}
const deviceFor = async (t, cookie) => {
  const r = await t.call('/api/guardians/family-device', {method: 'POST', cookie, body: {password: PW}});
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.setCookie.find(c => c.startsWith('kids_family=')).split(';')[0];
};

test('migration 29 adds family_devices and learner_codes, and it rolls back and comes back', async () => {
  assert.ok(migrations.some(m => m.version === 29 && m.name === 'family_device' && typeof m.down === 'function'));
  const t = await start();
  try {
    for (const table of ['family_devices', 'learner_codes']) assert.ok(t.app.db.prepare('SELECT 1 FROM sqlite_master WHERE name=?').get(table), table);
    assert.equal(rollbackMigration(t.app.db, 29), true);
    assert.ok(!t.app.db.prepare("SELECT 1 FROM sqlite_master WHERE name='learner_codes'").get());
    assert.deepEqual(runMigrations(t.app.db), [29]);
  } finally { await t.stop(); }
});

// ---------------------------------------------------------------- the email is the approval

test('a verified email approves the parent: the parent can add a child with no staff step', async () => {
  const t = await start();
  try {
    const cookie = await register(t, 'a@example.test');
    assert.equal((await t.call('/api/auth/me', {cookie})).data.guardianApproved, false);
    assert.equal((await t.call('/api/guardians/learners', {method: 'POST', cookie, body: {nickname: 'Mango', ageYear: 9}})).data.error, 'email_verification_required');
    assert.equal((await t.call('/api/auth/verify-email', {method: 'POST', body: {token: tokenOf(t, 'a@example.test')}})).status, 200);
    assert.equal((await t.call('/api/auth/me', {cookie})).data.guardianApproved, true);
    assert.equal((await t.call('/api/guardians/learners', {method: 'POST', cookie, body: {nickname: 'Mango', ageYear: 9}})).status, 201);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM audit WHERE action='GUARDIAN_APPROVED_BY_EMAIL'").get().n, 1);
  } finally { await t.stop(); }
});

test('flag GUARDIAN_MANUAL_APPROVAL ON: the email is checked but a staff member still has to approve', async () => {
  const t = await start();
  try {
    t.flag('GUARDIAN_MANUAL_APPROVAL', true);
    const cookie = await register(t, 'b@example.test');
    assert.equal((await t.call('/api/auth/verify-email', {method: 'POST', body: {token: tokenOf(t, 'b@example.test')}})).status, 200);
    assert.equal((await t.call('/api/auth/me', {cookie})).data.guardianApproved, false);
    assert.equal((await t.call('/api/guardians/learners', {method: 'POST', cookie, body: {nickname: 'Mango', ageYear: 9}})).data.error, 'guardian_approval_required');
  } finally { await t.stop(); }
});

test('no email service on the server: nothing changes, the parent still waits for a staff member (never approved without a checked email)', async () => {
  const t = await start({mail: false});
  try {
    const cookie = await register(t, 'c@example.test');
    const me = (await t.call('/api/auth/me', {cookie})).data;
    assert.equal(me.guardianApproved, false);
    assert.equal((await t.call('/api/guardians/learners', {method: 'POST', cookie, body: {nickname: 'Mango', ageYear: 9}})).data.error, 'guardian_approval_required');
    assert.equal((await t.call('/api/auth/verify-email', {method: 'POST', body: {token: 'x'.repeat(40)}})).status, 400);
  } finally { await t.stop(); }
});

// ---------------------------------------------------------------- the consent step

test('flag CHILD_CONSENT_STEP OFF (default): a child is added as before. ON: a tick and the parent password are needed, and the proof is in the audit', async () => {
  const t = await start();
  try {
    const f = await family(t, 'd@example.test');
    t.flag('CHILD_CONSENT_STEP', true);
    const add = body => t.call('/api/guardians/learners', {method: 'POST', cookie: f.cookie, body: {nickname: 'Pear', ageYear: 8, ...body}});
    assert.equal((await add({})).data.error, 'consent_required');
    assert.equal((await add({consent: true})).data.error, 'invalid_password');
    assert.equal((await add({consent: true, password: 'Wrong-Password-123'})).data.error, 'invalid_password');
    assert.equal((await add({consent: false, password: PW})).data.error, 'consent_required');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learners').get().n, 1, 'nothing was added');
    const ok = await add({consent: true, password: PW});
    assert.equal(ok.status, 201);
    const line = t.app.db.prepare("SELECT target_id FROM audit WHERE action='CHILD_CONSENT_GIVEN'").get();
    assert.equal(line.target_id, ok.data.id);
    assert.ok(!JSON.stringify(t.app.db.prepare('SELECT * FROM audit').all()).includes(PW), 'the password is nowhere');
  } finally { await t.stop(); }
});

// ---------------------------------------------------------------- the family device

test('codes: only four digits, and the easy ones are refused', () => {
  for (const c of ['0000', '1111', '1234', '4321', '9876', '123', '12345', 'abcd', '']) assert.equal(weakCode(c), true, c);
  for (const c of ['1357', '2580', '4827', '0912']) assert.equal(weakCode(c), false, c);
});

test('a parent sets a code and a family device; the child opens their own space with the code and never gets the parent area', async () => {
  const t = await start();
  try {
    const f = await family(t, 'e@example.test', {code: '4827'});
    const device = await deviceFor(t, f.cookie);
    const list = await t.call('/api/family/children', {cookie: device});
    assert.deepEqual(list.data.children.map(c => [c.nickname, c.hasCode, c.codeKind]), [['Mango', true, 'digits']]);
    assert.equal(JSON.stringify(list.data).includes('4827'), false);
    const entered = await t.call('/api/family/enter', {method: 'POST', cookie: device, body: {learnerId: f.learnerId, code: '4827'}});
    assert.equal(entered.status, 200); assert.equal(entered.data.role, 'LEARNER');
    const kid = entered.cookie + '; ' + device;
    const me = (await t.call('/api/auth/me', {cookie: kid})).data;
    assert.equal(me.role, 'LEARNER'); assert.equal(me.learnerId, f.learnerId);
    // a child session is not a parent session
    assert.equal((await t.call('/api/guardians/learners', {method: 'POST', cookie: kid, body: {nickname: 'X', ageYear: 9}})).status, 403);
    assert.equal((await t.call('/api/guardians/family-device', {method: 'DELETE', cookie: kid})).status, 403);
    assert.equal((await t.call('/api/guardians/learners/' + f.learnerId + '/code', {method: 'PUT', cookie: kid, body: {code: '2580', password: PW}})).status, 403);
    // back to "who is learning?"
    assert.equal((await t.call('/api/family/switch', {method: 'POST', cookie: kid})).status, 200);
    assert.equal((await t.call('/api/auth/me', {cookie: kid})).data.authenticated, false);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM audit WHERE action='CHILD_SIGNED_IN_FAMILY_DEVICE'").get().n, 1);
  } finally { await t.stop(); }
});

test('a wrong code is counted; five in a row lock that child for fifteen minutes; the right code works again after the lock', async () => {
  const t = await start();
  try {
    const f = await family(t, 'f@example.test', {code: '4827'});
    const device = await deviceFor(t, f.cookie);
    const enter = code => t.call('/api/family/enter', {method: 'POST', cookie: device, body: {learnerId: f.learnerId, code}});
    for (let i = 0; i < 4; i++) assert.equal((await enter('1357')).data.error, 'wrong_code');
    assert.equal((await enter('1357')).data.error, 'wrong_code');
    assert.equal((await enter('4827')).data.error, 'code_locked', 'the right code is refused while locked');
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM audit WHERE action='CHILD_CODE_LOCKED'").get().n, 1);
    t.app.db.prepare('UPDATE learner_codes SET locked_until=? WHERE learner_id=?').run(Date.now() - 1, f.learnerId);
    assert.equal((await enter('4827')).status, 200);
    // a right code resets the count
    await t.call('/api/auth/logout', {method: 'POST'});
    for (let i = 0; i < 3; i++) await enter('1357');
    assert.equal((await enter('4827')).status, 200);
    assert.equal(t.app.db.prepare('SELECT failed FROM learner_codes').get().failed, 0);
  } finally { await t.stop(); }
});

test('what a device can and cannot do: no cookie, a made-up cookie, another family, a child with no code, a revoked device', async () => {
  const t = await start();
  try {
    const f = await family(t, 'g@example.test', {code: '4827'});
    const other = await family(t, 'h@example.test');
    const device = await deviceFor(t, f.cookie);
    assert.equal((await t.call('/api/family/children')).status, 401);
    assert.equal((await t.call('/api/family/children', {cookie: 'kids_family=' + 'a'.repeat(43)})).status, 401);
    assert.equal((await t.call('/api/family/enter', {method: 'POST', body: {learnerId: f.learnerId, code: '4827'}})).status, 401);
    assert.equal((await t.call('/api/family/enter', {method: 'POST', cookie: device, body: {learnerId: other.learnerId, code: '4827'}})).status, 404, 'a child of another family');
    assert.equal((await t.call('/api/family/enter', {method: 'POST', cookie: device, body: {learnerId: f.learnerId, code: 'abcd'}})).data.error, 'invalid_code');
    const second = await t.call('/api/guardians/learners', {method: 'POST', cookie: f.cookie, body: {nickname: 'Pear', ageYear: 8}});
    assert.equal((await t.call('/api/family/enter', {method: 'POST', cookie: device, body: {learnerId: second.data.id, code: '4827'}})).data.error, 'code_not_set');
    // a parent password is needed to set up a device and a code
    assert.equal((await t.call('/api/guardians/family-device', {method: 'POST', cookie: f.cookie, body: {password: 'Wrong-Password-123'}})).data.error, 'invalid_password');
    assert.equal((await t.call('/api/guardians/learners/' + f.learnerId + '/code', {method: 'PUT', cookie: f.cookie, body: {code: '2580'}})).data.error, 'invalid_password');
    assert.equal((await t.call('/api/guardians/learners/' + f.learnerId + '/code', {method: 'PUT', cookie: f.cookie, body: {code: '1111', password: PW}})).data.error, 'code_too_easy');
    // another parent cannot set my child's code
    assert.equal((await t.call('/api/guardians/learners/' + f.learnerId + '/code', {method: 'PUT', cookie: other.cookie, body: {code: '2580', password: PW}})).status, 404);
    // the code is stored as a hash
    assert.ok(!JSON.stringify(t.app.db.prepare('SELECT * FROM learner_codes').all()).includes('4827'));
    assert.ok(!JSON.stringify(t.app.db.prepare('SELECT * FROM family_devices').all()).includes(device.split('=')[1]), 'only the hash of the device token is stored');
    // revoke every device of the parent
    assert.equal((await t.call('/api/guardians/family-device', {method: 'DELETE', cookie: f.cookie})).status, 200);
    assert.equal((await t.call('/api/family/children', {cookie: device})).status, 401);
    // removing a code
    assert.equal((await t.call('/api/guardians/learners/' + f.learnerId + '/code', {method: 'DELETE', cookie: f.cookie})).status, 200);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learner_codes').get().n, 0);
  } finally { await t.stop(); }
});

test('deleting a child removes the code; an expired device is refused', async () => {
  const t = await start();
  try {
    const f = await family(t, 'i@example.test', {code: '4827'});
    const device = await deviceFor(t, f.cookie);
    t.app.db.prepare('UPDATE family_devices SET expires_at=?').run(Date.now() - 1);
    assert.equal((await t.call('/api/family/children', {cookie: device})).status, 401, 'expired');
    t.app.db.prepare('DELETE FROM learners WHERE id=?').run(f.learnerId);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learner_codes').get().n, 0);
  } finally { await t.stop(); }
});

test('an expired, used or made-up verification link approves nobody', async () => {
  const t = await start();
  try {
    const cookie = await register(t, 'j@example.test');
    const token = tokenOf(t, 'j@example.test');
    t.app.db.prepare('UPDATE email_verifications SET expires_at=?').run(Date.now() - 1);
    assert.equal((await t.call('/api/auth/verify-email', {method: 'POST', body: {token}})).data.error, 'invalid_or_expired_token');
    assert.equal((await t.call('/api/auth/verify-email', {method: 'POST', body: {token: 'z'.repeat(43)}})).status, 400);
    assert.equal((await t.call('/api/auth/me', {cookie})).data.guardianApproved, false);
    // a new link (resend) works once, and the second use fails
    assert.equal((await t.call('/api/auth/verify-email/resend', {method: 'POST', cookie, body: {}})).status, 200);
    const fresh = tokenOf(t, 'j@example.test');
    assert.notEqual(fresh, token);
    assert.equal((await t.call('/api/auth/verify-email', {method: 'POST', body: {token: fresh}})).status, 200);
    assert.equal((await t.call('/api/auth/verify-email', {method: 'POST', body: {token: fresh}})).status, 400);
    assert.equal((await t.call('/api/auth/me', {cookie})).data.guardianApproved, true);
  } finally { await t.stop(); }
});

// ---------------------------------------------------------------- review round 1

test('a burst of parallel wrong codes cannot get past the lock: at most five are judged, the rest are refused', async () => {
  const t = await start();
  try {
    const f = await family(t, 'k@example.test', {code: '4827'});
    const device = await deviceFor(t, f.cookie);
    const tries = await Promise.all(Array.from({length: 20}, () => t.call('/api/family/enter', {method: 'POST', cookie: device, body: {learnerId: f.learnerId, code: '1357'}})));
    const judged = tries.filter(r => r.data.error === 'wrong_code').length;
    assert.ok(judged <= 5, 'judged wrong: ' + judged);
    assert.ok(tries.every(r => ['wrong_code', 'code_locked'].includes(r.data.error)), JSON.stringify(tries.map(r => r.data.error)));
    assert.equal((await t.call('/api/family/enter', {method: 'POST', cookie: device, body: {learnerId: f.learnerId, code: '4827'}})).data.error, 'code_locked', 'the right code waits too');
  } finally { await t.stop(); }
});

test('each lock is longer than the one before (15 minutes, 1 hour, 24 hours); a right code or a new code starts again', async () => {
  const t = await start();
  try {
    const f = await family(t, 'l@example.test', {code: '4827'});
    const device = await deviceFor(t, f.cookie);
    const enter = code => t.call('/api/family/enter', {method: 'POST', cookie: device, body: {learnerId: f.learnerId, code}});
    const lockFor = async () => { for (let i = 0; i < 5; i++) await enter('1357'); const row = t.app.db.prepare('SELECT locked_until,lock_level FROM learner_codes').get(); return [Math.round((row.locked_until - Date.now()) / 60000), row.lock_level]; };
    const free = () => t.app.db.prepare('UPDATE learner_codes SET locked_until=0').run();
    const [m1] = await lockFor(); free();
    const [m2] = await lockFor(); free();
    const [m3, level] = await lockFor(); free();
    assert.deepEqual([m1, m2, m3, level], [15, 60, 1440, 3]);
    const [m4] = await lockFor(); free();
    assert.equal(m4, 1440, 'the longest lock stays at a day');
    assert.equal((await enter('4827')).status, 200);
    assert.equal(t.app.db.prepare('SELECT lock_level FROM learner_codes').get().lock_level, 0, 'a right code starts again');
    await lockFor(); assert.equal(t.app.db.prepare('SELECT lock_level FROM learner_codes').get().lock_level, 1);
    assert.equal((await t.call('/api/guardians/learners/' + f.learnerId + '/code', {method: 'PUT', cookie: f.cookie, body: {code: '2580', password: PW}})).status, 200);
    assert.deepEqual({...t.app.db.prepare('SELECT lock_level,locked_until,failed FROM learner_codes').get()}, {lock_level: 0, locked_until: 0, failed: 0}, 'the parent clears a lock by setting the code again');
  } finally { await t.stop(); }
});

test('switching the devices off signs the children out; a password reset or change switches the devices off; a child session on a device is short', async () => {
  const t = await start();
  try {
    const f = await family(t, 'm@example.test', {code: '4827'});
    const device = await deviceFor(t, f.cookie);
    const entered = await t.call('/api/family/enter', {method: 'POST', cookie: device, body: {learnerId: f.learnerId, code: '4827'}});
    const row = t.app.db.prepare('SELECT expires_at FROM sessions WHERE learner_id=?').get(f.learnerId);
    assert.ok(row.expires_at - Date.now() <= 12 * 3600000 + 5000, 'twelve hours at most');
    assert.equal((await t.call('/api/auth/me', {cookie: entered.cookie})).data.role, 'LEARNER');
    assert.equal((await t.call('/api/guardians/family-device', {method: 'DELETE', cookie: f.cookie})).status, 200);
    assert.equal((await t.call('/api/auth/me', {cookie: entered.cookie})).data.authenticated, false, 'the child is signed out with the device');
    // a reset of the password switches the devices off
    const device2 = await deviceFor(t, f.cookie);
    assert.equal((await t.call('/api/family/children', {cookie: device2})).status, 200);
    t.app.db.prepare('INSERT INTO password_resets VALUES(?,?,?,?)').run(createHash('sha256').update('r'.repeat(43)).digest('hex'), (t.app.db.prepare("SELECT id FROM users WHERE email='m@example.test'").get()).id, Date.now() + 60000, new Date().toISOString());
    assert.equal((await t.call('/api/auth/reset-password', {method: 'POST', body: {token: 'r'.repeat(43), password: 'A-New-Password-12345'}})).status, 200);
    assert.equal((await t.call('/api/family/children', {cookie: device2})).status, 401, 'a stolen device does not survive a password reset');
  } finally { await t.stop(); }
});

test('a wrong password on the consent step is audited, and the password is not', async () => {
  const t = await start();
  try {
    const f = await family(t, 'n@example.test');
    t.flag('CHILD_CONSENT_STEP', true);
    await t.call('/api/guardians/learners', {method: 'POST', cookie: f.cookie, body: {nickname: 'Pear', ageYear: 8, consent: true, password: 'Wrong-Password-123'}});
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM audit WHERE action='CHILD_CONSENT_PASSWORD_FAILED'").get().n, 1);
    assert.ok(!JSON.stringify(t.app.db.prepare('SELECT * FROM audit').all()).includes('Wrong-Password-123'));
  } finally { await t.stop(); }
});
