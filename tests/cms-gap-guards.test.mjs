// GAP-T015, review round 1: the database guards (key, version order, review path), every editor counts for four eyes, rollback and retire with four eyes ON,
// import atomicity, migrated legacy rows, and the wider secret scan (formats, disguises, ids, keys, and the text that must NOT be refused).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {rollbackMigration, runMigrations} from '../server/migrate.mjs';
import {looksLikeSecret, importExistingContent} from '../server/content/content-store.mjs';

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
const patch = (t, cookie, id, body) => t.call('/api/admin/content/' + id, {method: 'PATCH', cookie, body});
const row = (t, id, version) => t.app.db.prepare('SELECT * FROM content_items WHERE id=?' + (version ? ' AND version=?' : ' ORDER BY version DESC')).get(...(version ? [id, version] : [id]));
async function publishAs(t, cookie, id) { for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await move(t, cookie, id, to)).status, 200, to); }

// ---------------------------------------------------------------- the table guards

test('direct SQL cannot delete a published row by a key collision, change an id or a version, jump the version order, or skip a review stage', async () => {
  const t = await start();
  try {
    const db = t.app.db, at = new Date().toISOString();
    await create(t, t.admin, {id: 'g-m', kind: 'mission', payload: mission('g-m'), ...META});
    await publishAs(t, t.admin, 'g-m');
    await t.call('/api/admin/content/g-m/fork', {method: 'POST', cookie: t.admin, body: {}});
    assert.equal(row(t, 'g-m').version, 2);
    // the collision that used to delete the published version 1 without a trigger
    assert.throws(() => db.prepare("UPDATE OR REPLACE content_items SET version=1 WHERE id='g-m' AND version=2").run(), /content_frozen/);
    assert.equal(row(t, 'g-m', 1).status, 'PUBLISHED', 'version 1 is still there');
    assert.throws(() => db.prepare("UPDATE content_items SET id='g-other' WHERE id='g-m' AND version=2").run(), /content_frozen/);
    assert.throws(() => db.prepare("UPDATE content_items SET version=7 WHERE id='g-m' AND version=2").run(), /content_frozen/);
    const ins = (id, version) => db.prepare("INSERT INTO content_items(id,version,kind,title_ar,title_en,payload_json,status,created_at,updated_at) VALUES(?,?,'mission','a','b','{}','DRAFT',?,?)").run(id, version, at, at);
    assert.throws(() => ins('g-m', 2), /content_frozen/, 'the same version');
    assert.throws(() => ins('g-m', 1), /content_frozen/, 'a lower version');
    assert.throws(() => ins('g-m', 9), /content_frozen/, 'a gap in the versions');
    assert.throws(() => ins('g-new', 2), /content_frozen/, 'a new id starts at 1');
    assert.doesNotThrow(() => ins('g-new', 1));
    // the review path: no skipping, and a name is needed
    assert.throws(() => db.prepare("UPDATE content_items SET status='SAFETY_REVIEW', pedagogy_by='x' WHERE id='g-m' AND version=2").run(), /content_frozen/, 'DRAFT to SAFETY_REVIEW');
    db.prepare("UPDATE content_items SET status='PEDAGOGY_REVIEW' WHERE id='g-m' AND version=2").run();
    assert.throws(() => db.prepare("UPDATE content_items SET status='SAFETY_REVIEW' WHERE id='g-m' AND version=2").run(), /content_frozen/, 'no pedagogy name');
    db.prepare("UPDATE content_items SET status='SAFETY_REVIEW', pedagogy_by='x' WHERE id='g-m' AND version=2").run();
    assert.throws(() => db.prepare("UPDATE content_items SET status='PUBLISHED' WHERE id='g-m' AND version=2").run(), /content_frozen/, 'no safety name');
    assert.doesNotThrow(() => db.prepare("UPDATE content_items SET status='PUBLISHED', safety_by='y' WHERE id='g-m' AND version=2").run());
  } finally { await t.stop(); }
});

test('rows made before migration 27 get names for their reviewers and a list of editors, and the guards still let the workflow run', async () => {
  const t = await start();
  try {
    const db = t.app.db, at = new Date().toISOString();
    assert.equal(rollbackMigration(db, 27), true);
    // the shape of migration 19: a published row, a draft, and one in safety review, all written by a person
    const old = (id, status) => db.prepare("INSERT INTO content_items(id,version,kind,title_ar,title_en,payload_json,status,source,license,attribution,reviewed_by,created_by,created_at,updated_at) VALUES(?,1,'mission','a','b',?,?,'s','l','a','r','u-writer',?,?)").run(id, JSON.stringify(mission(id)), status, at, at);
    old('leg-pub', 'PUBLISHED'); old('leg-draft', 'DRAFT'); old('leg-safe', 'SAFETY_REVIEW');
    assert.deepEqual(runMigrations(db), [27]);
    assert.deepEqual([row(t, 'leg-pub').pedagogy_by, row(t, 'leg-pub').safety_by, row(t, 'leg-pub').edited_by, row(t, 'leg-pub').editors_json], ['u-writer', 'u-writer', 'u-writer', '["u-writer"]']);
    assert.deepEqual([row(t, 'leg-draft').pedagogy_by, row(t, 'leg-draft').safety_by], [null, null]);
    assert.equal(row(t, 'leg-safe').pedagogy_by, 'u-writer');
    assert.equal((await move(t, t.admin, 'leg-safe', 'PUBLISHED')).status, 200, 'a legacy row in review can be published');
    assert.equal(row(t, 'leg-safe').safety_by !== null, true);
    // a rollback to the legacy published row works and keeps its names
    await t.call('/api/admin/content/leg-pub/fork', {method: 'POST', cookie: t.admin, body: {}});
    await patch(t, t.admin, 'leg-pub', {titleEn: 'Two'}); await publishAs(t, t.admin, 'leg-pub');
    assert.equal((await t.call('/api/admin/content/leg-pub/rollback', {method: 'POST', cookie: t.admin, body: {version: 1}})).status, 201);
    assert.equal(row(t, 'leg-pub').pedagogy_by, 'u-writer');
  } finally { await t.stop(); }
});

test('the import is one unit: a failure half way leaves nothing behind, and every imported row walked all the stages', async () => {
  const t = await start();
  try {
    const circular = {id: 'imp-bad'}; circular.self = circular;
    assert.throws(() => importExistingContent(t.app.db, [mission('imp-good'), circular], new Date().toISOString()));
    assert.equal(row(t, 'imp-good'), undefined, 'the first mission was rolled back with the failure');
    assert.equal(importExistingContent(t.app.db, [mission('imp-good')], new Date().toISOString()), 1);
    assert.equal(row(t, 'imp-good').status, 'PUBLISHED');
    assert.equal(importExistingContent(t.app.db, [mission('imp-good')], new Date().toISOString()), 0, 'idempotent');
  } finally { await t.stop(); }
});

// ---------------------------------------------------------------- four eyes, the harder cases

test('four eyes ON: every earlier editor counts (A writes, B edits, A edits again: B still cannot approve)', async () => {
  const t = await start();
  try {
    t.flag('CMS_FOUR_EYES', true);
    const b = await t.second('u-b', 'b@example.test'), c = await t.second('u-c', 'c@example.test');
    await create(t, t.admin, {id: 'aba', kind: 'mission', payload: mission('aba'), ...META});
    await patch(t, b, 'aba', {titleEn: 'by b'}); await patch(t, t.admin, 'aba', {titleEn: 'by a again'});
    assert.equal(row(t, 'aba').edited_by !== 'u-b', true, 'the last editor is A');
    assert.equal(JSON.parse(row(t, 'aba').editors_json).length >= 2, true);
    await move(t, t.admin, 'aba', 'PEDAGOGY_REVIEW');
    assert.equal((await move(t, b, 'aba', 'SAFETY_REVIEW')).data.error, 'four_eyes_required', 'B edited it once');
    assert.equal((await move(t, c, 'aba', 'SAFETY_REVIEW')).status, 200);
    assert.equal((await move(t, b, 'aba', 'PUBLISHED')).data.error, 'four_eyes_required');
    assert.equal((await move(t, c, 'aba', 'PUBLISHED')).status, 200);
  } finally { await t.stop(); }
});

test('four eyes ON: a rollback is a publish (the authors of that version cannot restore it alone), and an emergency retire is never blocked', async () => {
  const t = await start();
  try {
    const other = await t.second('u-other', 'other@example.test');
    await create(t, t.admin, {id: 'rb-fe', kind: 'mission', payload: mission('rb-fe'), ...META});
    await publishAs(t, t.admin, 'rb-fe');                                   // flag OFF: one person
    await t.call('/api/admin/content/rb-fe/fork', {method: 'POST', cookie: t.admin, body: {}});
    await patch(t, t.admin, 'rb-fe', {titleEn: 'Two'}); await publishAs(t, t.admin, 'rb-fe');
    t.flag('CMS_FOUR_EYES', true);
    const own = await t.call('/api/admin/content/rb-fe/rollback', {method: 'POST', cookie: t.admin, body: {version: 1}});
    assert.equal(own.status, 403); assert.equal(own.data.error, 'four_eyes_required');
    assert.equal(row(t, 'rb-fe').version, 2, 'nothing was written');
    const done = await t.call('/api/admin/content/rb-fe/rollback', {method: 'POST', cookie: other, body: {version: 1}});
    assert.equal(done.status, 201, JSON.stringify(done.data));
    assert.equal(row(t, 'rb-fe').safety_by, 'u-other', 'the person who restored it is the one who published it');
    // emergency retire while a draft is open, by the author, with the flag ON
    await t.call('/api/admin/content/rb-fe/fork', {method: 'POST', cookie: t.admin, body: {}});
    assert.equal(row(t, 'rb-fe').status, 'DRAFT');
    assert.equal((await move(t, t.admin, 'rb-fe', 'RETIRED')).status, 200, 'retire is never blocked');
    assert.equal(row(t, 'rb-fe', 3).status, 'RETIRED');
  } finally { await t.stop(); }
});

test('four eyes: the flag cannot fail open (the route reads it on every move, and a missing reader is an error, not OFF)', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../server/routes/content.mjs', import.meta.url), 'utf8');
  assert.ok(!/typeof flagOn/.test(src), 'no typeof guard around the flag');
  assert.match(src, /fourEyes: flagOn\('CMS_FOUR_EYES'\)/);
});

// ---------------------------------------------------------------- the secret scan

test('looksLikeSecret: more formats, and the disguises (spaces, dots, Arabic digits, invisible characters)', () => {
  const keys = [
    'aws_secret_access_key = ' + 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', 'npm_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8', 'glpat-' + 'abcdefghij1234567890',
    'https://hooks.slack.com/services/T0000000/B0000000/abcdefghijklmnopqrstuvwx', 'password: hunter2pass99', 'api_key=' + 'abc123def456ghi789', 'SG.' + 'abcdefghijklmnop1234.abcdefghijklmnop5678',
    'SK' + '0123456789abcdef0123456789abcdef', 'pypi-' + 'AgEIcHlwaS5vcmcCJGFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3eHl6', 'AccountKey=' + 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGH==',
    '"private_key": "-----BEGIN"', 'MTA3NzEyMzQ1Njc4OTAxMjM0NQ.' + 'GabcDE.' + 'abcdefghijklmnopqrstuvwxyz0',
    'ghp_ ' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8', 'ghp.' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8', 'AKIA' + '٠١٢٣٤٥٦٧٨٩ABCDEF', 'gh\u200bp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8',
  ];
  for (const s of keys) assert.equal(looksLikeSecret(s), true, s);
});

test('looksLikeSecret: ordinary text is NOT refused (lessons about passwords, camel case, labelled hashes, links, Arabic)', () => {
  const fine = [
    'Chapter3IntroductionToMultiplicationAndDivisionForGrade4', 'Lesson: a strong password has many different letters', 'كلمة السر: اختر كلمة قوية ولا تشاركها مع أحد',
    'Source: git commit 3f2504e04f8941d39a0c0305e82c3301a1b2c3d4 of the course repository', 'sha256: ' + 'a'.repeat(64), 'https://example.org/learn/counting-with-fruit-in-the-garden-for-children?lang=en',
    'The password: choose one', 'token economy: children earn tokens for good work', 'ISBN 978-3-16-148410-0, DOI 10.1000/xyz123, first edition',
  ];
  for (const s of fine) assert.equal(looksLikeSecret(s), false, s);
  assert.equal(looksLikeSecret('key ' + 'a1b2c3d4e5'.repeat(4) + ' unlabelled'), true, 'a long hex-like string with no label is refused');
});

test('a secret is refused as an id, as a key name of a payload object, and in the free text; nothing is stored', async () => {
  const t = await start();
  try {
    const key = 'ghp_' + 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8';
    const asId = await create(t, t.admin, {id: key, kind: 'activity', payload: {type: 'choose_one'}});
    assert.equal(asId.status, 422); assert.equal(asId.data.error, 'secret_detected');
    const asKey = await create(t, t.admin, {id: 'k-obj', kind: 'activity', payload: {[key]: 1}});
    assert.equal(asKey.status, 422); assert.equal(asKey.data.error, 'secret_detected');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM content_items WHERE id IN (?, ?)').get(key, 'k-obj').n, 0);
    const all = JSON.stringify([t.app.db.prepare('SELECT * FROM content_items').all(), t.app.db.prepare('SELECT * FROM audit').all(), asId.data, asKey.data]);
    assert.ok(!all.includes(key));
  } finally { await t.stop(); }
});
