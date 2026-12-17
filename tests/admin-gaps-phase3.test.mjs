// Phase 3 gap closure (T016 and T017): a role change ends the person's sessions, turning short staff sessions ON shortens the sessions already held,
// and the live overview says its own privacy minimum so the screen never hard-codes it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startAdminApp, ADMIN_PW} from './admin-test-kit.mjs';

test('a role change ends every session of the person whose role changed (G26)', async () => {
  const t = await startAdminApp();
  try {
    const owner = await t.staff('OWNER');
    const support = await t.staff('SUPPORT'), second = (await t.call('/api/auth/login', {method: 'POST', body: {email: 'staff-support@example.test', password: ADMIN_PW}})).cookie;
    assert.equal((await t.call('/api/admin/overview', {cookie: support})).status, 200);
    assert.equal((await t.call('/api/admin/overview', {cookie: second})).status, 200);
    const r = await t.call('/api/admin/staff/u-SUPPORT/role', {method: 'PUT', cookie: owner, body: {role: 'CONTENT_LEAD'}});
    assert.equal(r.status, 200);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM sessions WHERE user_id='u-SUPPORT'").get().n, 0, 'both sessions are gone');
    assert.equal((await t.call('/api/admin/overview', {cookie: support})).status, 401, 'the old cookie no longer works');
    assert.equal((await t.call('/api/admin/overview', {cookie: second})).status, 401);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM sessions WHERE user_id='u-OWNER'").get().n, 1, 'the caller keeps theirs');
  } finally { await t.stop(); }
});

test('turning ADMIN_SHORT_SESSIONS on shortens staff sessions already held; guardian sessions are untouched (G26)', async () => {
  const t = await startAdminApp();
  try {
    const owner = await t.staff('OWNER'), kid = t.mintLearner();
    await t.staff('SUPPORT');
    const week = Date.now() + 6 * 86400000;
    t.app.db.prepare("UPDATE sessions SET expires_at=? WHERE user_id IN ('u-OWNER','u-SUPPORT')").run(week);
    const guardianBefore = t.app.db.prepare('SELECT expires_at FROM sessions WHERE user_id=? AND learner_id IS NULL').get(kid.guardianId).expires_at;
    await t.call('/api/admin/security/step-up', {method: 'POST', cookie: owner, body: {password: ADMIN_PW}});
    const off = await t.call('/api/admin/control-flags/ADMIN_SHORT_SESSIONS', {method: 'PATCH', cookie: owner, body: {enabled: false}});
    assert.equal(off.status, 200);
    assert.equal(t.app.db.prepare("SELECT min(expires_at) AS m FROM sessions WHERE user_id IN ('u-OWNER','u-SUPPORT')").get().m, week, 'turning it OFF changes nothing');
    const on = await t.call('/api/admin/control-flags/ADMIN_SHORT_SESSIONS', {method: 'PATCH', cookie: owner, body: {enabled: true}});
    assert.equal(on.status, 200);
    for (const row of t.app.db.prepare("SELECT expires_at FROM sessions WHERE user_id IN ('u-OWNER','u-SUPPORT')").all()) assert.ok(row.expires_at <= Date.now() + 2 * 3600 * 1000 + 5000 && row.expires_at > Date.now() + 3600 * 1000, 'about two hours left');
    assert.equal(t.app.db.prepare('SELECT expires_at FROM sessions WHERE user_id=? AND learner_id IS NULL').get(kid.guardianId).expires_at, guardianBefore, 'a guardian session is not touched');
    // a session that already ends sooner is not made longer
    t.app.db.prepare("UPDATE sessions SET expires_at=? WHERE user_id='u-SUPPORT'").run(Date.now() + 60000);
    await t.call('/api/admin/control-flags/ADMIN_SHORT_SESSIONS', {method: 'PATCH', cookie: owner, body: {enabled: true}});
    assert.ok(t.app.db.prepare("SELECT expires_at FROM sessions WHERE user_id='u-SUPPORT'").get().expires_at <= Date.now() + 61000);
  } finally { await t.stop(); }
});

test('the live overview carries its privacy minimum', async () => {
  const t = await startAdminApp();
  try {
    const r = await t.call('/api/admin/live', {cookie: await t.staff('ADMIN')});
    assert.equal(r.data.overview.privacyMin, 5);
  } finally { await t.stop(); }
});
