// T015 (P-22): versioned CMS. Workflow, authorization, version pinning, rollback, and no answer keys for learners.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {missions} from '../src/data.js';
import {migrations, rollbackMigration} from '../server/migrate.mjs';
import {TRANSITIONS, CONTENT_STATUSES} from '../server/content/content-store.mjs';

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
    const actions = t.app.db.prepare("SELECT action FROM audit WHERE target_type='content' AND target_id='cms-a'").all().map(r => r.action);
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
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE action='CONTENT_ROLLBACK' AND target_id='rb-m'").get());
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
    assert.ok(!JSON.stringify(exported.data).includes('content_snapshot'), 'the export has no copy of the authored keys');
    t.app.db.prepare('DELETE FROM learners WHERE id=?').run(t.learnerId);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learning_sessions WHERE id=?').get(s.id).n, 0);
  } finally { await t.stop(); }
});
