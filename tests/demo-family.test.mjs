// VP-9: the demo family. Flag OFF = nothing happens; staff only; one child in each band with the first questions answered; a new password each time,
// shown once and kept only as a hash; the family sees every level even with payments open; no real family is touched.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startAdminApp} from './admin-test-kit.mjs';
import {DEMO_EMAIL, entitlementOf, missionGate, isDemoFamily} from '../server/billing/plans.mjs';

test('flag OFF: the route answers 404 for staff, and GET says it is off', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('OWNER');
    const g = await t.call('/api/admin/demo-family', {cookie: admin});
    assert.equal(g.status, 200);
    assert.deepEqual([g.data.enabled, g.data.exists], [false, false]);
    assert.equal((await t.call('/api/admin/demo-family', {method: 'POST', cookie: admin, body: {}})).status, 404);
    assert.equal(t.app.db.prepare('SELECT count(*) n FROM users WHERE email=?').get(DEMO_EMAIL).n, 0);
  } finally { await t.stop(); }
});

test('top role only: a visitor, a child, a parent and a narrow staff role are refused', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DEMO_FAMILY', true);
    const kid = t.mintLearner();
    assert.equal((await t.call('/api/admin/demo-family', {method: 'POST', body: {}})).status, 401);
    assert.equal((await t.call('/api/admin/demo-family', {method: 'POST', cookie: kid.learner, body: {}})).status, 403);
    assert.equal((await t.call('/api/admin/demo-family', {method: 'POST', cookie: kid.guardian, body: {}})).status, 403);
    assert.equal((await t.call('/api/admin/demo-family', {cookie: kid.guardian})).status, 403);
    assert.equal((await t.call('/api/admin/demo-family', {method: 'POST', cookie: await t.staff('SUPPORT'), body: {}})).status, 403);
    assert.equal((await t.call('/api/admin/demo-family', {method: 'POST', cookie: await t.staff('ADMIN'), body: {}})).status, 403);
  } finally { await t.stop(); }
});

test('flag ON: one parent, four children in four bands, first questions answered; the password works once and is only a hash', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DEMO_FAMILY', true);
    const admin = await t.staff('OWNER');
    const r = await t.call('/api/admin/demo-family', {method: 'POST', cookie: admin, body: {}});
    assert.equal(r.status, 200);
    assert.equal(r.data.email, DEMO_EMAIL);
    assert.ok(r.data.password.length >= 20);
    assert.deepEqual(r.data.children.map(c => c.ageYear), [7, 9, 11, 14]);
    assert.deepEqual(r.data.children.map(c => c.band), [...new Set(r.data.children.map(c => c.band))], 'every child has a different band');
    assert.equal(new Set(r.data.children.map(c => c.band)).size, 4);
    for (const c of r.data.children) {
      assert.ok(t.app.db.prepare('SELECT 1 FROM placements WHERE learner_id=?').get(c.id), 'placement ' + c.nickname);
      assert.equal(JSON.parse(t.app.db.prepare('SELECT preferences_json FROM learner_preferences WHERE learner_id=?').get(c.id).preferences_json).completed, true);
    }
    const login = await t.call('/api/auth/login', {method: 'POST', body: {email: DEMO_EMAIL, password: r.data.password}});
    assert.equal(login.status, 200);
    const me = await t.call('/api/auth/me', {cookie: login.cookie});
    assert.equal(me.data.role, 'GUARDIAN');
    const row = t.app.db.prepare('SELECT password_hash FROM users WHERE email=?').get(DEMO_EMAIL);
    assert.ok(!row.password_hash.includes(r.data.password), 'only a hash is kept');
    assert.ok(!JSON.stringify(t.app.db.prepare('SELECT * FROM audit').all()).includes(r.data.password), 'the password is not in the audit log');
    // asking again: no second family, no second child, a new password; the old one stops working
    const again = await t.call('/api/admin/demo-family', {method: 'POST', cookie: admin, body: {}});
    assert.equal(again.data.children.length, 4);
    assert.equal(t.app.db.prepare('SELECT count(*) n FROM users WHERE email=?').get(DEMO_EMAIL).n, 1);
    assert.notEqual(again.data.password, r.data.password);
    assert.equal((await t.call('/api/auth/login', {method: 'POST', body: {email: DEMO_EMAIL, password: r.data.password}})).status, 401);
    assert.equal((await t.call('/api/auth/login', {method: 'POST', body: {email: DEMO_EMAIL, password: again.data.password}})).status, 200);
    const status = await t.call('/api/admin/demo-family', {cookie: admin});
    assert.equal(status.data.exists, true);
    assert.ok(!('password' in status.data));
  } finally { await t.stop(); }
});

test('the demo family sees every level with payments open; a real free family does not', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DEMO_FAMILY', true);
    const admin = await t.staff('OWNER');
    const r = await t.call('/api/admin/demo-family', {method: 'POST', cookie: admin, body: {}});
    const demoChild = r.data.children[0].id;
    const guardianId = t.app.db.prepare('SELECT id FROM users WHERE email=?').get(DEMO_EMAIL).id;
    assert.ok(isDemoFamily(t.app.db, guardianId));
    assert.equal(entitlementOf(t.app.db, guardianId, {paymentsEnabled: true}).levelsOpen, null);
    assert.deepEqual(missionGate(t.app.db, demoChild, 24, {paymentsEnabled: true}), {ok: true});
    const real = t.mintLearner();
    assert.equal(isDemoFamily(t.app.db, real.guardianId), false);
    assert.equal(missionGate(t.app.db, real.learnerId, 2, {paymentsEnabled: true}).ok, false);
    assert.equal(missionGate(t.app.db, real.learnerId, 1, {paymentsEnabled: true}).ok, true);
  } finally { await t.stop(); }
});

test('FLAGS_TO_TURN_ON.md lists every flag of the database, each with a test and a way to turn it off', async () => {
  const {readFileSync} = await import('node:fs');
  const text = readFileSync(new URL('../docs/execution/FLAGS_TO_TURN_ON.md', import.meta.url), 'utf8');
  const t = await startAdminApp();
  try {
    const keys = t.app.db.prepare('SELECT key FROM feature_flags ORDER BY key').all().map(r => r.key);
    assert.ok(keys.length >= 20, keys.length + ' flags');
    for (const key of keys) {
      const row = text.split('\n').find(l => l.startsWith('| `' + key + '` |'));
      assert.ok(row, key + ' is not in FLAGS_TO_TURN_ON.md');
      const cells = row.split('|').map(c => c.trim());
      assert.ok(cells[3].length > 20 && /1\./.test(cells[4]) && /Turn/i.test(cells[5]), key + ' needs a change, a test with steps, and a way to turn off');
    }
  } finally { await t.stop(); }
});
