// T015 (P-22): versioned CMS. Workflow, authorization, version pinning, rollback, and no answer keys for learners.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {missions} from '../src/data.js';
import {migrations, rollbackMigration} from '../server/migrate.mjs';
import {TRANSITIONS, CONTENT_STATUSES, validateMissionPayload} from '../server/content/content-store.mjs';

async function start() {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123', moderatorEmail: 'mod@example.test', moderatorPassword: 'Moderator-Password-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const login = async (email, password) => (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
  const admin = await login('admin@example.test', 'Admin-Password-Long-123');
  const moderator = await login('mod@example.test', 'Moderator-Password-123');
  await call('/api/auth/register', {method: 'POST', body: {email: 'cms@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
  const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'cms@example.test').id;
  await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
  const guardian = await login('cms@example.test', 'Guardian-Password-123');
  const learnerId = (await call('/api/guardians/learners', {method: 'POST', cookie: guardian, body: {nickname: 'CMS Kid', ageYear: 10}})).data.id;
  const kid = (await call('/api/guardians/learners/' + learnerId + '/enter', {method: 'POST', cookie: await login('cms@example.test', 'Guardian-Password-123'), body: {}})).cookie;
  return {app, call, admin, moderator, guardian: await login('cms@example.test', 'Guardian-Password-123'), kid, learnerId, stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}

const mission = id => ({id, world: 'coding', level: 1, ar: 'مهمة', en: 'Mission', objectiveAr: 'هدف', objectiveEn: 'Goal', skillEn: 'Loops', questions: [
  {ar: 'س1', en: 'Q1', optionsAr: ['أ', 'ب'], optionsEn: ['A', 'B'], answer: 1, hintAr: 'ت', hintEn: 'h', explainAr: 'ش', explainEn: 'e'},
  {ar: 'س2', en: 'Q2', optionsAr: ['أ', 'ب'], optionsEn: ['A', 'B'], answer: 0, hintAr: 'ت', hintEn: 'h', explainAr: 'ش', explainEn: 'e'},
]});

async function publish(t, id, payload, meta = {source: 'authored', license: 'owner', attribution: 'USAM', reviewedBy: 'reviewer'}) {
  const made = await t.call('/api/admin/content', {method: 'POST', cookie: t.admin, body: {id, kind: 'mission', titleAr: 'عنوان', titleEn: 'Title', payload, ...meta}});
  assert.equal(made.status, 201, JSON.stringify(made.data));
  for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) {
    const r = await t.call('/api/admin/content/' + id + '/transition', {method: 'POST', cookie: t.admin, body: {to}});
    assert.equal(r.status, 200, to + ' ' + JSON.stringify(r.data));
  }
}

test('migration 19 adds content_items and the session pin, and it rolls back', () => {
  assert.ok(migrations.some(m => m.version === 19 && m.name === 'content_items' && typeof m.down === 'function'));
  const t = createApp({database: ':memory:', secureCookies: false, publicOrigin: ''});
  try {
    assert.ok(t.db.prepare("SELECT 1 FROM sqlite_master WHERE name='content_items'").get());
    const cols = t.db.prepare('PRAGMA table_info(learning_sessions)').all().map(c => c.name);
    assert.ok(cols.includes('content_version') && cols.includes('content_snapshot'));
    assert.equal(rollbackMigration(t.db, 19), true);
    assert.ok(!t.db.prepare("SELECT 1 FROM sqlite_master WHERE name='content_items'").get());
    assert.ok(!t.db.prepare('PRAGMA table_info(learning_sessions)').all().some(c => c.name === 'content_version'));
  } finally { t.db.close(); }
});

test('workflow: only the listed transitions are allowed', () => {
  assert.deepEqual(CONTENT_STATUSES, ['DRAFT', 'PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED', 'RETIRED']);
  assert.deepEqual(TRANSITIONS.DRAFT, ['PEDAGOGY_REVIEW']);
  assert.deepEqual(TRANSITIONS.SAFETY_REVIEW, ['PUBLISHED', 'DRAFT']);
  assert.deepEqual(TRANSITIONS.PUBLISHED, ['RETIRED']);
  assert.deepEqual(TRANSITIONS.RETIRED, []);
});

test('the existing missions are imported once as published version 1', async () => {
  const t = await start();
  try {
    const n = t.app.db.prepare("SELECT count(*) AS n FROM content_items WHERE kind='mission' AND status='PUBLISHED' AND version=1").get().n;
    assert.equal(n, missions.length);
    const again = await t.call('/api/admin/content/import', {method: 'POST', cookie: t.admin, body: {}});
    assert.equal(again.data.imported, 0, 'the import is idempotent');
    const catalog = await t.call('/api/catalog');
    assert.equal(catalog.data.missions.length, missions.length, 'the runtime still lists every existing mission');
    assert.ok(!JSON.stringify(catalog.data).includes('"answer"'), 'no answer keys in the public catalog');
  } finally { await t.stop(); }
});

test('authorization: learner, guardian, moderator and signed-out callers cannot use the CMS', async () => {
  const t = await start();
  try {
    const body = {id: 'x-1', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: mission('x-1')};
    for (const [name, cookie] of [['signed out', undefined], ['learner', t.kid], ['guardian', t.guardian], ['moderator', t.moderator]]) {
      const read = await t.call('/api/admin/content/tree', {cookie});
      assert.ok([401, 403].includes(read.status), name + ' read ' + read.status);
      const write = await t.call('/api/admin/content', {method: 'POST', cookie, body});
      assert.ok([401, 403].includes(write.status), name + ' write ' + write.status);
    }
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM content_items WHERE id='x-1'").get().n, 0);
  } finally { await t.stop(); }
});

test('workflow over HTTP: no skipping, publish needs source, license, attribution and reviewer, everything is audited', async () => {
  const t = await start();
  try {
    const made = await t.call('/api/admin/content', {method: 'POST', cookie: t.admin, body: {id: 'cms-a', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: mission('cms-a')}});
    assert.equal(made.status, 201);
    assert.equal((await t.call('/api/admin/content/cms-a/transition', {method: 'POST', cookie: t.admin, body: {to: 'PUBLISHED'}})).status, 409, 'draft cannot jump to published');
    assert.equal((await t.call('/api/admin/content/cms-a/transition', {method: 'POST', cookie: t.admin, body: {to: 'SAFETY_REVIEW'}})).status, 409);
    assert.equal((await t.call('/api/admin/content/cms-a/transition', {method: 'POST', cookie: t.admin, body: {to: 'PEDAGOGY_REVIEW'}})).status, 200);
    assert.equal((await t.call('/api/admin/content/cms-a/transition', {method: 'POST', cookie: t.admin, body: {to: 'SAFETY_REVIEW'}})).status, 200);
    const blocked = await t.call('/api/admin/content/cms-a/transition', {method: 'POST', cookie: t.admin, body: {to: 'PUBLISHED'}});
    assert.equal(blocked.status, 422, 'missing source, license, attribution or reviewer blocks publishing');
    assert.equal((await t.call('/api/admin/content/cms-a/transition', {method: 'POST', cookie: t.admin, body: {to: 'DRAFT'}})).status, 200);
    assert.equal((await t.call('/api/admin/content/cms-a', {method: 'PATCH', cookie: t.admin, body: {source: 'authored', license: 'owner', attribution: 'USAM', reviewedBy: 'reviewer', aiGenerated: true}})).status, 200);
    for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await t.call('/api/admin/content/cms-a/transition', {method: 'POST', cookie: t.admin, body: {to}})).status, 200, to);
    const published = (await t.call('/api/admin/content/cms-a', {cookie: t.admin})).data.item;
    assert.equal(published.ai_generated, true, 'the AI flag is kept');
    assert.equal((await t.call('/api/admin/content/cms-a', {method: 'PATCH', cookie: t.admin, body: {titleEn: 'Edited'}})).status, 409, 'a published version is immutable');
    assert.equal((await t.call('/api/admin/content/cms-a/transition', {method: 'POST', cookie: t.admin, body: {to: 'DRAFT'}})).status, 409, 'published cannot go back to draft');
    const actions = t.app.db.prepare("SELECT action FROM audit WHERE target_type='content' AND target_id LIKE 'cms-a@v%'").all().map(r => r.action);
    for (const a of ['CONTENT_CREATED', 'CONTENT_PEDAGOGY_REVIEW', 'CONTENT_SAFETY_REVIEW', 'CONTENT_PUBLISHED']) assert.ok(actions.includes(a), 'audited ' + a);
    assert.equal((await t.call('/api/admin/content', {method: 'POST', cookie: t.admin, body: {id: 'cms-a', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: {}}})).status, 409, 'an id is not created twice');
    assert.equal((await t.call('/api/admin/content', {method: 'POST', cookie: t.admin, body: {id: 'Bad Id', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: {}}})).status, 400);
    assert.equal((await t.call('/api/admin/content', {method: 'POST', cookie: t.admin, body: {id: 'cms-k', kind: 'nope', titleAr: 'ع', titleEn: 'T', payload: {}}})).status, 400);
  } finally { await t.stop(); }
});

test('version pinning: a session finishes on the version it started on, and new sessions use the new version', async () => {
  const t = await start();
  try {
    await publish(t, 'pin-m', mission('pin-m'));
    const s1 = (await t.call('/api/learning-sessions', {method: 'POST', cookie: t.kid, body: {missionId: 'pin-m', mode: 'MISSION'}})).data.session;
    assert.equal(s1.contentVersion, 1);
    // Publish version 2 with the answers swapped while the child is mid-session.
    const v2 = mission('pin-m');
    v2.questions[0].answer = 0; v2.questions[1].answer = 1;
    assert.equal((await t.call('/api/admin/content/pin-m/fork', {method: 'POST', cookie: t.admin, body: {}})).status, 201);
    assert.equal((await t.call('/api/admin/content/pin-m', {method: 'PATCH', cookie: t.admin, body: {payload: v2}})).status, 200);
    for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await t.call('/api/admin/content/pin-m/transition', {method: 'POST', cookie: t.admin, body: {to}})).status, 200);
    assert.equal((await t.call('/api/admin/content/pin-m/versions', {cookie: t.admin})).data.versions.length, 2);
    // The running session still scores against version 1: answers [1, 0] are all correct there.
    for (const choice of [1, 0]) assert.equal((await t.call('/api/learning-sessions/' + s1.id, {method: 'PATCH', cookie: t.kid, body: {choice}})).status, 200);
    const done = await t.call('/api/learning-sessions/' + s1.id + '/complete', {method: 'POST', cookie: t.kid, body: {}});
    assert.equal(done.status, 201);
    assert.equal(done.data.score, 2, 'finished on the version it started');
    // A new session starts on version 2, where [1, 0] is all wrong.
    const s2 = (await t.call('/api/learning-sessions', {method: 'POST', cookie: t.kid, body: {missionId: 'pin-m', mode: 'MISSION'}})).data.session;
    assert.equal(s2.contentVersion, 2);
    for (const choice of [1, 0]) await t.call('/api/learning-sessions/' + s2.id, {method: 'PATCH', cookie: t.kid, body: {choice}});
    const done2 = await t.call('/api/learning-sessions/' + s2.id + '/complete', {method: 'POST', cookie: t.kid, body: {}});
    assert.equal(done2.data.score, 0, 'new sessions score against the new version');
  } finally { await t.stop(); }
});

test('rollback: restores an earlier published version as a new version and the runtime serves it', async () => {
  const t = await start();
  try {
    await publish(t, 'rb-m', mission('rb-m'));
    const v2 = mission('rb-m'); v2.en = 'Changed';
    await t.call('/api/admin/content/rb-m/fork', {method: 'POST', cookie: t.admin, body: {}});
    await t.call('/api/admin/content/rb-m', {method: 'PATCH', cookie: t.admin, body: {payload: v2}});
    for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) await t.call('/api/admin/content/rb-m/transition', {method: 'POST', cookie: t.admin, body: {to}});
    let catalog = (await t.call('/api/catalog')).data.missions.find(m => m.id === 'rb-m');
    assert.equal(catalog.en, 'Changed');
    const back = await t.call('/api/admin/content/rb-m/rollback', {method: 'POST', cookie: t.admin, body: {version: 1}});
    assert.equal(back.status, 201);
    assert.equal(back.data.item.version, 3, 'rollback is a new version, history is kept');
    catalog = (await t.call('/api/catalog')).data.missions.find(m => m.id === 'rb-m');
    assert.equal(catalog.en, 'Mission', 'the rolled back content is live');
    assert.equal((await t.call('/api/admin/content/rb-m/rollback', {method: 'POST', cookie: t.admin, body: {version: 99}})).status, 409);
    assert.equal((await t.call('/api/admin/content/rb-m/rollback', {method: 'POST', cookie: t.guardian, body: {version: 1}})).status, 403);
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE action='CONTENT_ROLLBACK' AND target_id LIKE 'rb-m@v%'").get());
  } finally { await t.stop(); }
});

test('retired and draft content is not served; published DB content wins over the JS file', async () => {
  const t = await start();
  try {
    const m = missions[0];
    const override = JSON.parse(JSON.stringify(m)); override.en = 'Overridden title';
    await t.call('/api/admin/content/' + m.id + '/fork', {method: 'POST', cookie: t.admin, body: {}});
    await t.call('/api/admin/content/' + m.id, {method: 'PATCH', cookie: t.admin, body: {payload: override}});
    let served = (await t.call('/api/catalog')).data.missions.find(x => x.id === m.id);
    assert.equal(served.en, m.en, 'a draft is not served, the previous published version stays live');
    for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await t.call('/api/admin/content/' + m.id + '/transition', {method: 'POST', cookie: t.admin, body: {to}})).status, 200);
    served = (await t.call('/api/catalog')).data.missions.find(x => x.id === m.id);
    assert.equal(served.en, 'Overridden title');
    assert.ok(!JSON.stringify(served).includes('"answer"'));
  } finally { await t.stop(); }
});

test('retire takes a mission offline, including the JS fallback; rollback brings it back', async () => {
  const t = await start();
  try {
    const m = missions[1];
    assert.equal((await t.call('/api/admin/content/' + m.id + '/transition', {method: 'POST', cookie: t.admin, body: {to: 'RETIRED'}})).status, 200);
    assert.ok(!(await t.call('/api/catalog')).data.missions.some(x => x.id === m.id), 'a retired mission is not listed');
    const refused = await t.call('/api/learning-sessions', {method: 'POST', cookie: t.kid, body: {missionId: m.id, mode: 'MISSION'}});
    assert.equal(refused.status, 400, 'a new session cannot start on a retired mission');
    assert.equal((await t.call('/api/attempts', {method: 'POST', cookie: t.kid, body: {missionId: m.id, answers: m.questions.map(q => q.answer)}})).status, 400, 'nor a direct attempt');
    const back = await t.call('/api/admin/content/' + m.id + '/rollback', {method: 'POST', cookie: t.admin, body: {version: 1}});
    assert.equal(back.status, 201);
    assert.ok((await t.call('/api/catalog')).data.missions.some(x => x.id === m.id), 'rollback puts it back');
    assert.equal((await t.call('/api/learning-sessions', {method: 'POST', cookie: t.kid, body: {missionId: m.id, mode: 'MISSION'}})).status, 200);
  } finally { await t.stop(); }
});

test('learner payloads never carry answer keys: catalog, preview and session', async () => {
  const t = await start();
  try {
    await publish(t, 'key-m', mission('key-m'));
    const pub = JSON.stringify((await t.call('/api/catalog')).data);
    assert.ok(!pub.includes('"answer"'), 'catalog');
    const preview = await t.call('/api/admin/content/key-m/preview?band=C', {cookie: t.admin});
    assert.equal(preview.status, 200);
    assert.ok(!JSON.stringify(preview.data).includes('"answer"'), 'admin preview shows the learner view');
    assert.equal(preview.data.band, 'C');
    const session = await t.call('/api/learning-sessions', {method: 'POST', cookie: t.kid, body: {missionId: 'key-m', mode: 'MISSION'}});
    assert.ok(!JSON.stringify(session.data).includes('"answer"') && !JSON.stringify(session.data).includes('content_snapshot'), 'session response');
    assert.equal((await t.call('/api/admin/content/key-m/preview', {cookie: t.kid})).status, 403);
  } finally { await t.stop(); }
});

test('child export and deletion: sessions keep their pinned content only inside the child record', async () => {
  const t = await start();
  try {
    await publish(t, 'exp-m', mission('exp-m'));
    const s = (await t.call('/api/learning-sessions', {method: 'POST', cookie: t.kid, body: {missionId: 'exp-m', mode: 'MISSION'}})).data.session;
    const exported = await t.call('/api/guardian/children/' + t.learnerId + '/export', {cookie: t.guardian});
    assert.equal(exported.status, 200);
    assert.ok(exported.data.childData.learningSessions.some(x => x.id === s.id), 'the session is in the export');
    assert.ok(!JSON.stringify(exported.data).includes('content_snapshot') && !JSON.stringify(exported.data).includes('"answer":'), 'the export has no copy of the authored keys');
    const gone = await t.call('/api/guardian/children/' + t.learnerId, {method: 'DELETE', cookie: t.guardian, body: {confirm: t.learnerId}});
    assert.equal(gone.status, 200);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learning_sessions WHERE id=?').get(s.id).n, 0, 'the snapshot is deleted with the child');
    assert.ok(t.app.db.prepare("SELECT 1 FROM content_items WHERE id='exp-m' AND status='PUBLISHED'").get(), 'authored content stays');
  } finally { await t.stop(); }
});

const T = (t, path, method, cookie, body) => t.call(path, {method, cookie, body});
async function cycle(t, id) {
  for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await T(t, '/api/admin/content/' + id + '/transition', 'POST', t.admin, {to})).status, 200, to);
}

test('publish needs each of source, license, attribution and reviewer, one by one', async () => {
  const t = await start();
  try {
    const full = {source: 'authored', license: 'owner', attribution: 'USAM', reviewedBy: 'reviewer'};
    for (const missing of Object.keys(full)) {
      const id = 'meta-' + missing.toLowerCase();
      const meta = {...full, [missing]: ''};
      assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id, kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: mission(id), ...meta})).status, 201);
      await T(t, '/api/admin/content/' + id + '/transition', 'POST', t.admin, {to: 'PEDAGOGY_REVIEW'});
      await T(t, '/api/admin/content/' + id + '/transition', 'POST', t.admin, {to: 'SAFETY_REVIEW'});
      const r = await T(t, '/api/admin/content/' + id + '/transition', 'POST', t.admin, {to: 'PUBLISHED'});
      assert.equal(r.status, 422, missing + ' missing must block publishing');
    }
  } finally { await t.stop(); }
});

test('every CMS route refuses learner, guardian, moderator and signed-out callers and changes nothing', async () => {
  const t = await start();
  try {
    await publish(t, 'auth-m', mission('auth-m'));
    const before = JSON.stringify(t.app.db.prepare('SELECT * FROM content_items ORDER BY id,version').all());
    const routes = [['GET', '/api/admin/content/tree'], ['GET', '/api/admin/content/auth-m'], ['GET', '/api/admin/content/auth-m/versions'], ['GET', '/api/admin/content/auth-m/preview?band=A'], ['POST', '/api/admin/content'], ['PATCH', '/api/admin/content/auth-m'], ['POST', '/api/admin/content/auth-m/fork'], ['POST', '/api/admin/content/auth-m/transition'], ['POST', '/api/admin/content/auth-m/rollback'], ['POST', '/api/admin/content/import']];
    for (const [name, cookie] of [['signed out', undefined], ['learner', t.kid], ['guardian', t.guardian], ['moderator', t.moderator]]) {
      for (const [method, path] of routes) {
        const r = await T(t, path, method, cookie, method === 'GET' ? undefined : {to: 'RETIRED', version: 1, id: 'z-1', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: mission('z-1')});
        assert.ok([401, 403].includes(r.status), name + ' ' + method + ' ' + path + ' -> ' + r.status);
      }
    }
    assert.equal(JSON.stringify(t.app.db.prepare('SELECT * FROM content_items ORDER BY id,version').all()), before, 'no state change');
  } finally { await t.stop(); }
});

test('limit: one ADMIN can run every review stage, there is no separate reviewer role yet', async () => {
  const t = await start();
  try {
    await publish(t, 'solo-m', mission('solo-m'));
    const audit = t.app.db.prepare("SELECT DISTINCT actor_id FROM audit WHERE target_id LIKE 'solo-m@v%'").all();
    assert.equal(audit.length, 1, 'the same actor created, reviewed and published. Recorded as a known limit.');
  } finally { await t.stop(); }
});

test('tree lists nodes with parentId and pages with limit and offset', async () => {
  const t = await start();
  try {
    const world = await T(t, '/api/admin/content', 'POST', t.admin, {id: 'w-tree', kind: 'world', titleAr: 'ع', titleEn: 'World', payload: {}});
    assert.equal(world.status, 201, JSON.stringify(world.data));
    const child = await T(t, '/api/admin/content', 'POST', t.admin, {id: 'm-tree', kind: 'mission', parentId: 'w-tree', titleAr: 'ع', titleEn: 'M', payload: mission('m-tree')});
    assert.equal(child.status, 201, JSON.stringify(child.data));
    const nodes = (await T(t, '/api/admin/content/tree', 'GET', t.admin)).data.nodes;
    assert.equal(nodes.find(n => n.id === 'm-tree').parent_id, 'w-tree');
    const page = (await T(t, '/api/admin/content/tree?limit=2&offset=0', 'GET', t.admin)).data.nodes;
    assert.equal(page.length, 2);
    assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id: 'm-orphan', kind: 'mission', parentId: 'nope', titleAr: 'ع', titleEn: 'M', payload: mission('m-orphan')})).status, 400, 'unknown parent');
  } finally { await t.stop(); }
});

test('review rows cannot be edited; a published version cannot be edited by raw SQL either', async () => {
  const t = await start();
  try {
    await T(t, '/api/admin/content', 'POST', t.admin, {id: 'rev-m', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: mission('rev-m'), source: 'a', license: 'b', attribution: 'c', reviewedBy: 'd'});
    await T(t, '/api/admin/content/rev-m/transition', 'POST', t.admin, {to: 'PEDAGOGY_REVIEW'});
    assert.equal((await T(t, '/api/admin/content/rev-m', 'PATCH', t.admin, {titleEn: 'x'})).status, 409, 'pedagogy review');
    await T(t, '/api/admin/content/rev-m/transition', 'POST', t.admin, {to: 'SAFETY_REVIEW'});
    assert.equal((await T(t, '/api/admin/content/rev-m', 'PATCH', t.admin, {titleEn: 'x'})).status, 409, 'safety review');
    await T(t, '/api/admin/content/rev-m/transition', 'POST', t.admin, {to: 'PUBLISHED'});
    assert.throws(() => t.app.db.prepare("UPDATE content_items SET payload_json='{}' WHERE id='rev-m'").run(), /content_frozen/);
    assert.throws(() => t.app.db.prepare("DELETE FROM content_items WHERE id='rev-m'").run(), /content_frozen/);
    assert.doesNotThrow(() => t.app.db.prepare("UPDATE content_items SET status='RETIRED' WHERE id='rev-m'").run());
    assert.throws(() => t.app.db.prepare("UPDATE content_items SET status='PUBLISHED' WHERE id='rev-m'").run(), /content_frozen/, 'retired stays retired');
  } finally { await t.stop(); }
});

test('retire, fork, publish: new sessions use the new version after a retire', async () => {
  const t = await start();
  try {
    await publish(t, 'rf-m', mission('rf-m'));
    assert.equal((await T(t, '/api/admin/content/rf-m/transition', 'POST', t.admin, {to: 'RETIRED'})).status, 200);
    assert.equal((await T(t, '/api/learning-sessions', 'POST', t.kid, {missionId: 'rf-m', mode: 'MISSION'})).status, 400);
    assert.equal((await T(t, '/api/admin/content/rf-m/fork', 'POST', t.admin, {})).status, 201);
    const v = mission('rf-m'); v.en = 'Reborn';
    await T(t, '/api/admin/content/rf-m', 'PATCH', t.admin, {payload: v});
    await cycle(t, 'rf-m');
    const s = await T(t, '/api/learning-sessions', 'POST', t.kid, {missionId: 'rf-m', mode: 'MISSION'});
    assert.equal(s.status, 200);
    assert.equal(s.data.session.contentVersion, 2);
  } finally { await t.stop(); }
});

test('a mission retired during a session can still be finished, hinted and resumed', async () => {
  const t = await start();
  try {
    await publish(t, 'mid-m', mission('mid-m'));
    const s = (await T(t, '/api/learning-sessions', 'POST', t.kid, {missionId: 'mid-m', mode: 'MISSION'})).data.session;
    assert.equal((await T(t, '/api/admin/content/mid-m/transition', 'POST', t.admin, {to: 'RETIRED'})).status, 200);
    const resumed = await T(t, '/api/learning-sessions', 'POST', t.kid, {missionId: 'mid-m', mode: 'MISSION'});
    assert.equal(resumed.status, 200, 'resume works');
    assert.equal(resumed.data.session.id, s.id);
    const hint = await T(t, '/api/hints', 'POST', t.kid, {source: 'MISSION', sessionId: s.id, step: 0});
    assert.equal(hint.status, 201, 'the hint uses the session snapshot: ' + JSON.stringify(hint.data));
    for (const choice of [1, 0]) assert.equal((await T(t, '/api/learning-sessions/' + s.id, 'PATCH', t.kid, {choice})).status, 200);
    const done = await T(t, '/api/learning-sessions/' + s.id + '/complete', 'POST', t.kid, {});
    assert.equal(done.status, 201);
    assert.equal(done.data.score, 2);
  } finally { await t.stop(); }
});

test('malformed or mismatched payloads are refused and never break the catalog', async () => {
  const t = await start();
  try {
    const post = payload => T(t, '/api/admin/content', 'POST', t.admin, {id: 'bad-m', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload});
    assert.equal((await post({})).status, 422, 'empty mission');
    assert.equal((await post({...mission('bad-m'), questions: 'x'})).status, 422);
    assert.equal((await post({...mission('other-id')})).status, 422, 'payload id must match');
    assert.equal((await post({...mission('bad-m'), questions: [{ar: 'x', optionsAr: ['a'], optionsEn: ['a'], answer: 5}]})).status, 422, 'answer outside the options');
    assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id: 'bad-m', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: {x: 'y'.repeat(300000)}})).status, 413, 'oversize body');
    assert.equal((await T(t, '/api/catalog', 'GET')).status, 200);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM content_items WHERE id='bad-m'").get().n, 0);
  } finally { await t.stop(); }
});

test('hints work on a mission that exists only in the CMS', async () => {
  const t = await start();
  try {
    await publish(t, 'only-cms', mission('only-cms'));
    const s = (await T(t, '/api/learning-sessions', 'POST', t.kid, {missionId: 'only-cms', mode: 'MISSION'})).data.session;
    assert.equal((await T(t, '/api/hints', 'POST', t.kid, {source: 'MISSION', sessionId: s.id, step: 0})).status, 201);
    assert.equal((await T(t, '/api/hints', 'POST', t.kid, {source: 'MISSION', sessionId: s.id, step: 5})).status, 400);
  } finally { await t.stop(); }
});

test('answer-like keys are removed at every depth, and missions only accept known fields', async () => {
  const t = await start();
  try {
    const made = await T(t, '/api/admin/content', 'POST', t.admin, {id: 'deep-a', kind: 'activity', titleAr: '\u0639', titleEn: 'A', payload: {steps: [{correct: 1, answers: [1], solution: 's', rubric: 'r', correctIndex: 2, expectedText: 'x', keep: 'ok'}]}});
    assert.equal(made.status, 201, JSON.stringify(made.data));
    const text = JSON.stringify((await T(t, '/api/admin/content/deep-a/preview', 'GET', t.admin)).data);
    for (const key of ['correct', 'answers', 'solution', 'rubric', 'correctIndex', 'expectedText']) assert.ok(!text.includes('"' + key + '":'), key + ' must be stripped');
    assert.ok(text.includes('"keep":"ok"'), 'other fields stay');
    // A mission cannot carry an answer under a new name: unknown fields are refused on write.
    const extra = mission('deep-m'); extra.questions[0].correctIndex = 1;
    assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id: 'deep-m', kind: 'mission', titleAr: '\u0639', titleEn: 'T', payload: extra})).status, 422);
    const top = mission('deep-m2'); top.answerKey = [1, 0];
    assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id: 'deep-m2', kind: 'mission', titleAr: '\u0639', titleEn: 'T', payload: top})).status, 422);
  } finally { await t.stop(); }
});

test('emergency retire: an open draft cannot keep live content online', async () => {
  const t = await start();
  try {
    await publish(t, 'eme-m', mission('eme-m'));
    assert.equal((await T(t, '/api/admin/content/eme-m/fork', 'POST', t.admin, {})).status, 201);
    const again = await T(t, '/api/admin/content/eme-m/fork', 'POST', t.admin, {});
    assert.equal(again.status, 200, 'a second fork returns the same draft');
    assert.equal(again.data.created, false);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM audit WHERE action='CONTENT_FORKED' AND target_id LIKE 'eme-m@v%'").get().n, 1, 'only the real fork is audited');
    assert.ok((await T(t, '/api/catalog', 'GET')).data.missions.some(m => m.id === 'eme-m'));
    assert.equal((await T(t, '/api/admin/content/eme-m/transition', 'POST', t.admin, {to: 'RETIRED'})).status, 200);
    assert.ok(!(await T(t, '/api/catalog', 'GET')).data.missions.some(m => m.id === 'eme-m'), 'offline at once');
    assert.equal((await T(t, '/api/learning-sessions', 'POST', t.kid, {missionId: 'eme-m', mode: 'MISSION'})).status, 400);
    const row = t.app.db.prepare("SELECT version,status FROM content_items WHERE id='eme-m' ORDER BY version").all();
    assert.deepEqual(row.map(r => r.status), ['RETIRED', 'DRAFT'], 'the live version is retired, the draft stays a draft');
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE action='CONTENT_RETIRED' AND target_id LIKE 'eme-m@v1:%'").get(), 'audited against the retired version');
    assert.equal((await T(t, '/api/admin/content/nothing-here/transition', 'POST', t.admin, {to: 'RETIRED'})).status, 404);
    await T(t, '/api/admin/content', 'POST', t.admin, {id: 'never-live', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: mission('never-live')});
    assert.equal((await T(t, '/api/admin/content/never-live/transition', 'POST', t.admin, {to: 'RETIRED'})).status, 409, 'a draft that never went live cannot be retired');
  } finally { await t.stop(); }
});

test('input edges: paging values, reserved ids, non-object bodies, option types', async () => {
  const t = await start();
  try {
    for (const q of ['limit=1.5', 'offset=2.5', 'offset=Infinity', 'offset=1e30', 'limit=abc', 'limit=-3']) assert.equal((await T(t, '/api/admin/content/tree?' + q, 'GET', t.admin)).status, 200, q);
    for (const id of ['tree', 'import']) assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id, kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: mission(id)})).status, 400, id);
    await publish(t, 'edge-m', mission('edge-m'));
    for (const path of ['transition', 'rollback']) assert.equal((await t.call('/api/admin/content/edge-m/' + path, {method: 'POST', cookie: t.admin, body: []})).status, 400, path);
    const bad = mission('edge-bad'); bad.questions[0].optionsEn = [{x: 1}, 'B']; bad.questions[0].hintAr = {x: 1};
    assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id: 'edge-bad', kind: 'mission', titleAr: 'ع', titleEn: 'T', payload: bad})).status, 422);
  } finally { await t.stop(); }
});

test('the catalog keeps the order of the JS mission list, CMS-only missions come last', async () => {
  const t = await start();
  try {
    await publish(t, 'aaa-first', mission('aaa-first'));
    const ids = (await T(t, '/api/catalog', 'GET')).data.missions.map(m => m.id);
    assert.deepEqual(ids.slice(0, missions.length), missions.map(m => m.id));
    assert.equal(ids[ids.length - 1], 'aaa-first');
  } finally { await t.stop(); }
});

test('every write route is audited with the version', async () => {
  const t = await start();
  try {
    await publish(t, 'aud-m', mission('aud-m'));
    await T(t, '/api/admin/content/aud-m/fork', 'POST', t.admin, {});
    await T(t, '/api/admin/content/aud-m', 'PATCH', t.admin, {titleEn: 'Edited'});
    await T(t, '/api/admin/content/aud-m/transition', 'POST', t.admin, {to: 'RETIRED'});
    await publish(t, 'aud-r', mission('aud-r'));
    await T(t, '/api/admin/content/aud-r/transition', 'POST', t.admin, {to: 'RETIRED'});
    await T(t, '/api/admin/content/aud-r/rollback', 'POST', t.admin, {version: 1});
    await T(t, '/api/admin/content/import', 'POST', t.admin, {});
    const actions = t.app.db.prepare("SELECT action,target_id FROM audit WHERE target_type='content'").all();
    for (const a of ['CONTENT_CREATED', 'CONTENT_PEDAGOGY_REVIEW', 'CONTENT_SAFETY_REVIEW', 'CONTENT_PUBLISHED', 'CONTENT_FORKED', 'CONTENT_UPDATED', 'CONTENT_RETIRED', 'CONTENT_ROLLBACK', 'CONTENT_IMPORT']) assert.ok(actions.some(x => x.action === a), 'audited ' + a);
    assert.ok(actions.filter(x => x.action !== 'CONTENT_IMPORT').every(x => /@v\d+/.test(x.target_id)), 'every content audit row carries a version');
  } finally { await t.stop(); }
});

test('retire during review, republish brings it back, rollback waits for the open draft, drift clears, imported missions validate', async () => {
  const t = await start();
  try {
    await publish(t, 'rr-m', mission('rr-m'));
    await T(t, '/api/admin/content/rr-m/fork', 'POST', t.admin, {});
    await T(t, '/api/admin/content/rr-m/transition', 'POST', t.admin, {to: 'PEDAGOGY_REVIEW'});
    await T(t, '/api/admin/content/rr-m/transition', 'POST', t.admin, {to: 'SAFETY_REVIEW'});
    const gone = await T(t, '/api/admin/content/rr-m/transition', 'POST', t.admin, {to: 'RETIRED'});
    assert.equal(gone.status, 200);
    assert.equal(gone.data.item.retired, true);
    assert.ok(!(await T(t, '/api/catalog', 'GET')).data.missions.some(m => m.id === 'rr-m'));
    assert.equal((await T(t, '/api/admin/content/rr-m/rollback', 'POST', t.admin, {version: 1})).status, 409, 'open draft blocks rollback');
    assert.equal((await T(t, '/api/admin/content/rr-m/transition', 'POST', t.admin, {to: 'PUBLISHED'})).status, 200);
    assert.ok((await T(t, '/api/catalog', 'GET')).data.missions.some(m => m.id === 'rr-m'), 'publishing the draft brings it back');
    // drift: a JS mission changed after import is reported, then cleared by a newer published version
    const m0 = missions[0];
    t.app.db.exec('DROP TRIGGER content_items_frozen_update');
    t.app.db.prepare("UPDATE content_items SET payload_json=? WHERE id=? AND version=1").run(JSON.stringify({...m0, en: 'Old'}), m0.id);
    assert.ok((await T(t, '/api/admin/content/tree', 'GET', t.admin)).data.drift.includes(m0.id));
    await T(t, '/api/admin/content/' + m0.id + '/fork', 'POST', t.admin, {});
    await cycle(t, m0.id);
    assert.ok(!(await T(t, '/api/admin/content/tree', 'GET', t.admin)).data.drift.includes(m0.id));
    // every imported JS mission passes the validator used on fork and publish
    for (const m of missions) assert.doesNotThrow(() => validateMissionPayload(m.id, m), m.id);
  } finally { await t.stop(); }
});

test('the tree shows one node per item, not one per version', async () => {
  const t = await start();
  try {
    await publish(t, 'one-node', mission('one-node'));
    await T(t, '/api/admin/content/one-node/fork', 'POST', t.admin, {});
    const nodes = (await T(t, '/api/admin/content/tree', 'GET', t.admin)).data.nodes.filter(n => n.id === 'one-node');
    assert.equal(nodes.length, 1);
    assert.equal(nodes[0].version, 2, 'the newest version');
  } finally { await t.stop(); }
});

test('rollback refuses the version that is already live and a non-integer version', async () => {
  const t = await start();
  try {
    await publish(t, 'live-m', mission('live-m'));
    assert.equal((await T(t, '/api/admin/content/live-m/rollback', 'POST', t.admin, {version: 1})).status, 409, 'already live');
    for (const version of ['1', 1.5, 0, -1, null]) assert.equal((await T(t, '/api/admin/content/live-m/rollback', 'POST', t.admin, {version})).status, 400, String(version));
  } finally { await t.stop(); }
});

test('payloads of any kind cannot carry personal data or secret-like keys', async () => {
  const t = await start();
  try {
    for (const key of ['email', 'learner_id', 'password', 'apiKey', 'authToken', 'sessionId']) {
      const r = await T(t, '/api/admin/content', 'POST', t.admin, {id: 'sens-' + key.toLowerCase().replace(/_/g, ''), kind: 'activity', titleAr: '\u0639', titleEn: 'T', payload: {deep: [{[key]: 'x'}]}});
      assert.equal(r.status, 422, key);
    }
  } finally { await t.stop(); }
});

test('the admin catalog keeps answers for staff; learners and audit rows never see payload text or the snapshot', async () => {
  const t = await start();
  try {
    const marker = 'MARKER-' + 'a1b2c3d4';
    const m = mission('mk-m'); m.en = marker;
    const made = await T(t, '/api/admin/content', 'POST', t.admin, {id: 'mk-m', kind: 'mission', titleAr: '\u0639', titleEn: marker, payload: m, source: marker, license: 'owner', attribution: 'USAM', reviewedBy: 'reviewer'});
    assert.equal(made.status, 201);
    await cycle(t, 'mk-m');
    const admin = (await T(t, '/api/admin/catalog', 'GET', t.admin)).data.missions;
    assert.equal(admin.find(x => x.id === 'mk-m').questions[0].answer, 1, 'staff still see the answer in the studio list');
    const s = (await T(t, '/api/learning-sessions', 'POST', t.kid, {missionId: 'mk-m', mode: 'MISSION'})).data.session;
    const mine = [await T(t, '/api/learning-sessions/' + s.id, 'GET', t.kid), await T(t, '/api/learning-sessions', 'POST', t.kid, {missionId: 'mk-m', mode: 'MISSION'}), await T(t, '/api/learning-sessions/' + s.id, 'PATCH', t.kid, {choice: 1}), await T(t, '/api/guardian/children/' + t.learnerId + '/export', 'GET', t.guardian), await T(t, '/api/catalog', 'GET')];
    for (const r of mine) {
      const text = JSON.stringify(r.data);
      assert.ok(!text.includes('content_snapshot') && !text.includes('contentSnapshot'), 'no snapshot in a learner or guardian response');
      assert.ok(!text.includes('"answer":'), 'no answer key');
    }
    for (const row of t.app.db.prepare('SELECT target_id,action FROM audit').all()) assert.ok(!row.target_id.includes(marker) && !row.action.includes(marker), 'audit rows hold ids and versions only');
    const bad = await T(t, '/api/admin/content/mk-m/transition', 'POST', t.admin, {to: 'PUBLISHED'});
    assert.ok(!JSON.stringify(bad.data).includes(marker), 'error bodies hold fixed codes only');
  } finally { await t.stop(); }
});

test('secret-like keys and email values are refused in any spelling, on create and on patch', async () => {
  const t = await start();
  try {
    let n = 0;
    for (const key of ['api key', 'api.key', 'e.mail', 'Pass Word', 'passcode', 'pwd', 'credential', 'Authorization', 'bearer', 'private-key', 'access_key', 'phone']) {
      const r = await T(t, '/api/admin/content', 'POST', t.admin, {id: 'spell-' + (n++), kind: 'activity', titleAr: '\u0639', titleEn: 'T', payload: {[key]: 'x'}});
      assert.equal(r.status, 422, key);
    }
    assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id: 'val-email', kind: 'activity', titleAr: '\u0639', titleEn: 'T', payload: {note: 'write to child@example.test'}})).status, 422, 'email in a value');
    const ok = await T(t, '/api/admin/content', 'POST', t.admin, {id: 'patch-me', kind: 'activity', titleAr: '\u0639', titleEn: 'T', payload: {note: 'fine'}});
    assert.equal(ok.status, 201);
    assert.equal((await T(t, '/api/admin/content/patch-me', 'PATCH', t.admin, {payload: {note: 'fine', 'API Key': 'x'}})).status, 422, 'patch is checked too');
    assert.equal((await T(t, '/api/admin/content/patch-me', 'PATCH', t.admin, {payload: {note: 'a@b.test'}})).status, 422);
    const deep = {}; let cur = deep; for (let i = 0; i < 25; i++) { cur.x = {}; cur = cur.x; }
    assert.equal((await T(t, '/api/admin/content/patch-me', 'PATCH', t.admin, {payload: deep})).status, 422, 'depth over 20');
  } finally { await t.stop(); }
});

test('mission text fields must be strings', async () => {
  const t = await start();
  try {
    const m = mission('typed-m'); m.lessonEn = {nested: {a: 1}};
    assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id: 'typed-m', kind: 'mission', titleAr: '\u0639', titleEn: 'T', payload: m})).status, 422);
    const l = mission('typed-l'); l.level = 'high';
    assert.equal((await T(t, '/api/admin/content', 'POST', t.admin, {id: 'typed-l', kind: 'mission', titleAr: '\u0639', titleEn: 'T', payload: l})).status, 422);
  } finally { await t.stop(); }
});
