// VP-10 step 1: all 2,688 mission briefs are on the platform, visible with a status; none is playable until a mission is built for it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createApp} from '../server/app.mjs';
import {migrations, rollbackMigration, runMigrations} from '../server/migrate.mjs';
import {importCatalog, catalogFile, catalogSummary, catalogLevel} from '../server/content/curriculum/catalog.mjs';
import {buildCatalog} from '../scripts/build-catalog-briefs.mjs';
import {PILLAR_DOMAINS} from '../server/content/pillars.mjs';
import {setMissionCatalog} from '../server/engines/activities/runtime.mjs';

const PW = 'Admin-Password-Long-123';
async function start() {
  setMissionCatalog([]);   // these tests are about the catalog itself: no built mission is loaded, so every row starts as planned (tests/vp10-missions.test.mjs covers the real ones)
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: PW, moderatorEmail: 'mod@example.test', moderatorPassword: 'Moderator-Password-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const login = async (email, password) => (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
  return {app, call, admin: await login('admin@example.test', PW), moderator: await login('mod@example.test', 'Moderator-Password-123'), stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}

test('the catalog file is built from the kit: 2,688 briefs, 7 domains x 24 levels x 16, and it is up to date', () => {
  const file = catalogFile();
  assert.equal(file.count, 2688); assert.equal(file.items.length, 2688);
  assert.equal(new Set(file.items.map(e => e.id)).size, 2688, 'unique ids');
  const per = new Map();
  for (const e of file.items) per.set(e.domain + e.level, (per.get(e.domain + e.level) || 0) + 1);
  assert.equal(per.size, 168); assert.deepEqual([...new Set(per.values())], [16]);
  assert.deepEqual([...new Set(file.items.map(e => e.domain))].sort(), [...PILLAR_DOMAINS].sort());
  const slots = {}; for (const e of file.items) slots[e.slot] = (slots[e.slot] || 0) + 1;
  assert.deepEqual(slots, {learn: 504, practice: 504, apply: 504, challenge: 504, level_project: 168, situation: 336, simulation: 168});
  for (const e of file.items) { assert.ok(e.titleAr && e.titleEn, e.id); assert.ok(['A', 'B', 'C', 'D'].includes(e.band)); assert.ok(e.skills.length >= 1); }
  assert.equal(readFileSync(new URL('../server/content/curriculum/catalog.json', import.meta.url), 'utf8'), JSON.stringify(buildCatalog()) + '\n', 'run node scripts/build-catalog-briefs.mjs');
});

test('the file keeps out everything a child must not see: no answers, no knowledge cards, no misconceptions, no factory rules', () => {
  const text = readFileSync(new URL('../server/content/curriculum/catalog.json', import.meta.url), 'utf8');
  for (const key of ['mastery_evidence', 'misconceptions', 'accuracy_notes', 'factory_acceptance', 'prerequisite_check', 'expected', 'answer', 'rubric']) assert.ok(!text.includes('"' + key), key);
  const keys = new Set(catalogFile().items.flatMap(e => Object.keys(e)));
  assert.deepEqual([...keys].sort(), ['activity', 'band', 'domain', 'id', 'kind', 'level', 'seq', 'skills', 'slot', 'titleAr', 'titleEn', 'world']);
});

test('no sentence of a brief that gives the lesson away is served: objectives, mastery evidence and expected answers are not in the file', () => {
  const text = readFileSync(new URL('../server/content/curriculum/catalog.json', import.meta.url), 'utf8');
  const briefs = readFileSync(new URL('../kit/03_CURRICULUM/briefs/briefs.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  let checked = 0;
  for (const b of briefs) {
    for (const s of [b.objective?.en, b.objective?.ar, ...(b.mastery_evidence || []), b.prerequisite_check?.expected, b.why_it_matters?.en]) {
      if (typeof s === 'string' && s.length > 20) { checked += 1; assert.ok(!text.includes(JSON.stringify(s).slice(1, -1)), b.spec_id + ': ' + s.slice(0, 40)); }
    }
  }
  assert.ok(checked > 5000, 'the check really read the briefs: ' + checked);
});

test('migration 28 adds catalog_missions, the boot imports 2,688 planned rows once, and it rolls back and comes back', async () => {
  assert.ok(migrations.some(m => m.version === 28 && m.name === 'catalog_missions' && typeof m.down === 'function'));
  const t = await start();
  try {
    const db = t.app.db;
    assert.deepEqual({...db.prepare("SELECT count(*) AS n, sum(status='planned') AS p FROM catalog_missions").get()}, {n: 2688, p: 2688});
    assert.equal(importCatalog(db, new Date().toISOString()), 0, 'the second import adds nothing');
    // a status and a link survive a refresh of the texts
    db.prepare("UPDATE catalog_missions SET status='published', content_id='m-x', title_en='changed', level=level WHERE id=(SELECT id FROM catalog_missions ORDER BY id LIMIT 1)").run();
    assert.equal(importCatalog(db, new Date().toISOString()), 0);
    const row = db.prepare("SELECT * FROM catalog_missions WHERE content_id='m-x'").get();
    assert.equal(row.status, 'published'); assert.notEqual(row.title_en, 'changed', 'the title came back from the file');
    assert.throws(() => db.prepare("UPDATE catalog_missions SET status='live' WHERE id=?").run(row.id), /CHECK/);
    assert.throws(() => db.prepare("UPDATE catalog_missions SET status='published', content_id=NULL WHERE id=(SELECT id FROM catalog_missions WHERE status='planned' LIMIT 1)").run(), /CHECK/, 'a published row needs a mission id');
    assert.throws(() => db.prepare("UPDATE catalog_missions SET seq=1 WHERE domain='math' AND level=1 AND seq=2").run(), /UNIQUE/, 'one seq once per level');
    assert.throws(() => rollbackMigration(db, 28), /catalog_has_progress/, 'a table with progress is not removed by accident');
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='catalog_missions'").get());
    db.prepare("UPDATE catalog_missions SET status='planned', content_id=NULL").run();
    assert.equal(rollbackMigration(db, 28), true);
    assert.ok(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='catalog_missions'").get());
    assert.deepEqual(runMigrations(db), [28]);
    assert.equal(importCatalog(db, new Date().toISOString()), 2688);
  } finally { await t.stop(); }
});

test('GET /api/curriculum/catalog: anyone sees the totals, with "playable 0 of 2688" until missions are built', async () => {
  const t = await start();
  try {
    const r = await t.call('/api/curriculum/catalog');
    assert.equal(r.status, 200);
    assert.equal(r.data.total, 2688); assert.equal(r.data.playable, 0);
    assert.deepEqual(r.data.byStatus, {planned: 2688, draft: 0, reviewed: 0, published: 0});
    assert.equal(r.data.domains.length, 7);
    for (const d of r.data.domains) { assert.equal(d.total, 384); assert.equal(d.levels.length, 24); assert.ok(d.levels.every(l => l.total === 16)); }
    assert.deepEqual(r.data.domains.map(d => d.world).sort(), ['ai', 'coding', 'english', 'entrepreneurship', 'life', 'math', 'thinking']);
    // published rows count as playable
    t.app.db.prepare("UPDATE catalog_missions SET status='published', content_id='m-' || seq WHERE domain='math' AND level=1").run();
    const again = (await t.call('/api/curriculum/catalog')).data;
    assert.equal(again.playable, 16); assert.equal(again.domains.find(d => d.domain === 'math').levels[0].playable, 16);
  } finally { await t.stop(); }
});

test('GET /api/curriculum/catalog/:domain/:level: the 16 missions of a level, in order, with a status; nothing a child must not see', async () => {
  const t = await start();
  try {
    const r = await t.call('/api/curriculum/catalog/code/1');
    assert.equal(r.status, 200); assert.equal(r.data.missions.length, 16);
    assert.deepEqual(r.data.missions.map(m => m.seq), Array.from({length: 16}, (_, i) => i + 1));
    assert.deepEqual(r.data.missions.slice(0, 4).map(m => m.slot), ['learn', 'practice', 'apply', 'challenge']);
    for (const m of r.data.missions) { assert.equal(m.status, 'planned'); assert.equal(m.playable, false); assert.equal(m.contentId, null); assert.equal(m.band, 'A'); }
    const body = JSON.stringify(r.data);
    for (const key of ['mastery_evidence', 'misconception', 'accuracy', 'factory', 'answer', 'rubric', 'content_id', 'By the end the child can say']) assert.ok(!body.includes(key), key);
    const raw = await fetch('http://127.0.0.1:' + t.app.server.address().port + '/api/curriculum/catalog/code/1');
    assert.equal(raw.headers.get('cache-control'), 'public, max-age=60', 'the page may be cached for a minute');
    for (const bad of ['/api/curriculum/catalog/nope/1', '/api/curriculum/catalog/code/0', '/api/curriculum/catalog/code/25', '/api/curriculum/catalog/code/x', '/api/curriculum/catalog/code/1/2']) assert.equal((await t.call(bad)).status, 404, bad);
  } finally { await t.stop(); }
});

test('a published row shows its mission id only when it is playable; a draft never does', async () => {
  const t = await start();
  try {
    const db = t.app.db;
    db.prepare("UPDATE catalog_missions SET status='draft', content_id='m-draft' WHERE id='spec.math.L01.s1.learn.1'").run();
    db.prepare("UPDATE catalog_missions SET status='published', content_id='m-live' WHERE id='spec.math.L01.s1.practice.1'").run();
    const level = catalogLevel(db, 'math', 1);
    assert.equal(level.find(m => m.id === 'spec.math.L01.s1.learn.1').contentId, null);
    assert.equal(level.find(m => m.id === 'spec.math.L01.s1.learn.1').status, 'planned', 'the public view does not show the build pipeline');
    assert.equal(level.find(m => m.id === 'spec.math.L01.s1.practice.1').contentId, 'm-live');
    assert.equal(catalogSummary(db).playable, 1);
  } finally { await t.stop(); }
});

test('GET /api/admin/curriculum/catalog: staff only, with filters and paging', async () => {
  const t = await start();
  try {
    assert.equal((await t.call('/api/admin/curriculum/catalog')).status, 401);
    assert.equal((await t.call('/api/admin/curriculum/catalog', {cookie: t.moderator})).status, 403);
    const r = await t.call('/api/admin/curriculum/catalog?domain=math&level=3&limit=5', {cookie: t.admin});
    assert.equal(r.status, 200); assert.equal(r.data.missions.length, 5); assert.ok(r.data.missions.every(m => m.domain === 'math' && m.level === 3));
    assert.equal(r.data.summary.total, 2688);
    assert.equal((await t.call('/api/admin/curriculum/catalog?status=planned&band=D&limit=500', {cookie: t.admin})).data.missions.every(m => m.band === 'D'), true);
    // staff see the real status and the link of a draft; an orphan row (its brief left the file) is counted
    t.app.db.prepare("UPDATE catalog_missions SET status='draft', content_id='m-draft' WHERE id='spec.math.L01.s1.learn.1'").run();
    const staff = (await t.call('/api/admin/curriculum/catalog?domain=math&level=1&status=draft', {cookie: t.admin})).data;
    assert.deepEqual(staff.missions.map(m => [m.status, m.contentId]), [['draft', 'm-draft']]);
    assert.equal(staff.summary.orphans, 0);
    t.app.db.prepare("INSERT INTO catalog_missions(id,kind,slot,domain,world,level,band,seq,skills_json,title_ar,title_en,updated_at) VALUES('spec.gone',?,?,?,?,24,'D',99,'[]','a','b','t')").run('core_mission', 'learn', 'math', 'math');
    assert.equal((await t.call('/api/admin/curriculum/catalog?limit=1', {cookie: t.admin})).data.summary.orphans, 1);
    for (const bad of ['status=live', 'domain=x', 'level=99', 'level=abc', 'band=Z']) assert.equal((await t.call('/api/admin/curriculum/catalog?' + bad, {cookie: t.admin})).status, 400, bad);
  } finally { await t.stop(); }
});
