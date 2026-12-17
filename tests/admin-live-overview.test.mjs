// T017 (P-67): the live overview. Right numbers on a seeded database, and aggregate numbers only: no child-level data anywhere.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {startAdminApp} from './admin-test-kit.mjs';
import {createEngineRoom} from '../server/engines/admin/engine-room.mjs';
import {createAlerts} from '../server/engines/admin/alerts.mjs';
import {liveOverview, bucket, PRIVACY_MIN} from '../server/engines/admin/live-overview.mjs';

const NOW = '2026-12-17T10:00:00.000Z';

function seedLearners(t, n, start = 0) {
  const at = NOW, out = [];
  for (let i = 0; i < n; i++) {
    const gid = randomUUID(), lid = randomUUID();
    t.app.db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,guardian_approved_at,created_at) VALUES(?,?,?,?,?,?,?)').run(gid, 'GUARDIAN', 'parent' + (i + start) + '@private.example', 'x', 'ParentName' + (i + start), at, at);
    t.app.db.prepare('INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES(?,?,?,?,?,?)').run(lid, gid, 'KidNick' + (i + start), '10-12', 10, at);
    out.push({gid, lid, nickname: 'KidNick' + (i + start), email: 'parent' + (i + start) + '@private.example', name: 'ParentName' + (i + start)});
  }
  return out;
}
const event = (t, lid, at, ms) => t.app.db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,duration_ms,dedupe_key) VALUES(?,?,?,'answered','mission','m1',?,?)").run(randomUUID(), lid, at, ms, randomUUID());
const mastered = (t, lid, skill, at) => t.app.db.prepare("INSERT INTO skill_mastery(learner_id,skill_id,p_known,evidence_count,evidence_weight,independent_days,kinds,success_kinds,state,ever_mastered,last_at,updated_at) VALUES(?,?,0.97,5,5,'[]','[]','[]','MASTERED',1,?,?)").run(lid, skill, at, at);

function modules(t) {
  const now = () => NOW;
  const audit = () => {};
  const room = createEngineRoom({db: t.app.db, audit, now});
  const alerts = createAlerts({db: t.app.db, audit, now, room});
  return {room, alerts, now};
}

test('the numbers: active learners, minutes today, hourly minutes, new masteries, cost, incidents, factory status', async () => {
  const t = await startAdminApp();
  try {
    const kids = seedLearners(t, 7), m = modules(t);
    const skills = t.app.db.prepare('SELECT id FROM skills ORDER BY id LIMIT 6').all().map(r => r.id);
    // 6 children active in the last 15 minutes (1 minute each), 1 child active this morning only, 1 event from yesterday.
    for (let i = 0; i < 6; i++) event(t, kids[i].lid, '2026-12-17T09:55:00.000Z', 60000);
    event(t, kids[6].lid, '2026-12-17T03:10:00.000Z', 120000);
    event(t, kids[6].lid, '2026-12-16T09:55:00.000Z', 999000);
    for (let i = 0; i < 6; i++) mastered(t, kids[i].lid, skills[i], '2026-12-17T08:00:00.000Z');
    mastered(t, kids[6].lid, skills[0], '2026-12-16T08:00:00.000Z');
    m.room.ledger.record({engine_id: 'E14', role: 'writer', tuple: 'p/m', cost_usd: 1.234});
    t.app.db.prepare("INSERT INTO reports(id,learner_id,reason,status,created_at) VALUES(?,?,?,'OPEN',?)").run('r1', kids[0].lid, 'reason', NOW);
    m.alerts.raise({kind: 'error_spike', engineId: 'E23', params: {errors: 5}, dedupeKey: 'k1'});
    m.room.pause('E15', {actor: 'u1', reason: 'checking the factory'});
    const o = liveOverview({db: t.app.db, room: m.room, alerts: m.alerts, now: m.now});
    assert.deepEqual(o.activeLearners, {value: 6, hidden: false, windowMin: 15});
    assert.deepEqual(o.learningMinutesToday, {value: 8, hidden: false}, '6 x 1 + 2 minutes (7 children), yesterday is not counted');
    assert.equal(o.learningMinutesByHour.length, 24);
    assert.ok(o.learningMinutesByHour.every(v => v === null), 'hour 3 has one child, so the whole hourly series is hidden (the day total minus the hours would give that child back)');
    assert.deepEqual(o.newMasteriesToday, {value: 6, hidden: false});
    assert.equal(o.costTodayUsd, 1.23);
    assert.deepEqual(o.incidents, {openReports: 1, openAlerts: 1, pausedEngines: 1});
    assert.equal(o.factory.status, 'paused');
    assert.deepEqual(o.factory.engines.map(e => [e.id, e.status, e.built]), [['E14', 'active', false], ['E15', 'paused', false]]);
    assert.equal(o.generatedAt, NOW);
  } finally { await t.stop(); }
});

test('hourly minutes show when every hour has at least five children, and the day total matches the hours', async () => {
  const t = await startAdminApp();
  try {
    const kids = seedLearners(t, 6), m = modules(t);
    for (const k of kids) { event(t, k.lid, '2026-12-17T09:55:00.000Z', 60000); event(t, k.lid, '2026-12-17T05:10:00.000Z', 120000); }
    const o = liveOverview({db: t.app.db, room: m.room, alerts: m.alerts, now: m.now});
    assert.equal(o.learningMinutesByHour[9], 6); assert.equal(o.learningMinutesByHour[5], 12); assert.equal(o.learningMinutesByHour[4], 0, 'an empty hour is 0');
    assert.equal(o.learningMinutesByHour.reduce((a, b) => a + b, 0), o.learningMinutesToday.value);
  } finally { await t.stop(); }
});

test('small groups are hidden: fewer than five active children show no number', async () => {
  assert.equal(PRIVACY_MIN, 5);
  assert.deepEqual(bucket(0), {value: 0, hidden: false}); assert.deepEqual(bucket(1), {value: null, hidden: true}); assert.deepEqual(bucket(4), {value: null, hidden: true}); assert.deepEqual(bucket(5), {value: 5, hidden: false});
  const t = await startAdminApp();
  try {
    const kids = seedLearners(t, 3), m = modules(t);
    for (const k of kids) event(t, k.lid, '2026-12-17T09:55:00.000Z', 1000);
    const o = liveOverview({db: t.app.db, room: m.room, alerts: m.alerts, now: m.now});
    assert.deepEqual(o.activeLearners, {value: null, hidden: true, windowMin: 15});
    assert.deepEqual(o.learningMinutesToday, {value: null, hidden: true}, '3 children: no minutes');
    assert.ok(o.learningMinutesByHour.every(v => v === null || v === 0), 'no hour shows the time of fewer than 5 children');
    // one child alone, then four: still hidden; the fifth child makes the number appear
    const more = seedLearners(t, 2, 10);
    event(t, more[0].lid, '2026-12-17T09:56:00.000Z', 1000);
    assert.equal(liveOverview({db: t.app.db, room: m.room, alerts: m.alerts, now: m.now}).learningMinutesToday.hidden, true, '4 children');
    event(t, more[1].lid, '2026-12-17T09:57:00.000Z', 1000);
    assert.equal(liveOverview({db: t.app.db, room: m.room, alerts: m.alerts, now: m.now}).learningMinutesToday.hidden, false, '5 children');
    assert.equal(o.factory.status, 'not_built', 'the factory engines are not built yet');
  } finally { await t.stop(); }
});

test('no child-level data: no id, nickname, parent name or email appears anywhere in the response, and no per-child key exists', async () => {
  const t = await startAdminApp();
  try {
    const kids = seedLearners(t, 8), now = new Date().toISOString();
    for (const k of kids) { event(t, k.lid, now, 30000); mastered(t, k.lid, t.app.db.prepare('SELECT id FROM skills LIMIT 1').get().id, now); }
    t.app.db.prepare("INSERT INTO reports(id,learner_id,reason,status,created_at) VALUES('r9',?,'a private reason text','OPEN',?)").run(kids[0].lid, now);
    const admin = await t.staff('ADMIN');
    const r = await t.call('/api/admin/live', {cookie: admin});
    assert.equal(r.status, 200);
    const text = JSON.stringify(r.data);
    for (const k of kids) for (const secret of [k.lid, k.gid, k.nickname, k.email, k.name]) assert.ok(!text.includes(secret), 'leaked ' + secret);
    assert.ok(!text.includes('private reason'), 'no report text');
    const keys = new Set();
    (function walk(v) { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.add(k); walk(x); } })(r.data);
    for (const bad of ['learner_id', 'learnerId', 'nickname', 'email', 'display_name', 'name', 'guardian_id', 'reason', 'answers']) assert.ok(!keys.has(bad), 'a per-child key: ' + bad);
    assert.equal(r.data.overview.activeLearners.value, 8);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  } finally { await t.stop(); }
});

test('roles: readable with overview.read (ADMIN, OWNER, CONTENT_LEAD, SUPPORT); refused for moderators, finance, guardians, children and signed-out callers', async () => {
  const t = await startAdminApp();
  try {
    const kid = t.mintLearner();
    assert.equal((await t.call('/api/admin/live')).status, 401);
    assert.equal((await t.call('/api/admin/live', {cookie: kid.guardian})).status, 403);
    assert.ok([401, 403].includes((await t.call('/api/admin/live', {cookie: kid.learner})).status));
    for (const role of ['ADMIN', 'OWNER', 'CONTENT_LEAD', 'SUPPORT']) assert.equal((await t.call('/api/admin/live', {cookie: await t.staff(role)})).status, 200, role);
    for (const role of ['SAFETY_MODERATOR', 'FINANCE', 'CONTENT_EDITOR']) assert.equal((await t.call('/api/admin/live', {cookie: await t.staff(role)})).status, 403, role);
    assert.equal((await t.call('/api/admin/live', {method: 'POST', cookie: await t.staff('ADMIN'), body: {}})).status >= 400, true, 'read only');
  } finally { await t.stop(); }
});
