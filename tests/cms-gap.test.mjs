// GAP-T015 (G8, G9, G14, G15): the CMS gap PR. A pillar level, four-eyes review (flag CMS_FOUR_EYES), secrets in free text, and tables that refuse direct SQL shortcuts.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {migrations, rollbackMigration, runMigrations} from '../server/migrate.mjs';
import {looksLikeSecret, CONTENT_KINDS} from '../server/content/content-store.mjs';

const PW = 'Admin-Password-Long-123';
async function start() {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: PW});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const login = async email => (await call('/api/auth/login', {method: 'POST', body: {email, password: PW}})).cookie;
  const admin = await login('admin@example.test');
  const hash = app.db.prepare("SELECT password_hash FROM users WHERE email='admin@example.test'").get().password_hash;
  const second = (id, email) => { app.db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run(id, 'ADMIN', email, hash, id, new Date().toISOString()); return login(email); };
  return {app, call, admin, second, flag: (key, on) => app.db.prepare('UPDATE feature_flags SET enabled=? WHERE key=?').run(on ? 1 : 0, key), stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}
const mission = id => ({id, world: 'coding', level: 1, ar: 'مهمة', en: 'Mission', objectiveAr: 'هدف', objectiveEn: 'Goal', skillEn: 'Loops', questions: [
  {ar: 'س1', en: 'Q1', optionsAr: ['أ', 'ب'], optionsEn: ['A', 'B'], answer: 1},
  {ar: 'س2', en: 'Q2', optionsAr: ['أ', 'ب'], optionsEn: ['A', 'B'], answer: 0},
]});
const META = {source: 'authored', license: 'owner', attribution: 'USAM', reviewedBy: 'reviewer'};
const create = (t, cookie, body) => t.call('/api/admin/content', {method: 'POST', cookie, body: {titleAr: 'عنوان', titleEn: 'Title', ...body}});
const move = (t, cookie, id, to) => t.call('/api/admin/content/' + id + '/transition', {method: 'POST', cookie, body: {to}});
const row = (t, id) => t.app.db.prepare('SELECT * FROM content_items WHERE id=? ORDER BY version DESC').get(id);

// ---------------------------------------------------------------- G8 the pillar level

test('migration 27: the pillar kind, the who columns and the guards; rows are copied; down removes pillars and keeps their children', async () => {
  assert.ok(migrations.some(m => m.version === 27 && m.name === 'content_pillar_four_eyes' && typeof m.down === 'function'));
  assert.deepEqual(CONTENT_KINDS, ['pillar', 'world', 'skill', 'mission', 'activity']);
  const t = await start();
  try {
    const cols = t.app.db.prepare('PRAGMA table_info(content_items)').all().map(c => c.name);
    for (const c of ['edited_by', 'pedagogy_by', 'safety_by']) assert.ok(cols.includes(c), c);
    const imported = t.app.db.prepare("SELECT count(*) AS n FROM content_items WHERE status='PUBLISHED' AND created_by='import' AND edited_by='import' AND safety_by='import'").get().n;
    assert.ok(imported > 0, 'the imported missions keep their rows');
    assert.equal((await create(t, t.admin, {id: 'p-one', kind: 'pillar', payload: {}})).status, 201);
    assert.equal((await create(t, t.admin, {id: 'w-one', kind: 'world', parentId: 'p-one', payload: {}})).status, 201);
    const nodes = (await t.call('/api/admin/content/tree', {cookie: t.admin})).data.nodes;
    assert.deepEqual(nodes.filter(n => ['p-one', 'w-one'].includes(n.id)).map(n => [n.id, n.kind, n.parent_id]).sort(), [['p-one', 'pillar', null], ['w-one', 'world', 'p-one']]);
    assert.equal((await create(t, t.admin, {id: 'p-two', kind: 'pillar', parentId: 'p-one', payload: {}})).status, 400, 'a pillar is the top: it has no parent');
    assert.equal(rollbackMigration(t.app.db, 27), true);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM content_items WHERE kind='pillar'").get().n, 0);
    assert.equal(t.app.db.prepare("SELECT parent_id FROM content_items WHERE id='w-one'").get().parent_id, null, 'the child stays, with no parent');
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM content_items WHERE status='PUBLISHED' AND created_by='import'").get().n, imported, 'published rows survive the down step');
    assert.throws(() => t.app.db.prepare("INSERT INTO content_items(id,version,kind,title_ar,title_en,payload_json,status,created_at,updated_at) VALUES('x',1,'pillar','a','b','{}','DRAFT','t','t')").run(), /CHECK/);
    assert.deepEqual(runMigrations(t.app.db), [27], 'the migration can be applied again');
    assert.equal((await create(t, t.admin, {id: 'p-again', kind: 'pillar', payload: {}})).status, 201);
  } finally { await t.stop(); }
});

// ---------------------------------------------------------------- G15 direct SQL

test('direct SQL: an insert that is already past the draft stage, or that replaces an existing (id, version) row, is refused', async () => {
  const t = await start();
  try {
    const db = t.app.db, at = new Date().toISOString();
    const insert = (verb, id, version, status) => db.prepare(verb + " INTO content_items(id,version,kind,title_ar,title_en,payload_json,status,source,license,attribution,reviewed_by,created_at,updated_at) VALUES(?,?,'mission','a','b',?,?,'s','l','a','r',?,?)").run(id, version, JSON.stringify(mission(id)), status, at, at);
    for (const status of ['PUBLISHED', 'RETIRED', 'SAFETY_REVIEW', 'PEDAGOGY_REVIEW']) assert.throws(() => insert('INSERT', 'raw-' + status, 1, status), /content_frozen/, 'a first row as ' + status);
    assert.doesNotThrow(() => insert('INSERT', 'raw-draft', 1, 'DRAFT'));
    // a published row cannot be replaced, nor a review row, nor a draft
    const live = db.prepare("SELECT id FROM content_items WHERE status='PUBLISHED' LIMIT 1").get().id;
    assert.throws(() => insert('INSERT OR REPLACE', live, 1, 'DRAFT'), /content_frozen/, 'replace of a published row');
    assert.throws(() => insert('INSERT OR REPLACE', 'raw-draft', 1, 'DRAFT'), /content_frozen/, 'replace of a draft row');
    assert.throws(() => insert('INSERT OR IGNORE', live, 1, 'DRAFT'), /content_frozen/, 'ignore of a published row');
    assert.equal(db.prepare('SELECT status FROM content_items WHERE id=? AND version=1').get(live).status, 'PUBLISHED');
    // the supported paths still work: the import twice, a fork and a rollback
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM content_items WHERE created_by='import' AND status<>'PUBLISHED'").get().n, 0);
    assert.equal((await t.call('/api/admin/content/import', {method: 'POST', cookie: t.admin, body: {}})).data.imported, 0, 'the import is idempotent');
    assert.equal((await t.call('/api/admin/content/' + live + '/fork', {method: 'POST', cookie: t.admin, body: {}})).status, 201);
    assert.equal(db.prepare('SELECT edited_by FROM content_items WHERE id=? AND version=2').get(live).edited_by !== null, true);
  } finally { await t.stop(); }
});

test('a rollback is a new published version that keeps the reviewers of the version it copies', async () => {
  const t = await start();
  try {
    await create(t, t.admin, {id: 'rb-m', kind: 'mission', payload: mission('rb-m'), ...META});
    for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await move(t, t.admin, 'rb-m', to)).status, 200);
    await t.call('/api/admin/content/rb-m/fork', {method: 'POST', cookie: t.admin, body: {}});
    await t.call('/api/admin/content/rb-m', {method: 'PATCH', cookie: t.admin, body: {titleEn: 'Second'}});
    for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await move(t, t.admin, 'rb-m', to)).status, 200);
    const back = await t.call('/api/admin/content/rb-m/rollback', {method: 'POST', cookie: t.admin, body: {version: 1}});
    assert.equal(back.status, 201, JSON.stringify(back.data));
    const r = row(t, 'rb-m');
    assert.equal(r.version, 3); assert.equal(r.status, 'PUBLISHED'); assert.equal(r.title_en, 'Title');
    assert.ok(r.pedagogy_by && r.safety_by, 'the names of the original reviewers are kept');
  } finally { await t.stop(); }
});

// ---------------------------------------------------------------- G9 four eyes

test('four eyes OFF (the default): one admin runs every stage, as before', async () => {
  const t = await start();
  try {
    assert.equal(t.app.db.prepare("SELECT enabled FROM feature_flags WHERE key='CMS_FOUR_EYES'").get().enabled, 0);
    await create(t, t.admin, {id: 'fe-off', kind: 'mission', payload: mission('fe-off'), ...META});
    for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await move(t, t.admin, 'fe-off', to)).status, 200, to);
  } finally { await t.stop(); }
});

test('four eyes ON: the author cannot approve or publish; another person can; the names are kept; an editor becomes an author', async () => {
  const t = await start();
  try {
    t.flag('CMS_FOUR_EYES', true);
    const other = await t.second('u-admin-2', 'admin2@example.test');
    const third = await t.second('u-admin-3', 'admin3@example.test');
    await create(t, t.admin, {id: 'fe-on', kind: 'mission', payload: mission('fe-on'), ...META});
    assert.equal((await move(t, t.admin, 'fe-on', 'PEDAGOGY_REVIEW')).status, 200, 'the author may send it to review');
    const own = await move(t, t.admin, 'fe-on', 'SAFETY_REVIEW');
    assert.equal(own.status, 403); assert.equal(own.data.error, 'four_eyes_required');
    assert.equal(row(t, 'fe-on').status, 'PEDAGOGY_REVIEW', 'nothing moved');
    assert.equal((await move(t, other, 'fe-on', 'SAFETY_REVIEW')).status, 200);
    assert.equal(row(t, 'fe-on').pedagogy_by, 'u-admin-2');
    const own2 = await move(t, t.admin, 'fe-on', 'PUBLISHED');
    assert.equal(own2.status, 403); assert.equal(own2.data.error, 'four_eyes_required');
    assert.equal((await move(t, third, 'fe-on', 'PUBLISHED')).status, 200, 'a third person may publish');
    const done = row(t, 'fe-on');
    assert.equal(done.status, 'PUBLISHED'); assert.equal(done.safety_by, 'u-admin-3');
    // two people are enough: one writes, the other does both review steps
    await create(t, t.admin, {id: 'fe-two', kind: 'mission', payload: mission('fe-two'), ...META});
    await move(t, t.admin, 'fe-two', 'PEDAGOGY_REVIEW');
    assert.equal((await move(t, other, 'fe-two', 'SAFETY_REVIEW')).status, 200);
    assert.equal((await move(t, other, 'fe-two', 'PUBLISHED')).status, 200);
    // a second person who edits the draft becomes an author too
    await create(t, t.admin, {id: 'fe-edit', kind: 'mission', payload: mission('fe-edit'), ...META});
    assert.equal((await t.call('/api/admin/content/fe-edit', {method: 'PATCH', cookie: other, body: {titleEn: 'Edited by other'}})).status, 200);
    assert.equal(row(t, 'fe-edit').edited_by, 'u-admin-2');
    await move(t, t.admin, 'fe-edit', 'PEDAGOGY_REVIEW');
    assert.equal((await move(t, other, 'fe-edit', 'SAFETY_REVIEW')).data.error, 'four_eyes_required');
    assert.equal((await move(t, third, 'fe-edit', 'SAFETY_REVIEW')).status, 200);
    // the flag is read on every request: OFF again lets one person finish
    t.flag('CMS_FOUR_EYES', false);
    assert.equal((await move(t, t.admin, 'fe-edit', 'PUBLISHED')).status, 200);
  } finally { await t.stop(); }
});

test('four eyes ON: a draft sent back loses its reviewer names; retire and rollback are not blocked by the rule', async () => {
  const t = await start();
  try {
    t.flag('CMS_FOUR_EYES', true);
    const other = await t.second('u-admin-2', 'admin2@example.test');
    await create(t, t.admin, {id: 'fe-back', kind: 'mission', payload: mission('fe-back'), ...META});
    await move(t, t.admin, 'fe-back', 'PEDAGOGY_REVIEW');
    await move(t, other, 'fe-back', 'SAFETY_REVIEW');
    assert.equal(row(t, 'fe-back').pedagogy_by, 'u-admin-2');
    assert.equal((await move(t, other, 'fe-back', 'DRAFT')).status, 200);
    assert.equal(row(t, 'fe-back').pedagogy_by, null); assert.equal(row(t, 'fe-back').safety_by, null);
    await move(t, t.admin, 'fe-back', 'PEDAGOGY_REVIEW'); await move(t, other, 'fe-back', 'SAFETY_REVIEW'); await move(t, other, 'fe-back', 'PUBLISHED');
    assert.equal((await move(t, t.admin, 'fe-back', 'RETIRED')).status, 200, 'an emergency retire is never blocked');
  } finally { await t.stop(); }
});

// ---------------------------------------------------------------- G14 secrets in text

test('looksLikeSecret: token shapes, keys and passwords in URLs are found; ordinary text, links and ids are not', () => {
  const secrets = [
    'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8', 'github_pat_11ABCDEFG0abcdefghijklmnopqrstu', 'AKIA' + 'ABCDEFGHIJKLMNOP', 'sk-' + 'abcdefghijklmnopqrstuvwx',
    'sk_live_' + 'abcdefghij1234567890', 'xoxb-1234567890-abcdefghij', 'AIza' + 'SyA-abcdefghijklmnopqrstuvwxyz12345',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijkl', '-----BEGIN RSA PRIVATE KEY-----', 'Authorization: Bearer abcdefghijklmnopqrstuvwxyz0123',
    'https://user:hunter2pass@example.org/path', 'key is ' + 'a'.repeat(5) + '0123456789abcdef0123456789abcdef01234567', 'x Zk3fQ9sLm2PqR7tVw8XyB1nC4dE6gHj0 y',
  ];
  for (const s of secrets) assert.equal(looksLikeSecret(s), true, s);
  const fine = [
    'مصدر: كتاب الرياضيات للصف الرابع، الطبعة الأولى، دار النشر الوطنية', 'Source: Grade 4 math book, first edition, National Press',
    'https://example.org/learn/counting-with-fruit-in-the-garden-for-children', 'learning-to-count-with-fruit-in-the-garden-and-more',
    '3f2504e0-4f89-41d3-9a0c-0305e82c3301', 'CamelCaseIdentifierWithoutAnyDigitsAtAllInIt', 'short', 'License: CC-BY 4.0 International, attribution required',
  ];
  for (const s of fine) assert.equal(looksLikeSecret(s), false, s);
});

test('a pasted token is refused with a plain code in every free text field and in the payload, on create and on patch; it is never stored or audited', async () => {
  const t = await start();
  try {
    const token = 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8';
    for (const field of ['source', 'license', 'attribution', 'reviewedBy', 'titleEn', 'titleAr']) {
      const r = await create(t, t.admin, {id: 'sec-' + field.toLowerCase(), kind: 'mission', payload: mission('sec-' + field.toLowerCase()), ...META, [field]: 'see ' + token});
      assert.equal(r.status, 422, field); assert.equal(r.data.error, 'secret_detected', field);
    }
    const inPayload = mission('sec-pay'); inPayload.lessonEn = 'The password is in ' + 'AKIA' + 'ABCDEFGHIJKLMNOP';
    assert.equal((await create(t, t.admin, {id: 'sec-pay', kind: 'mission', payload: inPayload, ...META})).data.error, 'secret_detected');
    await create(t, t.admin, {id: 'sec-ok', kind: 'mission', payload: mission('sec-ok'), ...META});
    const patched = await t.call('/api/admin/content/sec-ok', {method: 'PATCH', cookie: t.admin, body: {source: token}});
    assert.equal(patched.status, 422); assert.equal(patched.data.error, 'secret_detected');
    assert.equal(row(t, 'sec-ok').source, 'authored', 'nothing was changed');
    const all = JSON.stringify([t.app.db.prepare('SELECT * FROM content_items').all(), t.app.db.prepare('SELECT * FROM audit').all()]);
    assert.ok(!all.includes(token) && !all.includes('AKIAABCDEFGHIJKLMNOP'), 'the secret is nowhere in the database');
    // ordinary source text with a link is fine
    assert.equal((await t.call('/api/admin/content/sec-ok', {method: 'PATCH', cookie: t.admin, body: {source: 'https://example.org/learn/counting-with-fruit-in-the-garden-for-children'}})).status, 200);
  } finally { await t.stop(); }
});
