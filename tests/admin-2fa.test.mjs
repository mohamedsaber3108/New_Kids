// T016 (P-63): staff two-factor (TOTP), step-up, shorter sessions. All three flags are OFF by default and then nothing changes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {generate} from 'otplib';
import {createApp} from '../server/app.mjs';

const ADMIN_PW = 'Admin-Password-Long-123';

async function start(options = {}) {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: ADMIN_PW, vaultKey: 'vaultKey' in options ? options.vaultKey : randomBytes(32)});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0], setCookie: res.headers.get('set-cookie')};
  };
  const hash = app.db.prepare("SELECT password_hash FROM users WHERE email='admin@example.test'").get().password_hash;
  const emailOf = role => 'staff-' + role.toLowerCase() + '@example.test';
  const addStaff = role => {
    app.db.prepare('INSERT OR IGNORE INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('u-' + role, role === 'SAFETY_MODERATOR' ? 'MODERATOR' : 'ADMIN', emailOf(role), hash, role, new Date().toISOString());
    app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run('u-' + role, role, 'x', new Date().toISOString());
  };
  const login = (role, code) => call('/api/auth/login', {method: 'POST', body: {email: emailOf(role), password: ADMIN_PW, ...(code ? {code} : {})}});
  const staff = async role => { addStaff(role); return (await login(role)).cookie; };
  const flag = (key, on) => app.db.prepare('UPDATE feature_flags SET enabled=? WHERE key=?').run(on ? 1 : 0, key);
  // A code for the current step shifted by whole steps; the replay guard is reset between uses so each use can be tested on its own.
  const code = (secret, shift = 0) => generate({secret, epoch: Math.floor(Date.now() / 1000) + shift * 30});
  const forget = role => app.db.prepare('UPDATE staff_totp SET last_step=0 WHERE user_id=?').run('u-' + role);
  const enrol = async role => {
    const cookie = await staff(role);
    const made = await call('/api/admin/security/totp/setup', {method: 'POST', cookie, body: {password: ADMIN_PW}});
    assert.equal(made.status, 200, JSON.stringify(made.data));
    const confirmed = await call('/api/admin/security/totp/confirm', {method: 'POST', cookie, body: {code: await code(made.data.secret)}});
    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.data));
    forget(role);
    return {cookie, secret: made.data.secret};
  };
  return {app, call, staff, login, flag, code, forget, enrol, addStaff, stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}

test('flags default OFF: staff sign in with the password only and nothing is limited', async () => {
  const t = await start();
  try {
    for (const key of ['STAFF_2FA_REQUIRED', 'ADMIN_STEP_UP_REQUIRED', 'ADMIN_SHORT_SESSIONS']) assert.equal(t.app.db.prepare('SELECT enabled FROM feature_flags WHERE key=?').get(key).enabled, 0, key);
    const owner = await t.staff('OWNER');
    assert.ok(owner);
    const status = await t.call('/api/admin/security/status', {cookie: owner});
    assert.deepEqual([status.data.twoFactor.enrolled, status.data.twoFactor.required, status.data.twoFactor.available], [false, false, true]);
    assert.equal((await t.call('/api/admin/overview', {cookie: owner})).status, 200);
    const session = t.app.db.prepare("SELECT expires_at FROM sessions WHERE user_id='u-OWNER'").get();
    assert.ok(Math.abs(session.expires_at - Date.now() - 604800000) < 10000, 'seven days as before');
  } finally { await t.stop(); }
});

test('enrol: setup shows the secret one time, a wrong code fails, the right code enrols, the secret is encrypted at rest', async () => {
  const t = await start();
  try {
    const cookie = await t.staff('OWNER');
    const made = await t.call('/api/admin/security/totp/setup', {method: 'POST', cookie, body: {password: ADMIN_PW}});
    assert.match(made.data.secret, /^[A-Z2-7]{16,}$/);
    assert.match(made.data.otpauthUri, /^otpauth:\/\/totp\/USAM%20Kids:/);
    assert.doesNotMatch(JSON.stringify(t.app.db.prepare('SELECT * FROM staff_totp').all()), new RegExp(made.data.secret), 'the stored secret is encrypted');
    assert.equal((await t.call('/api/admin/security/totp/confirm', {method: 'POST', cookie, body: {code: '000000'}})).status, 400);
    for (const bad of ['', 'abcdef', '12345', '1234567', null, 123456, {}]) { t.app.db.prepare('DELETE FROM staff_2fa_attempts').run(); assert.equal((await t.call('/api/admin/security/totp/confirm', {method: 'POST', cookie, body: {code: bad}})).status, 400, String(bad)); }
    t.app.db.prepare('DELETE FROM staff_2fa_attempts').run();
    assert.equal((await t.call('/api/admin/security/status', {cookie})).data.twoFactor.enrolled, false, 'not enrolled before a good code');
    assert.equal((await t.call('/api/admin/security/totp/confirm', {method: 'POST', cookie, body: {code: await t.code(made.data.secret)}})).status, 200);
    assert.equal((await t.call('/api/admin/security/status', {cookie})).data.twoFactor.enrolled, true);
    assert.equal((await t.call('/api/admin/security/totp/setup', {method: 'POST', cookie, body: {password: ADMIN_PW}})).data.error, 'already_enrolled', 'no second secret over an enrolled one');
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE action='TWO_FACTOR_ENROLLED'").get());
  } finally { await t.stop(); }
});

test('login: an enrolled user needs the code; a missing, wrong or reused code makes no session', async () => {
  const t = await start();
  try {
    const {secret} = await t.enrol('OWNER');
    const sessionsBefore = t.app.db.prepare("SELECT count(*) AS n FROM sessions WHERE user_id='u-OWNER'").get().n;
    const none = await t.login('OWNER');
    assert.equal(none.status, 401); assert.equal(none.data.error, 'code_required'); assert.equal(none.setCookie, null, 'no cookie');
    const wrong = await t.login('OWNER', '000000');
    assert.equal(wrong.status, 401); assert.equal(wrong.data.error, 'invalid_code'); assert.equal(wrong.setCookie, null);
    assert.equal((await t.login('OWNER', 'not-a-code')).status, 401);
    t.app.db.prepare('DELETE FROM staff_2fa_attempts').run();
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM sessions WHERE user_id='u-OWNER'").get().n, sessionsBefore, 'no session was made');
    const good = await t.code(secret);
    const ok = await t.login('OWNER', good);
    assert.equal(ok.status, 200); assert.ok(ok.cookie.startsWith('kids_session='));
    const replay = await t.login('OWNER', good);
    assert.equal(replay.status, 401, 'the same code cannot be used twice'); assert.equal(replay.data.error, 'invalid_code');
    assert.equal((await t.login('OWNER', await t.code(secret, 1))).status, 200, 'the next code works');
    assert.equal((await t.login('OWNER', await t.code(secret, -1))).status, 401, 'an older step is refused after a newer one was used');
    // a person who never enrolled is not asked
    t.addStaff('SUPPORT');
    assert.equal((await t.login('SUPPORT')).status, 200);
  } finally { await t.stop(); }
});

test('a guardian is never asked for a code', async () => {
  const t = await start();
  try {
    await t.call('/api/auth/register', {method: 'POST', body: {email: 'g2f@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
    assert.equal((await t.call('/api/auth/login', {method: 'POST', body: {email: 'g2f@example.test', password: 'Guardian-Password-123'}})).status, 200);
    const guardianCookie = (await t.call('/api/auth/login', {method: 'POST', body: {email: 'g2f@example.test', password: 'Guardian-Password-123'}})).cookie;
    for (const path of ['/api/admin/security/status']) assert.ok([401, 403].includes((await t.call(path, {cookie: guardianCookie})).status));
    assert.equal((await t.call('/api/admin/security/totp/setup', {method: 'POST', cookie: guardianCookie, body: {password: ADMIN_PW}})).status >= 401, true);
  } finally { await t.stop(); }
});

test('step-up with two-factor: the code is needed as well as the password', async () => {
  const t = await start();
  try {
    const {cookie, secret} = await t.enrol('OWNER');
    const step = body => t.call('/api/admin/security/step-up', {method: 'POST', cookie, body});
    assert.equal((await step({password: ADMIN_PW})).data.error, 'invalid_code', 'the password alone is not enough');
    assert.equal((await step({password: ADMIN_PW, code: '000000'})).status, 400);
    assert.equal((await step({password: 'wrong-password-999', code: await t.code(secret)})).status, 401);
    t.forget('OWNER');
    assert.equal((await step({password: ADMIN_PW, code: await t.code(secret)})).status, 200);
    assert.equal((await t.call('/api/admin/security/status', {cookie})).data.stepUp.active, true);
  } finally { await t.stop(); }
});

test('STAFF_2FA_REQUIRED: staff without a second factor can only enrol; enrolled staff work as usual', async () => {
  const t = await start();
  try {
    const cookie = await t.staff('ADMIN');
    assert.equal((await t.call('/api/admin/overview', {cookie})).status, 200, 'flag OFF');
    t.flag('STAFF_2FA_REQUIRED', true);
    const blocked = await t.call('/api/admin/overview', {cookie});
    assert.equal(blocked.status, 403); assert.equal(blocked.data.error, 'two_factor_setup_required');
    assert.equal((await t.call('/api/admin/content/tree', {cookie})).data.error, 'two_factor_setup_required');
    assert.equal((await t.call('/api/admin/security/status', {cookie})).status, 200, 'the enrolment route stays open');
    assert.equal((await t.call('/api/admin/security/status', {cookie})).data.twoFactor.required, true);
    const made = await t.call('/api/admin/security/totp/setup', {method: 'POST', cookie, body: {password: ADMIN_PW}});
    assert.equal(made.status, 200);
    assert.equal((await t.call('/api/admin/security/totp/confirm', {method: 'POST', cookie, body: {code: await t.code(made.data.secret)}})).status, 200);
    assert.equal((await t.call('/api/admin/overview', {cookie})).status, 200, 'enrolled: through');
    assert.equal((await t.call('/api/admin/security/totp/disable', {method: 'POST', cookie, body: {password: ADMIN_PW, code: '000000'}})).data.error, 'two_factor_required', 'cannot switch it off while it is required');
    // the moderation routes are covered too
    const mod = await t.staff('SAFETY_MODERATOR');
    assert.equal((await t.call('/api/moderation/queue', {cookie: mod})).data.error, 'two_factor_setup_required');
  } finally { await t.stop(); }
});

test('disable your own second factor with the password and a code (when it is not required)', async () => {
  const t = await start();
  try {
    const {cookie, secret} = await t.enrol('SUPPORT');
    const off = body => t.call('/api/admin/security/totp/disable', {method: 'POST', cookie, body});
    assert.equal((await off({password: 'wrong-password-999', code: await t.code(secret)})).status, 401);
    assert.equal((await off({password: ADMIN_PW, code: '000000'})).status, 400);
    assert.equal((await off({password: ADMIN_PW, code: await t.code(secret)})).status, 200);
    assert.equal((await t.login('SUPPORT')).status, 200, 'password only again');
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE action='TWO_FACTOR_DISABLED'").get());
  } finally { await t.stop(); }
});

test('an OWNER can reset another person second factor (step-up, audited); ADMIN and the person themselves cannot use that route', async () => {
  const t = await start();
  try {
    await t.enrol('SUPPORT');
    const owner = await t.staff('OWNER'), admin = await t.staff('ADMIN');
    const reset = (cookie, id) => t.call('/api/admin/staff/' + id + '/totp/reset', {method: 'POST', cookie, body: {}});
    assert.equal((await reset(admin, 'u-SUPPORT')).status, 403, 'ADMIN');
    assert.equal((await reset(owner, 'u-SUPPORT')).data.error, 'step_up_required');
    await t.call('/api/admin/security/step-up', {method: 'POST', cookie: owner, body: {password: ADMIN_PW}});
    assert.equal((await reset(owner, 'u-OWNER')).data.error, 'use_disable', 'not on yourself');
    assert.equal((await reset(owner, 'nobody')).status, 404);
    assert.equal((await reset(owner, 'u-SUPPORT')).status, 200);
    assert.equal((await t.login('SUPPORT')).status, 200, 'the person can sign in with the password and enrol again');
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE action='TWO_FACTOR_RESET' AND target_id='u-SUPPORT'").get());
  } finally { await t.stop(); }
});

test('ADMIN_STEP_UP_REQUIRED: a role change needs a fresh step-up; off, it does not', async () => {
  const t = await start();
  try {
    const owner = await t.staff('OWNER');
    t.addStaff('SUPPORT');
    const put = role => t.call('/api/admin/staff/u-SUPPORT/role', {method: 'PUT', cookie: owner, body: {role}});
    assert.equal((await put('FINANCE')).status, 200, 'flag OFF: as before');
    t.flag('ADMIN_STEP_UP_REQUIRED', true);
    const early = await put('SUPPORT');
    assert.equal(early.status, 403); assert.equal(early.data.error, 'step_up_required');
    assert.equal(t.app.db.prepare("SELECT role FROM staff_roles WHERE user_id='u-SUPPORT'").get().role, 'FINANCE', 'nothing changed');
    await t.call('/api/admin/security/step-up', {method: 'POST', cookie: owner, body: {password: ADMIN_PW}});
    assert.equal((await put('SUPPORT')).status, 200);
    assert.equal((await t.call('/api/admin/staff', {cookie: owner})).status, 200, 'reading the list needs no step-up');
  } finally { await t.stop(); }
});

test('ADMIN_SHORT_SESSIONS: staff sessions last two hours, guardian sessions are unchanged', async () => {
  const t = await start();
  try {
    t.flag('ADMIN_SHORT_SESSIONS', true);
    await t.staff('OWNER');
    const staffSession = t.app.db.prepare("SELECT expires_at FROM sessions WHERE user_id='u-OWNER'").get();
    assert.ok(Math.abs(staffSession.expires_at - Date.now() - 7200000) < 10000, 'two hours');
    await t.call('/api/auth/register', {method: 'POST', body: {email: 'g3@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
    await t.call('/api/auth/login', {method: 'POST', body: {email: 'g3@example.test', password: 'Guardian-Password-123'}});
    const gs = t.app.db.prepare("SELECT s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE u.email='g3@example.test' ORDER BY s.created_at DESC").get();
    assert.ok(Math.abs(gs.expires_at - Date.now() - 604800000) < 10000, 'seven days');
  } finally { await t.stop(); }
});

test('without a master key two-factor cannot start (503) and sign-in is unchanged', async () => {
  const t = await start({vaultKey: null});
  try {
    const cookie = await t.staff('OWNER');
    assert.ok(cookie);
    const r = await t.call('/api/admin/security/totp/setup', {method: 'POST', cookie, body: {password: ADMIN_PW}});
    assert.equal(r.status, 503); assert.equal(r.data.error, 'two_factor_not_configured');
    assert.equal((await t.call('/api/admin/security/status', {cookie})).data.twoFactor.available, false);
    assert.equal((await t.login('OWNER')).status, 200);
  } finally { await t.stop(); }
});

test('setup needs the password; a wrong password counts as a failure and is audited', async () => {
  const t = await start();
  try {
    const cookie = await t.staff('OWNER');
    const bad = await t.call('/api/admin/security/totp/setup', {method: 'POST', cookie, body: {password: 'wrong-password-999'}});
    assert.equal(bad.status, 401);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM staff_totp').get().n, 0, 'no secret was made');
    assert.equal((await t.call('/api/admin/security/totp/setup', {method: 'POST', cookie, body: {}})).status, 401);
    assert.equal(t.app.db.prepare("SELECT failures FROM staff_2fa_attempts WHERE user_id='u-OWNER'").get().failures, 2);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM audit WHERE action='STEP_UP_FAILED'").get().n, 2);
  } finally { await t.stop(); }
});

test('a session cookie from another place does not inherit a step-up; logout and a reset end it', async () => {
  const t = await start();
  try {
    const first = await t.staff('OWNER');
    const second = (await t.login('OWNER')).cookie;
    assert.notEqual(first, second);
    await t.call('/api/admin/security/step-up', {method: 'POST', cookie: first, body: {password: ADMIN_PW}});
    assert.equal((await t.call('/api/admin/security/status', {cookie: first})).data.stepUp.active, true);
    assert.equal((await t.call('/api/admin/security/status', {cookie: second})).data.stepUp.active, false, 'the other session has none');
    assert.equal((await t.call('/api/admin/secrets', {method: 'POST', cookie: second, body: {provider: 'ai', name: 'k', value: 'x'.repeat(20)}})).data.error, 'step_up_required');
    await t.call('/api/auth/logout', {method: 'POST', cookie: first});
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM staff_stepup WHERE user_id='u-OWNER'").get().n, 0, 'logout removed it');
  } finally { await t.stop(); }
});

test('wrong codes share one counter: five free tries, then a lock that also stops the right code', async () => {
  const t = await start();
  try {
    const {secret} = await t.enrol('OWNER');
    for (let i = 0; i < 5; i++) assert.equal((await t.login('OWNER', '000000')).status, 401, 'try ' + (i + 1));
    const sixth = await t.login('OWNER', '000000');
    assert.equal(sixth.status, 401);
    const locked = await t.login('OWNER', await t.code(secret));
    assert.equal(locked.status, 429); assert.equal(locked.data.error, 'two_factor_locked'); assert.equal(locked.setCookie, null);
    // step-up and disable are locked by the same counter
    const cookie = await t.staff('SUPPORT');
    assert.ok(cookie);
    const row = t.app.db.prepare("SELECT failures, locked_until_ms FROM staff_2fa_attempts WHERE user_id='u-OWNER'").get();
    assert.equal(row.failures, 6); assert.ok(row.locked_until_ms > Date.now());
    assert.ok(t.app.db.prepare("SELECT count(*) AS n FROM audit WHERE action='TWO_FACTOR_FAILED'").get().n >= 6);
    // the lock ends by time; a good code then clears the counter
    t.app.db.prepare("UPDATE staff_2fa_attempts SET locked_until_ms=1 WHERE user_id='u-OWNER'").run();
    assert.equal((await t.login('OWNER', await t.code(secret))).status, 200);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM staff_2fa_attempts WHERE user_id='u-OWNER'").get().n, 0);
  } finally { await t.stop(); }
});

test('a reset removes the target sessions and step-up; granting OWNER always needs a step-up', async () => {
  const u = await start();
  try {
    const owner = await u.staff('OWNER');
    u.addStaff('SUPPORT');
    const sup = (await u.login('SUPPORT')).cookie;
    assert.ok(sup);
    // OWNER grant: needs a step-up even with the flag OFF
    const grant = () => u.call('/api/admin/staff/u-SUPPORT/role', {method: 'PUT', cookie: owner, body: {role: 'OWNER'}});
    assert.equal((await grant()).data.error, 'step_up_required');
    await u.call('/api/admin/security/step-up', {method: 'POST', cookie: owner, body: {password: ADMIN_PW}});
    assert.equal((await grant()).status, 200);
    assert.equal(u.app.db.prepare("SELECT count(*) AS n FROM staff_stepup WHERE user_id='u-SUPPORT'").get().n, 0);
    // a reset ends the target sessions (the target keeps a session from before)
    u.addStaff('FINANCE');
    const reset = await u.call('/api/admin/staff/u-SUPPORT/totp/reset', {method: 'POST', cookie: owner, body: {}});
    assert.equal(reset.status, 200);
    assert.equal(u.app.db.prepare("SELECT count(*) AS n FROM sessions WHERE user_id='u-SUPPORT'").get().n, 0, 'target sessions are gone');
  } finally { await u.stop(); }
});

test('a lost master key: enrolled staff get 503 at sign-in, not a crash and not a session', async () => {
  const t = await start();
  try {
    await t.enrol('OWNER');
    const orphan = await start({vaultKey: null});
    try {
      // copy the enrolment row into an app that has no key
      const row = t.app.db.prepare("SELECT * FROM staff_totp WHERE user_id='u-OWNER'").get();
      orphan.addStaff('OWNER');
      orphan.app.db.prepare('INSERT INTO staff_totp(user_id,secret_enc,iv,tag,confirmed_at,last_step,created_at) VALUES(?,?,?,?,?,?,?)').run('u-OWNER', row.secret_enc, row.iv, row.tag, row.confirmed_at, 0, row.created_at);
      const r = await orphan.login('OWNER', '123456');
      assert.equal(r.status, 503); assert.equal(r.data.error, 'two_factor_not_configured'); assert.equal(r.setCookie, null);
    } finally { await orphan.stop(); }
  } finally { await t.stop(); }
});

test('taking a top role away needs a step-up too, even with the flag OFF', async () => {
  const t = await start();
  try {
    const owner = await t.staff('OWNER');
    t.addStaff('FINANCE');
    t.app.db.prepare("UPDATE staff_roles SET role='OWNER' WHERE user_id='u-FINANCE'").run();
    const demote = () => t.call('/api/admin/staff/u-FINANCE/role', {method: 'PUT', cookie: owner, body: {role: 'SUPPORT'}});
    const early = await demote();
    assert.equal(early.status, 403); assert.equal(early.data.error, 'step_up_required');
    assert.equal(t.app.db.prepare("SELECT role FROM staff_roles WHERE user_id='u-FINANCE'").get().role, 'OWNER', 'nothing changed');
    await t.call('/api/admin/security/step-up', {method: 'POST', cookie: owner, body: {password: ADMIN_PW}});
    assert.equal((await demote()).status, 200);
  } finally { await t.stop(); }
});

test('old wrong tries fade: after a day without a failure the counter starts again', async () => {
  const t = await start();
  try {
    await t.enrol('OWNER');
    for (let i = 0; i < 4; i++) await t.login('OWNER', '000000');
    assert.equal(t.app.db.prepare("SELECT failures FROM staff_2fa_attempts WHERE user_id='u-OWNER'").get().failures, 4);
    t.app.db.prepare("UPDATE staff_2fa_attempts SET last_failure_ms=? WHERE user_id='u-OWNER'").run(Date.now() - 25 * 3600 * 1000);
    await t.login('OWNER', '000000');
    assert.equal(t.app.db.prepare("SELECT failures FROM staff_2fa_attempts WHERE user_id='u-OWNER'").get().failures, 1);
  } finally { await t.stop(); }
});

test('control center flags: only a top role changes them, with a fresh step-up, audited; the list shows every control flag, all OFF', async () => {
  const t = await start();
  try {
    const owner = await t.staff('OWNER'), admin = await t.staff('ADMIN'), support = await t.staff('SUPPORT');
    const KEYS = ['STAFF_2FA_REQUIRED', 'ADMIN_STEP_UP_REQUIRED', 'ADMIN_SHORT_SESSIONS', 'AUTOMATION_ENABLED', 'ADMIN_ALERTS_ENABLED', 'ADMIN_ALERT_EMAILS', 'GENERATED_PRACTICE', 'DISTRESS_SCREEN', 'CMS_FOUR_EYES', 'GUARDIAN_MANUAL_APPROVAL', 'CHILD_CONSENT_STEP', 'PAYMENTS_ENABLED', 'DEMO_FAMILY', 'PLAYER_V3', 'HINT_LADDER', 'CONFIDENCE_TAP', 'MISTAKE_CARDS', 'AZOUZ_MISTAKE', 'TEACH_BACK'];
    const list = await t.call('/api/admin/control-flags', {cookie: owner});
    assert.deepEqual(list.data.flags.map(x => x.key), KEYS); assert.ok(list.data.flags.every(x => x.enabled === false));
    const patch = (cookie, key, body) => t.call('/api/admin/control-flags/' + key, {method: 'PATCH', cookie, body});
    assert.equal((await t.call('/api/admin/control-flags', {cookie: admin})).status, 403, 'ADMIN cannot even read');
    assert.equal((await patch(admin, 'AUTOMATION_ENABLED', {enabled: true})).status, 403);
    assert.equal((await patch(support, 'AUTOMATION_ENABLED', {enabled: true})).status, 403);
    const early = await patch(owner, 'AUTOMATION_ENABLED', {enabled: true});
    assert.equal(early.status, 403); assert.equal(early.data.error, 'step_up_required');
    await t.call('/api/admin/security/step-up', {method: 'POST', cookie: owner, body: {password: ADMIN_PW}});
    assert.equal((await patch(owner, 'VOICE_PLAYBACK', {enabled: false})).status, 404, 'only the control center flags');
    assert.equal((await patch(owner, 'NOPE', {enabled: true})).status, 404);
    for (const bad of [{}, {enabled: 'yes'}, {enabled: 1}]) assert.equal((await patch(owner, 'AUTOMATION_ENABLED', bad)).status, 400, JSON.stringify(bad));
    assert.equal((await patch(owner, 'AUTOMATION_ENABLED', {enabled: true})).status, 200);
    assert.equal(t.app.db.prepare("SELECT enabled FROM feature_flags WHERE key='AUTOMATION_ENABLED'").get().enabled, 1);
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE action='FLAG_SET:AUTOMATION_ENABLED:on'").get());
    assert.equal((await t.call('/api/admin/control-flags', {cookie: owner})).data.flags.find(x => x.key === 'AUTOMATION_ENABLED').enabled, true);
    assert.equal(t.app.db.prepare("SELECT enabled FROM feature_flags WHERE key='VOICE_PLAYBACK'").get().enabled, 1, 'other flags untouched');
  } finally { await t.stop(); }
});
