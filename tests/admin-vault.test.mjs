// T016 (P-63): the secrets vault. Ciphertext at rest, write-only API, rotation with a 24 hour overlap, audit, role and step-up checks,
// providers read the vault first and the environment second.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync, readdirSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../server/app.mjs';
import {createVault, encrypt, decrypt, masterKey, OVERLAP_MS, TOMBSTONE_MS} from '../server/engines/admin/vault.mjs';
import {signPaymentPayload} from '../server/providers/payments.mjs';

const ADMIN_PW = 'Admin-Password-Long-123';
const SECRET = 'sk-live-ZZtop1234567890QQ';

test('encryption: round trip, wrong key, tampering, and binding to the row', () => {
  const key = randomBytes(32);
  const sealed = encrypt(key, SECRET, 'ai:key:1');
  assert.doesNotMatch(JSON.stringify(sealed), /sk-live|ZZtop/, 'no plaintext in the sealed value');
  assert.equal(decrypt(key, sealed, 'ai:key:1'), SECRET);
  assert.notEqual(encrypt(key, SECRET, 'ai:key:1').ciphertext, sealed.ciphertext, 'a new random iv every time');
  assert.throws(() => decrypt(randomBytes(32), sealed, 'ai:key:1'), 'another key cannot read it');
  assert.throws(() => decrypt(key, sealed, 'ai:key:2'), 'moved to another row or version: refused');
  const flipped = Buffer.from(sealed.ciphertext, 'base64'); flipped[0] ^= 1;
  assert.throws(() => decrypt(key, {...sealed, ciphertext: flipped.toString('base64')}, 'ai:key:1'), 'a changed byte is detected');
  assert.throws(() => decrypt(key, {...sealed, tag: Buffer.alloc(16).toString('base64')}, 'ai:key:1'), 'a changed tag is detected');
});

test('master key: 32 bytes of base64 from the environment, anything else means no vault', () => {
  const good = randomBytes(32).toString('base64');
  assert.equal(masterKey({VAULT_MASTER_KEY: good}).length, 32);
  for (const bad of [undefined, '', 'short', randomBytes(16).toString('base64'), randomBytes(48).toString('base64'), 12345, good.slice(0, 43), good + ' ', ' ' + good, good.replace('=', '') + 'A', 'A'.repeat(44), good.replace(/=$/, '\n=')]) assert.equal(masterKey({VAULT_MASTER_KEY: bad}), null, String(bad));
});

function memoryVault(extra = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  db.exec("CREATE TABLE secrets(id TEXT PRIMARY KEY, provider TEXT NOT NULL CHECK(provider IN ('ai','email','payments','voice','storage','other')), name TEXT NOT NULL, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, tag TEXT NOT NULL, last4 TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('PENDING','ACTIVE','RETIRING','DISABLED')), version INTEGER NOT NULL, created_by TEXT, created_at TEXT NOT NULL, retire_at TEXT, last_test_at TEXT, last_test_ok INTEGER, disabled_at TEXT)");
  let clock = Date.parse('2026-12-17T10:00:00Z');
  const vault = createVault({db, key: randomBytes(32), now: () => new Date(clock).toISOString(), ...extra});
  return {db, vault, advance: ms => { clock += ms; }};
}

test('vault: create, last4 only, no second create, validation', () => {
  const {vault} = memoryVault();
  const made = vault.create({provider: 'ai', name: 'api_key', value: SECRET, actor: 'u1'});
  assert.equal(made.last4, SECRET.slice(-4));
  assert.equal(made.status, 'ACTIVE');
  assert.doesNotMatch(JSON.stringify(vault.list()), /sk-live|ZZtop/);
  assert.deepEqual(Object.keys(made).sort(), ['created_at', 'created_by', 'disabled_at', 'id', 'last4', 'last_test_at', 'last_test_ok', 'name', 'provider', 'retire_at', 'status', 'version']);
  assert.throws(() => vault.create({provider: 'ai', name: 'api_key', value: 'another-value-1234', actor: 'u1'}), /exists/);
  for (const [provider, name, value] of [['nope', 'a', SECRET], ['ai', 'Bad Name', SECRET], ['ai', '', SECRET], ['ai', 'a', 'short'], ['ai', 'a', 'fifteen-chars-1'], ['ai', 'a', 'x'.repeat(5000)], ['ai', 'a', 'line\nbreak-value'], ['ai', 'a', 42], ['ai', 'a', null]]) {
    assert.throws(() => vault.create({provider, name, value, actor: 'u1'}), /invalid_/, provider + name + String(value).slice(0, 8));
  }
  assert.equal(vault.resolve('ai', 'api_key'), SECRET, 'the server can read it');
  assert.equal(vault.resolve('ai', 'other_key'), null);
  assert.equal(vault.resolve('email', 'api_key'), null);
});

test('rotation: the new value waits, needs a passed test, the old one is switched off for 24 hours, restore works inside the window, then it is removed', async () => {
  const {vault, advance, db} = memoryVault({testers: {ai: async ({value}) => ({ok: value.startsWith('sk-good')})}});
  vault.create({provider: 'ai', name: 'api_key', value: 'sk-old-value-0001', actor: 'u1'});
  const next = vault.rotate({provider: 'ai', name: 'api_key', value: 'sk-good-value-0002', actor: 'u1'});
  assert.equal(next.status, 'PENDING');
  assert.equal(vault.resolve('ai', 'api_key'), 'sk-old-value-0001', 'the old value keeps serving while the new one waits');
  assert.throws(() => vault.activate(next.id), /test_required/, 'no activation before a test');
  assert.deepEqual(await vault.test(next.id), {id: next.id, ok: true});
  const active = vault.activate(next.id);
  assert.equal(active.status, 'ACTIVE');
  assert.equal(vault.resolve('ai', 'api_key'), 'sk-good-value-0002');
  const old = vault.list().find(x => x.version === 1);
  assert.equal(old.status, 'RETIRING');
  assert.equal(Date.parse(old.retire_at) - Date.parse(active.created_at), OVERLAP_MS, 'switched off, kept for 24 hours');
  // a failed test blocks the activation
  const bad = vault.rotate({provider: 'ai', name: 'api_key', value: 'sk-bad-value-0003', actor: 'u1'});
  assert.deepEqual(await vault.test(bad.id), {id: bad.id, ok: false});
  assert.throws(() => vault.activate(bad.id, {untested: true}), /test_failed/, 'a failed test cannot be waved through');
  assert.equal(vault.resolve('ai', 'api_key'), 'sk-good-value-0002');
  // restore the previous value inside the window
  advance(3600_000);
  vault.disable(bad.id);
  const restored = vault.restore(old.id);
  assert.equal(restored.status, 'ACTIVE');
  assert.equal(vault.resolve('ai', 'api_key'), 'sk-old-value-0001', 'rolled back');
  assert.equal(vault.list().find(x => x.version === 2).status, 'RETIRING');
  // after the window the retired value is gone for good
  advance(OVERLAP_MS + 1000);
  assert.ok(vault.sweep() >= 1);
  assert.equal(db.prepare("SELECT count(*) AS n FROM secrets WHERE status='RETIRING'").get().n, 0);
  assert.throws(() => vault.restore(next.id), /not_found|not_restorable/);
  assert.equal(vault.resolve('ai', 'api_key'), 'sk-old-value-0001');
});

test('rotation without a tester for the provider needs an explicit "untested" confirmation; a second pending value replaces the first', async () => {
  const {vault} = memoryVault();
  vault.create({provider: 'storage', name: 'bucket_key', value: 'bucket-key-00001', actor: 'u1'});
  const first = vault.rotate({provider: 'storage', name: 'bucket_key', value: 'bucket-key-00002', actor: 'u1'});
  const second = vault.rotate({provider: 'storage', name: 'bucket_key', value: 'bucket-key-00003', actor: 'u1'});
  assert.deepEqual(await vault.test(second.id), {id: second.id, ok: null, reason: 'no_tester'});
  assert.throws(() => vault.activate(second.id), /test_required/);
  assert.throws(() => vault.activate(first.id, {untested: true}), /not_pending/, 'the first pending value was switched off by the second');
  assert.equal(vault.activate(second.id, {untested: true}).status, 'ACTIVE');
  assert.throws(() => vault.rotate({provider: 'storage', name: 'never_created', value: 'some-value-000001', actor: 'u1'}), /no_active_secret/);
});

test('a tester that throws counts as a failed test, and never leaks the value in an error', async () => {
  const {vault} = memoryVault({testers: {ai: async ({value}) => { throw new Error('boom ' + value); }}});
  vault.create({provider: 'ai', name: 'api_key', value: 'sk-old-value-0001', actor: 'u1'});
  const n = vault.rotate({provider: 'ai', name: 'api_key', value: 'sk-new-value-0002', actor: 'u1'});
  assert.deepEqual(await vault.test(n.id), {id: n.id, ok: false});
});

test('no key: the vault says so and never stores anything', () => {
  const {db} = memoryVault();
  const vault = createVault({db, key: null});
  assert.equal(vault.available(), false);
  assert.throws(() => vault.create({provider: 'ai', name: 'api_key', value: SECRET, actor: 'u1'}), /vault_not_configured/);
  assert.equal(vault.resolve('ai', 'api_key'), null);
  assert.equal(db.prepare('SELECT count(*) AS n FROM secrets').get().n, 0);
});

async function start(options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'usam-vault-'));
  const app = createApp({database: options.file ? join(dir, 'kids.db') : ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: ADMIN_PW, vaultKey: 'vaultKey' in options ? options.vaultKey : randomBytes(32), paymentSettings: options.paymentSettings, vaultTesters: options.testers || {}});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const seen = [];
  const call = async (path, {method = 'GET', body, cookie, raw, headers = {}} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {}), ...headers}, body: raw ?? (body ? JSON.stringify(body) : undefined)});
    const text = await res.text();
    seen.push(text);
    let data = null; try { data = JSON.parse(text); } catch { /* not json */ }
    return {status: res.status, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const hash = app.db.prepare("SELECT password_hash FROM users WHERE email='admin@example.test'").get().password_hash;
  const staff = async role => {
    app.db.prepare('INSERT OR IGNORE INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('u-' + role, 'ADMIN', 'staff-' + role.toLowerCase() + '@example.test', hash, role, new Date().toISOString());
    app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run('u-' + role, role, 'x', new Date().toISOString());
    return (await call('/api/auth/login', {method: 'POST', body: {email: 'staff-' + role.toLowerCase() + '@example.test', password: ADMIN_PW}})).cookie;
  };
  const stepUp = cookie => call('/api/admin/security/step-up', {method: 'POST', cookie, body: {password: ADMIN_PW}});
  return {app, call, staff, stepUp, seen, dir, stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}

test('over HTTP: only the top roles reach the vault, writes need a step-up, and the value is never in any response or audit row', async () => {
  const t = await start();
  try {
    const owner = await t.staff('OWNER'), admin = await t.staff('ADMIN'), lead = await t.staff('CONTENT_LEAD');
    for (const [name, cookie] of [['ADMIN', admin], ['CONTENT_LEAD', lead], ['signed out', undefined]]) {
      assert.ok([401, 403].includes((await t.call('/api/admin/secrets', {cookie})).status), name + ' read');
      assert.ok([401, 403].includes((await t.call('/api/admin/secrets', {method: 'POST', cookie, body: {provider: 'ai', name: 'api_key', value: SECRET}})).status), name + ' write');
    }
    const early = await t.call('/api/admin/secrets', {method: 'POST', cookie: owner, body: {provider: 'ai', name: 'api_key', value: SECRET}});
    assert.equal(early.status, 403);
    assert.equal(early.data.error, 'step_up_required');
    assert.equal((await t.stepUp(owner)).status, 200);
    const made = await t.call('/api/admin/secrets', {method: 'POST', cookie: owner, body: {provider: 'ai', name: 'api_key', value: SECRET}});
    assert.equal(made.status, 201, JSON.stringify(made.data));
    assert.equal(made.data.secret.last4, SECRET.slice(-4));
    const id = made.data.secret.id;
    assert.equal((await t.call('/api/admin/secrets', {method: 'POST', cookie: owner, body: {provider: 'ai', name: 'api_key', value: 'another-value-1234'}})).status, 409);
    const listed = await t.call('/api/admin/secrets', {cookie: owner});
    assert.equal(listed.data.secrets.length, 1);
    assert.equal(listed.data.vaultAvailable, true);
    assert.equal((await t.call('/api/admin/secrets/' + id + '/test', {method: 'POST', cookie: owner})).data.ok, null, 'no tester for ai in this run');
    const rotated = await t.call('/api/admin/secrets/rotate', {method: 'POST', cookie: owner, body: {provider: 'ai', name: 'api_key', value: 'sk-next-value-5678'}});
    assert.equal(rotated.status, 201);
    const nextId = rotated.data.secret.id;
    assert.equal((await t.call('/api/admin/secrets/' + nextId + '/activate', {method: 'POST', cookie: owner, body: {}})).data.error, 'test_required');
    assert.equal((await t.call('/api/admin/secrets/' + nextId + '/activate', {method: 'POST', cookie: owner, body: {untested: true}})).status, 200);
    assert.equal((await t.call('/api/admin/secrets/' + id + '/restore', {method: 'POST', cookie: owner, body: {}})).status, 200);
    assert.equal((await t.call('/api/admin/secrets/' + nextId + '/disable', {method: 'POST', cookie: owner, body: {}})).status, 200);
    const noConfirm = await t.call('/api/admin/secrets/' + id + '/disable', {method: 'POST', cookie: owner, body: {}});
    assert.equal(noConfirm.status, 400); assert.equal(noConfirm.data.error, 'confirm_required', 'the active value needs confirm:true');
    assert.equal((await t.call('/api/admin/secrets/secret-00000000/test', {method: 'POST', cookie: owner})).status, 404);
    assert.equal((await t.call('/api/admin/secrets/not-an-id/test', {method: 'POST', cookie: owner})).status, 404);
    for (const body of [{provider: 'nope', name: 'a', value: SECRET}, {provider: 'ai', name: 'Bad Name', value: SECRET}, {provider: 'ai', name: 'k', value: 'short'}, {}, null]) {
      assert.equal((await t.call('/api/admin/secrets', {method: 'POST', cookie: owner, body: body ?? undefined, raw: body === null ? 'null' : undefined, headers: body === null ? {'Content-Type': 'application/json'} : {}})).status >= 400, true);
    }
    // the value never appears: not in a single response, not in any audit row
    for (const text of t.seen) assert.doesNotMatch(text, /sk-live|ZZtop1234|sk-next-value|another-value/, 'a response carried a secret');
    const audit = JSON.stringify(t.app.db.prepare('SELECT * FROM audit').all());
    assert.doesNotMatch(audit, /sk-live|ZZtop1234|sk-next-value|another-value/, 'the audit carries a secret');
    const actions = t.app.db.prepare("SELECT action FROM audit WHERE target_type='secret'").all().map(r => r.action);
    for (const a of ['SECRET_CREATED', 'SECRET_TESTED', 'SECRET_ROTATION_STARTED', 'SECRET_ACTIVATED', 'SECRET_RESTORED', 'SECRET_DISABLED']) assert.ok(actions.includes(a), 'audited ' + a);
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE action='STEP_UP'").get(), 'the step-up is audited');
  } finally { await t.stop(); }
});

test('the step-up needs the password, and it ends after five minutes', async () => {
  const t = await start();
  try {
    const owner = await t.staff('OWNER');
    assert.equal((await t.call('/api/admin/security/step-up', {method: 'POST', cookie: owner, body: {password: 'wrong-password-123'}})).status, 401);
    assert.equal((await t.call('/api/admin/security/step-up', {method: 'POST', cookie: owner, body: {}})).status, 401);
    const ok = await t.stepUp(owner);
    assert.equal(ok.status, 200);
    assert.ok(Math.abs(Date.parse(ok.data.until) - Date.now() - 300000) < 5000, 'five minutes');
    const status = await t.call('/api/admin/security/status', {cookie: owner});
    assert.equal(status.data.stepUp.active, true);
    t.app.db.prepare("UPDATE staff_stepup SET until_ms=? WHERE user_id='u-OWNER'").run(Date.now() - 1);
    const late = await t.call('/api/admin/secrets', {method: 'POST', cookie: owner, body: {provider: 'ai', name: 'api_key', value: SECRET}});
    assert.equal(late.data.error, 'step_up_required', 'an old step-up does not count');
    assert.equal((await t.call('/api/admin/security/status', {cookie: owner})).data.stepUp.active, false);
  } finally { await t.stop(); }
});

test('without a master key every vault write answers 503 and the rest of the app is unchanged', async () => {
  const t = await start({vaultKey: null});
  try {
    const owner = await t.staff('OWNER');
    await t.stepUp(owner);
    const r = await t.call('/api/admin/secrets', {method: 'POST', cookie: owner, body: {provider: 'ai', name: 'api_key', value: SECRET}});
    assert.equal(r.status, 503);
    assert.equal(r.data.error, 'vault_not_configured');
    const list = await t.call('/api/admin/secrets', {cookie: owner});
    assert.equal(list.status, 200);
    assert.equal(list.data.vaultAvailable, false);
    assert.equal((await t.call('/api/health')).status, 200);
  } finally { await t.stop(); }
});

test('at rest: the database files hold ciphertext only', async () => {
  const t = await start({file: true});
  try {
    const owner = await t.staff('OWNER');
    await t.stepUp(owner);
    assert.equal((await t.call('/api/admin/secrets', {method: 'POST', cookie: owner, body: {provider: 'email', name: 'api_token', value: SECRET}})).status, 201);
    t.app.db.exec('PRAGMA wal_checkpoint(FULL)');
    const row = t.app.db.prepare('SELECT * FROM secrets').get();
    assert.doesNotMatch(JSON.stringify(row), /sk-live|ZZtop/);
    assert.equal(row.last4, SECRET.slice(-4));
    for (const f of readdirSync(t.dir)) assert.ok(!readFileSync(join(t.dir, f)).includes(Buffer.from('ZZtop1234567890')), f + ' holds no plaintext');
  } finally { await t.stop(); }
});

test('providers read the vault first and the environment second', async () => {
  const envSecret = 'env-webhook-secret-0001', vaultSecret = 'vault-webhook-secret-0002';
  const t = await start({paymentSettings: {provider: 'generic', webhookSecret: envSecret}});
  try {
    const event = JSON.stringify({id: 'evt-1', type: 'subscription.updated', data: {}});
    const post = secret => t.call('/api/payments/webhook', {method: 'POST', raw: event, headers: {'Content-Type': 'application/json', 'x-usam-signature': signPaymentPayload(secret, event)}});
    assert.notEqual((await post(envSecret)).status, 401, 'before the vault has a value, the environment value is used');
    assert.equal((await post(vaultSecret)).status, 401);
    const owner = await t.staff('OWNER');
    await t.stepUp(owner);
    const made = await t.call('/api/admin/secrets', {method: 'POST', cookie: owner, body: {provider: 'payments', name: 'webhook_secret', value: vaultSecret}});
    assert.equal(made.status, 201);
    assert.notEqual((await post(vaultSecret)).status, 401, 'the vault value is used first');
    assert.equal((await post(envSecret)).status, 401, 'and the environment value no longer is');
    await t.call('/api/admin/secrets/' + made.data.secret.id + '/disable', {method: 'POST', cookie: owner, body: {confirm: true}});
    assert.notEqual((await post(envSecret)).status, 401, 'with the vault value switched off the environment value works again');
  } finally { await t.stop(); }
});

test('disable: the active value needs confirm, the ciphertext is wiped, a tombstone stays 30 days, then the row goes', () => {
  const {vault, db, advance} = memoryVault();
  const made = vault.create({provider: 'ai', name: 'api_key', value: SECRET, actor: 'u1'});
  assert.throws(() => vault.disable(made.id), /confirm_required/);
  assert.equal(vault.resolve('ai', 'api_key'), SECRET, 'still there after a refused disable');
  const off = vault.disable(made.id, {confirm: true});
  assert.equal(off.status, 'DISABLED'); assert.ok(off.disabled_at);
  const row = db.prepare('SELECT ciphertext, iv, tag, last4 FROM secrets WHERE id=?').get(made.id);
  assert.deepEqual([row.ciphertext, row.iv, row.tag], ['', '', ''], 'nothing left to decrypt');
  assert.equal(vault.resolve('ai', 'api_key'), null);
  advance(TOMBSTONE_MS - 1000);
  assert.equal(vault.sweep(), 0, 'kept inside the retention');
  advance(2000);
  assert.equal(vault.sweep(), 1);
});

test('rotation: the replaced pending value is wiped, an expired retiring value is wiped by the sweep', () => {
  const {vault, db, advance} = memoryVault({testers: {ai: async () => ({ok: true})}});
  vault.create({provider: 'ai', name: 'api_key', value: 'sk-old-value-000001', actor: 'u1'});
  const first = vault.rotate({provider: 'ai', name: 'api_key', value: 'sk-new-value-000002', actor: 'u1'});
  vault.rotate({provider: 'ai', name: 'api_key', value: 'sk-new-value-000003', actor: 'u1'});
  assert.equal(db.prepare('SELECT ciphertext FROM secrets WHERE id=?').get(first.id).ciphertext, '');
  const pending = vault.list().find(x => x.status === 'PENDING');
  vault.activate(pending.id, {untested: true});
  advance(OVERLAP_MS + 1000);
  vault.sweep();
  const retired = vault.list().find(x => x.version === 1);
  assert.equal(retired.status, 'DISABLED');
  assert.equal(db.prepare('SELECT ciphertext FROM secrets WHERE id=?').get(retired.id).ciphertext, '');
});

test('a value that cannot be decrypted gives null once, logs only the name, and shows as degraded', () => {
  const warnings = [];
  const {vault, db} = memoryVault({warn: (...a) => warnings.push(a.join(' '))});
  vault.create({provider: 'ai', name: 'api_key', value: SECRET, actor: 'u1'});
  db.prepare("UPDATE secrets SET tag=? WHERE provider='ai'").run(Buffer.alloc(16).toString('base64'));
  assert.equal(vault.resolve('ai', 'api_key'), null);
  assert.equal(vault.resolve('ai', 'api_key'), null);
  assert.deepEqual(vault.degraded(), ['ai:api_key']);
  assert.equal(warnings.length, 1);
  assert.doesNotMatch(warnings.join(), new RegExp(SECRET));
});
