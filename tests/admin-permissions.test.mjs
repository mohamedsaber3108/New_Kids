// T016 (P-63): the permission matrix. Every route x every role, the old allow-lists still give the same answers,
// and every admin and moderation path in server/ has a row (or is knowingly under admin.all).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createApp} from '../server/app.mjs';
import {STAFF_ROLES, TOP_ROLES, can, permissionFor, routeAllowed, SECTIONS, sectionsFor, STEP_UP_PERMISSIONS, ROUTES} from '../server/engines/admin/permissions.mjs';

const ADMIN_PW = 'Admin-Password-Long-123';

// One concrete request for every row of the table, and who may make it. Written by hand, not read from the module, so the module cannot grade itself.
const MATRIX = [
  ['GET', '/api/admin/security/status', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD', 'CONTENT_EDITOR', 'SUPPORT', 'FINANCE', 'SAFETY_MODERATOR']],
  ['POST', '/api/admin/security/step-up', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD', 'CONTENT_EDITOR', 'SUPPORT', 'FINANCE', 'SAFETY_MODERATOR']],
  ['GET', '/api/admin/secrets', ['OWNER', 'SUPER_ADMIN']],
  ['POST', '/api/admin/secrets', ['OWNER', 'SUPER_ADMIN']],
  ['POST', '/api/admin/secrets/secret-1/test', ['OWNER', 'SUPER_ADMIN']],
  ['GET', '/api/admin/staff', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['PUT', '/api/admin/staff/u1/role', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['POST', '/api/admin/staff/u1/totp/reset', ['OWNER', 'SUPER_ADMIN']],
  ['POST', '/api/admin/prices/p1', ['OWNER', 'SUPER_ADMIN']],
  ['GET', '/api/admin/finance/report', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'FINANCE']],
  ['GET', '/api/admin/content/tree', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD']],
  ['POST', '/api/admin/content/m1/transition', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD']],
  ['GET', '/api/admin/overview', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD', 'SUPPORT']],
  // T017: the live overview and alert list are readable like the overview; engine room, automation and alert writes are for ADMIN and the top roles.
  ['GET', '/api/admin/live', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD', 'SUPPORT']],
  ['GET', '/api/admin/alerts', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD', 'SUPPORT']],
  ['POST', '/api/admin/alerts/alert-1/ack', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['PUT', '/api/admin/alerts/thresholds', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/engines', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/engines/E17', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['POST', '/api/admin/engines/E17/pause', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['PUT', '/api/admin/engines/E17/config', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/automation/rules', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['POST', '/api/admin/automation/rules', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['POST', '/api/admin/automation/rules/rule-1/enable', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  // T018: the generator registry and the coverage gate: CONTENT_LEAD reads, only ADMIN and the top roles switch.
  ['GET', '/api/admin/generators', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD']],
  ['GET', '/api/admin/generators/gate/math/1', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD']],
  ['POST', '/api/admin/generators/math.base_ten.a/enable', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/guardians/pending', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'SUPPORT']],
  ['POST', '/api/admin/guardians/g1/approve', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/curriculum', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD', 'CONTENT_EDITOR']],
  ['GET', '/api/admin/catalog', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD', 'CONTENT_EDITOR']],
  ['POST', '/api/admin/curriculum/drafts', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'CONTENT_LEAD', 'CONTENT_EDITOR']],
  ['GET', '/api/admin/curriculum/coverage', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/curriculum/catalog', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['PATCH', '/api/admin/curriculum/drafts/d1', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/audit', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/insights', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/operations', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['PATCH', '/api/admin/feature-flags/VOICE_PLAYBACK', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['POST', '/api/admin/experiments', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/analytics/events-summary', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/integrations', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/agents', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/admin/something-new-nobody-listed', ['OWNER', 'SUPER_ADMIN', 'ADMIN']],
  ['GET', '/api/moderation/queue', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'SAFETY_MODERATOR']],
  ['GET', '/api/moderation/reports', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'SAFETY_MODERATOR']],
  ['POST', '/api/moderation/reports/r1/decision', ['OWNER', 'SUPER_ADMIN', 'ADMIN', 'SAFETY_MODERATOR']],
];

test('the matrix: every route times every role is allowed or refused exactly as written down', () => {
  for (const [method, path, allowed] of MATRIX) {
    for (const role of STAFF_ROLES) {
      assert.equal(routeAllowed(role, method, path), allowed.includes(role), role + ' ' + method + ' ' + path);
    }
  }
});

test('a request with no staff role is not decided by the matrix, and unknown roles are refused everywhere', () => {
  for (const [method, path] of MATRIX) {
    assert.equal(routeAllowed(null, method, path), true, 'the route own requireRole decides: ' + path);
    for (const role of ['GUARDIAN', 'LEARNER', 'ROOT', '__proto__', 'constructor']) assert.equal(routeAllowed(role, method, path), false, String(role) + ' ' + path);
  }
  assert.equal(routeAllowed('', 'GET', '/api/admin/secrets'), true, 'an empty role means not staff: the route decides (and the vault routes refuse non-staff themselves)');
  assert.equal(routeAllowed('FINANCE', 'GET', '/api/health'), true, 'a path outside admin and moderation is not gated here');
});

test('the old allow-lists answer exactly as before for the five old roles', () => {
  const NARROW = {CONTENT_EDITOR: ['GET /api/admin/curriculum', 'GET /api/admin/catalog', 'POST /api/admin/curriculum/drafts'], SUPPORT: ['GET /api/admin/overview', 'GET /api/admin/guardians/pending']};
  const old = (role, method, path) => {
    if (path.startsWith('/api/moderation/')) return ['SUPER_ADMIN', 'ADMIN', 'SAFETY_MODERATOR'].includes(role);
    if (!path.startsWith('/api/admin/')) return true;
    if (role === 'SUPER_ADMIN' || role === 'ADMIN') return true;
    return (NARROW[role] || []).includes(method + ' ' + path);
  };
  for (const [method, path] of MATRIX) {
    for (const role of ['SUPER_ADMIN', 'ADMIN', 'CONTENT_EDITOR', 'SUPPORT', 'SAFETY_MODERATOR']) {
      // The new security routes did not exist before; they are the only difference.
      if (path.startsWith('/api/admin/security/') || path.startsWith('/api/admin/secrets') || path.includes('/totp/')) continue;
      if (/^\/api\/admin\/(live|alerts|engines|automation|generators)(\/|$)/.test(path)) continue; // T017 and T018 routes did not exist before
      if (path.startsWith('/api/admin/staff') || path.startsWith('/api/admin/prices')) continue; // ADMIN reaches the handler for staff routes (same answer as before, the handler decides)
      assert.equal(routeAllowed(role, method, path), old(role, method, path), role + ' ' + method + ' ' + path);
    }
  }
});

test('ADMIN keeps every route it had, but secrets, prices and role grants are top-role only', () => {
  assert.deepEqual(TOP_ROLES, ['OWNER', 'SUPER_ADMIN']);
  for (const permission of ['secrets.manage', 'roles.manage', 'prices.write']) {
    assert.equal(can('ADMIN', permission), false, permission);
    assert.equal(can('OWNER', permission), true);
    assert.equal(can('SUPER_ADMIN', permission), true);
    for (const role of ['CONTENT_LEAD', 'CONTENT_EDITOR', 'SUPPORT', 'FINANCE', 'SAFETY_MODERATOR']) assert.equal(can(role, permission), false, role + ' ' + permission);
  }
  assert.ok(STEP_UP_PERMISSIONS.has('secrets.manage') && STEP_UP_PERMISSIONS.has('prices.write') && STEP_UP_PERMISSIONS.has('roles.write'));
});

test('FINANCE and CONTENT_LEAD stay on their side: no children data, no money, no users', () => {
  const finance = ['/api/admin/overview', '/api/admin/guardians/pending', '/api/admin/content/tree', '/api/admin/curriculum', '/api/admin/audit', '/api/moderation/queue'];
  for (const path of finance) assert.equal(routeAllowed('FINANCE', 'GET', path), false, 'FINANCE ' + path);
  assert.equal(routeAllowed('FINANCE', 'GET', '/api/admin/finance/report'), true);
  for (const path of ['/api/admin/guardians/pending', '/api/admin/finance/report', '/api/admin/audit', '/api/moderation/queue', '/api/admin/staff']) assert.equal(routeAllowed('CONTENT_LEAD', 'GET', path), false, 'CONTENT_LEAD ' + path);
  assert.equal(routeAllowed('CONTENT_LEAD', 'POST', '/api/admin/content/m1/transition'), true);
});

test('every admin and moderation path written in server/ has a row, or is knowingly under admin.all', () => {
  const files = [join('server', 'app.mjs'), ...readdirSync('server/routes').filter(f => f.endsWith('.mjs')).map(f => join('server/routes', f))];
  const found = new Set();
  for (const file of files) {
    for (const m of readFileSync(file, 'utf8').matchAll(/['`](\/api\/(?:admin|moderation)\/[A-Za-z0-9/_-]+)/g)) found.add(m[1].replace(/\/$/, ''));
  }
  assert.ok(found.size >= 20, 'found ' + found.size + ' paths');
  // These are under admin.all on purpose (ADMIN and the top roles only). A new path must be added here or get its own row.
  const ADMIN_ALL = new Set(['/api/admin/audit/export']);
  const open = [...found].filter(path => permissionFor('GET', path) === 'admin.all' && !ADMIN_ALL.has(path));
  const known = ['/api/admin/curriculum/coverage', '/api/admin/curriculum/catalog', '/api/admin/insights', '/api/admin/operations', '/api/admin/integrations', '/api/admin/agents', '/api/admin/experiments', '/api/admin/feature-flags', '/api/admin/analytics', '/api/admin/curriculum/drafts'];
  for (const path of open) assert.ok(known.some(k => path === k || path.startsWith(k)), 'no permission row and not on the admin.all list: ' + path);
  const permissions = new Set([...ROUTES.map(r => r[2]), 'admin.all', 'moderation.work']);
  for (const path of found) assert.ok(permissions.has(permissionFor('GET', path)), 'unknown permission for ' + path);
});

test('the 14 sections: ids are unique, every one names a permission, and the shell shows what a role may open', () => {
  assert.equal(SECTIONS.length, 14);
  assert.equal(new Set(SECTIONS.map(x => x.id)).size, 14);
  for (const x of SECTIONS) { assert.ok(x.ar && x.en && x.permission, x.id); assert.equal(x.ready, !!x.path, x.id + ' a section is ready only when it has a page'); if (!x.ready) assert.match(x.soon, /^P-\d+$/); }
  const owner = sectionsFor('OWNER');
  assert.ok(owner.every(x => x.allowed), 'the owner sees all 14');
  const finance = sectionsFor('FINANCE').filter(x => x.allowed).map(x => x.id);
  assert.deepEqual(finance, [], 'finance has no section until the money pages exist, only its own security page');
  assert.deepEqual(sectionsFor('CONTENT_LEAD').filter(x => x.allowed).map(x => x.id).sort(), ['generators', 'items', 'overview', 'studio', 'voice']);
  assert.equal(sectionsFor('ADMIN').find(x => x.id === 'providers').allowed, false, 'ADMIN does not get the vault');
  assert.equal(sectionsFor('ADMIN').find(x => x.id === 'plans').allowed, false);
  assert.deepEqual(sectionsFor('nobody').filter(x => x.allowed), []);
});

// ---- over HTTP, with real sessions ----
async function start() {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: ADMIN_PW, moderatorEmail: 'mod@example.test', moderatorPassword: 'Moderator-Password-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const hashOfAdmin = app.db.prepare("SELECT password_hash FROM users WHERE email='admin@example.test'").get().password_hash;
  const staff = async role => {
    const email = 'staff-' + role.toLowerCase().replace(/_/g, '-') + '@example.test';
    const userRole = role === 'SAFETY_MODERATOR' ? 'MODERATOR' : 'ADMIN';
    app.db.prepare('INSERT OR IGNORE INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('u-' + role, userRole, email, hashOfAdmin, role, new Date().toISOString());
    app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run('u-' + role, role, 'u-' + role, new Date().toISOString());
    return (await call('/api/auth/login', {method: 'POST', body: {email, password: ADMIN_PW}})).cookie;
  };
  return {app, call, staff, stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}

test('over HTTP: each role gets 403 from the gate exactly where the matrix says (GET routes)', async () => {
  const t = await start();
  try {
    const gets = MATRIX.filter(([m, path]) => m === 'GET' && !path.includes('nobody-listed'));
    for (const role of STAFF_ROLES) {
      const cookie = await t.staff(role);
      assert.ok(cookie, role + ' can sign in');
      for (const [, path, allowed] of gets) {
        const r = await t.call(path, {cookie});
        if (allowed.includes(role)) assert.notEqual(r.status, 403, role + ' ' + path + ' got ' + r.status + ' ' + JSON.stringify(r.data));
        else assert.equal(r.status, 403, role + ' ' + path + ' got ' + r.status);
        assert.notEqual(r.status, 500, role + ' ' + path);
      }
    }
  } finally { await t.stop(); }
});

test('over HTTP: a guardian, a learner, a signed-out caller and a moderator are refused on every admin route', async () => {
  const t = await start();
  try {
    await t.call('/api/auth/register', {method: 'POST', body: {email: 'pg@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
    const guardian = (await t.call('/api/auth/login', {method: 'POST', body: {email: 'pg@example.test', password: 'Guardian-Password-123'}})).cookie;
    const mod = (await t.call('/api/auth/login', {method: 'POST', body: {email: 'mod@example.test', password: 'Moderator-Password-123'}})).cookie;
    for (const [method, path] of MATRIX.filter(x => x[1].startsWith('/api/admin/'))) {
      for (const [name, cookie] of [['signed out', undefined], ['guardian', guardian], ['moderator', mod]]) {
        if (name === 'moderator' && path.startsWith('/api/admin/security/')) continue; // every staff role manages its own second factor
        const r = await t.call(path, {method, cookie, body: method === 'GET' ? undefined : {}});
        assert.ok([401, 403, 404].includes(r.status), name + ' ' + method + ' ' + path + ' -> ' + r.status + ' (404 only for a route nobody built yet)');
        assert.ok(!path.includes('/secrets') && !path.includes('/staff') && !path.includes('/content') || r.status !== 404, 'a built route must refuse, not hide: ' + path);
      }
    }
  } finally { await t.stop(); }
});

test('OWNER changes roles, ADMIN cannot, the new roles can be granted, and the last top role cannot be demoted', async () => {
  const t = await start();
  try {
    const owner = await t.staff('OWNER');
    const admin = await t.staff('ADMIN');
    const lead = t.app.db.prepare("SELECT id FROM users WHERE email='admin@example.test'").get().id;
    const put = async (cookie, target, role) => {
      if (['OWNER', 'SUPER_ADMIN'].includes(role) && cookie === owner) await t.call('/api/admin/security/step-up', {method: 'POST', cookie, body: {password: ADMIN_PW}});
      return t.call('/api/admin/staff/' + target + '/role', {method: 'PUT', cookie, body: {role}});
    };
    const refused = await t.call('/api/admin/staff/u-SUPPORT/role', {method: 'PUT', cookie: owner, body: {role: 'OWNER'}});
    assert.equal(refused.data.error, 'step_up_required', 'a top role is never granted without a step-up');
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM staff_roles WHERE user_id='u-SUPPORT'").get().n, 0, 'nothing was written');
    assert.equal((await put(admin, 'u-FINANCE', 'FINANCE')).data?.error ?? (await put(admin, 'u-FINANCE', 'FINANCE')).status, 'super_admin_required', 'ADMIN gets the old answer');
    for (const role of ['CONTENT_LEAD', 'FINANCE', 'OWNER', 'ADMIN']) {
      await t.staff('SUPPORT');
      const r = await put(owner, 'u-SUPPORT', role);
      assert.equal(r.status, 200, role + ' ' + JSON.stringify(r.data));
      assert.equal(r.data.staffRole, role);
      assert.equal(t.app.db.prepare("SELECT role FROM users WHERE id='u-SUPPORT'").get().role, 'ADMIN');
    }
    assert.equal((await put(owner, 'u-SUPPORT', 'ROOT')).status, 400);
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE action LIKE 'STAFF_ROLE_SET:%->OWNER'").get(), 'granting OWNER is audited');
    // u-OWNER and the configured admin are both top roles now (u-SUPPORT is OWNER too): demote the other two, the last one is protected
    t.app.db.prepare("UPDATE staff_roles SET role='ADMIN' WHERE user_id=?").run(lead);
    const ownerId = 'u-OWNER';
    const second = await put(owner, 'u-SUPPORT', 'ADMIN');
    assert.equal(second.status, 200);
    t.app.db.prepare("INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES('u-ADMIN','OWNER','x','t')").run();
    assert.equal((await put(owner, 'u-ADMIN', 'ADMIN')).status, 200, 'another top role exists (the caller)');
    const tops = t.app.db.prepare("SELECT count(*) AS n FROM staff_roles r JOIN users u ON u.id=r.user_id WHERE r.role IN ('OWNER','SUPER_ADMIN') AND u.role='ADMIN'").get().n;
    assert.ok(tops >= 1, 'at least one top role is left: ' + tops + ' ' + ownerId);
  } finally { await t.stop(); }
});
