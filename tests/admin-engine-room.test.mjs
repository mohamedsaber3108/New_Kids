// T017 (P-67): the engine room. Registry completeness, a card per engine, pause with the documented fallback, versioned config with
// rollback, real pause enforcement for E17, E25 and E26, roles and negative auth tests.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startAdminApp} from './admin-test-kit.mjs';
import {MODULES, REGISTRY, completeness, configSchema, validateConfig, createEngineRoom, dayStart} from '../server/engines/admin/engine-room.mjs';
import {missions} from '../src/data.js';

const KIT_REGISTRY = JSON.parse(readFileSync(new URL('../kit/06_ENGINES/engine_registry.json', import.meta.url), 'utf8'));

test('registry completeness: the repo copy equals the kit file, every engine E01 to E35 has a module, and the reverse', () => {
  assert.deepEqual(REGISTRY.engines.map(e => e.id), KIT_REGISTRY.engines.map(e => e.id), 'the synced registry is the kit registry');
  assert.equal(REGISTRY.engines.length, 35);
  assert.deepEqual(REGISTRY.engines.map(e => e.id), Array.from({length: 35}, (_, i) => 'E' + String(i + 1).padStart(2, '0')));
  assert.deepEqual(completeness(), {missing: [], extra: [], total: 35});
  for (const e of REGISTRY.engines) assert.ok(MODULES[e.id], e.id);
});

test('a card per engine has id, name, status, config schema, health, last run, errors and cost', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('ADMIN');
    const r = await t.call('/api/admin/engines', {cookie: admin});
    assert.equal(r.status, 200);
    assert.equal(r.data.engines.length, 35);
    assert.deepEqual(r.data.completeness, {missing: [], extra: [], total: 35});
    for (const c of r.data.engines) {
      assert.match(c.id, /^E\d\d$/);
      assert.ok(c.name, c.id);
      assert.equal(c.status, 'active', c.id + ' starts active');
      assert.ok(c.config.schema.error_pause_threshold, c.id + ' config schema');
      assert.equal(typeof c.health.ok, 'boolean', c.id + ' health');
      assert.ok(Object.hasOwn(c, 'lastRun') && c.lastRun === null, c.id + ' last run');
      assert.deepEqual(c.errors, {lastHour: 0, lastDay: 0}, c.id + ' errors');
      assert.equal(c.costTodayUsd, 0, c.id + ' cost');
      assert.ok(c.fallback.mode && c.fallback.detail, c.id + ' documented fallback');
    }
    // "built" is read from the disk and the tables: E04 exists, E14 (generators) does not yet.
    const by = id => r.data.engines.find(c => c.id === id);
    assert.equal(by('E04').built, true); assert.equal(by('E14').built, false);
    assert.equal(by('E17').pauseEnforced, true); assert.equal(by('E25').pauseEnforced, true); assert.equal(by('E26').pauseEnforced, true); assert.equal(by('E04').pauseEnforced, false);
  } finally { await t.stop(); }
});

test('every engine: pause shows its documented fallback, is audited, and resume brings it back', async () => {
  const t = await startAdminApp();
  try {
    const owner = await t.staff('OWNER');
    for (const e of REGISTRY.engines) {
      const paused = await t.call('/api/admin/engines/' + e.id + '/pause', {method: 'POST', cookie: owner, body: {reason: 'drill for ' + e.id}});
      assert.equal(paused.status, 200, e.id + ' ' + JSON.stringify(paused.data));
      assert.equal(paused.data.engine.status, 'paused', e.id);
      assert.ok(paused.data.engine.fallback.mode && paused.data.engine.fallback.detail.length > 8, e.id + ' fallback');
      // Engines with an external service use the fallback words of the registry file itself.
      if (e.binding_slots.length) assert.equal(paused.data.engine.fallback.detail, e.binding_slots[0].fallback, e.id + ' registry fallback');
      assert.match(paused.data.engine.pausedReason, /drill for/);
      const back = await t.call('/api/admin/engines/' + e.id + '/resume', {method: 'POST', cookie: owner, body: {reason: 'drill over for ' + e.id}});
      assert.equal(back.data.engine.status, 'active', e.id);
    }
    const actions = t.app.db.prepare("SELECT action, count(*) AS n FROM audit WHERE action IN ('ENGINE_PAUSED','ENGINE_RESUMED') GROUP BY action").all();
    assert.deepEqual(Object.fromEntries(actions.map(a => [a.action, a.n])), {ENGINE_PAUSED: 35, ENGINE_RESUMED: 35});
  } finally { await t.stop(); }
});

test('pause and resume need a written reason; an unknown engine is 404; nothing changes on a refusal', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('ADMIN');
    for (const reason of [undefined, '', 'no', '   ', 'x'.repeat(301), 42]) {
      const r = await t.call('/api/admin/engines/E17/pause', {method: 'POST', cookie: admin, body: {reason}});
      assert.equal(r.status, 400, String(reason)); assert.equal(r.data.error, 'reason_required');
    }
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM engine_state').get().n, 0, 'nothing was written');
    assert.equal((await t.call('/api/admin/engines/E99/pause', {method: 'POST', cookie: admin, body: {reason: 'testing a missing engine'}})).status, 404);
    assert.equal((await t.call('/api/admin/engines/E99', {cookie: admin})).status, 404);
  } finally { await t.stop(); }
});

test('config: a schema per engine, versions, unknown keys refused, rollback writes a new version', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('ADMIN');
    const put = (id, values, reason = 'tuning the engine') => t.call('/api/admin/engines/' + id + '/config', {method: 'PUT', cookie: admin, body: {values, reason}});
    // The schema follows the registry: schedule only where the engine has the schedule control, a budget only where it has an external service.
    assert.ok(configSchema(MODULES.E14).schedule && !configSchema(MODULES.E14).budget_cap_usd);
    assert.ok(configSchema(MODULES.E13).budget_cap_usd && !configSchema(MODULES.E13).schedule);
    assert.ok(!configSchema(MODULES.E04).schedule && !configSchema(MODULES.E04).budget_cap_usd);
    assert.equal((await put('E14', {schedule: 'daily', error_pause_threshold: 3})).data.config.version, 1);
    assert.equal((await put('E14', {schedule: 'hourly'})).data.config.version, 2);
    assert.deepEqual((await t.call('/api/admin/engines/E14', {cookie: admin})).data.engine.config.values, {error_pause_threshold: 0, schedule: 'hourly'}, 'a missing key returns to its default');
    for (const bad of [{nope: 1}, {schedule: 'yearly'}, {error_pause_threshold: 101}, {error_pause_threshold: 1.5}, {budget_cap_usd: 5}, [], null, 'x']) {
      const r = await put('E14', bad); assert.equal(r.status, 400, JSON.stringify(bad)); assert.equal(r.data.error, 'invalid_config');
    }
    assert.equal((await put('E14', {schedule: 'daily'}, 'no')).data.error, 'reason_required');
    const back = await t.call('/api/admin/engines/E14/config/rollback', {method: 'POST', cookie: admin, body: {version: 1, reason: 'the new schedule was too busy'}});
    assert.equal(back.status, 200); assert.equal(back.data.config.version, 3, 'rollback is a new version');
    assert.deepEqual(back.data.config.values, {error_pause_threshold: 3, schedule: 'daily'});
    const history = (await t.call('/api/admin/engines/E14', {cookie: admin})).data.configHistory;
    assert.deepEqual(history.map(h => h.version), [3, 2, 1], 'history is kept');
    assert.equal((await t.call('/api/admin/engines/E14/config/rollback', {method: 'POST', cookie: admin, body: {version: 9, reason: 'a version that is missing'}})).status, 404);
    assert.equal((await t.call('/api/admin/engines/E14/config/rollback', {method: 'POST', cookie: admin, body: {version: 0, reason: 'the default is not a version'}})).status, 404);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM audit WHERE action LIKE 'ENGINE_CONFIG_SET:%'").get().n, 3);
    assert.throws(() => validateConfig(configSchema(MODULES.E04), {schedule: 'daily'}), /invalid_config/);
  } finally { await t.stop(); }
});

test('an error threshold pauses the engine by itself (audited as the system) and the number of errors is shown', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('ADMIN');
    await t.call('/api/admin/engines/E23/config', {method: 'PUT', cookie: admin, body: {values: {error_pause_threshold: 3}, reason: 'stop after three errors'}});
    const room = createEngineRoom({db: t.app.db, audit: (actor, action, type, id) => t.app.db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run('a-' + Math.random(), actor, action, type, id, new Date().toISOString())});
    assert.deepEqual([room.recordError('E23', 'timeout'), room.recordError('E23', 'timeout')], [{paused: false}, {paused: false}]);
    assert.deepEqual(room.recordError('E23', 'timeout'), {paused: true});
    const card = (await t.call('/api/admin/engines/E23', {cookie: admin})).data.engine;
    assert.equal(card.status, 'paused'); assert.equal(card.errors.lastHour, 3); assert.match(card.pausedReason, /automatic/);
    assert.throws(() => room.recordError('E23', 'free text with spaces and child name'), /invalid_error_code/);
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE actor_id='system' AND action='ENGINE_PAUSED' AND target_id='E23'").get());
  } finally { await t.stop(); }
});

test('the cost ledger: records, sums per engine and per batch, refuses bad rows, and shows on the card', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('ADMIN');
    const room = createEngineRoom({db: t.app.db, audit: () => {}});
    room.ledger.record({engine_id: 'E14', role: 'writer', tuple: 'p/m', cost_usd: 1.25, batch_id: 'b1'});
    room.ledger.record({engine_id: 'E14', role: 'critic', tuple: 'p/m', cost_usd: 0.75, batch_id: 'b1'});
    room.ledger.record({engine_id: 'E15', role: 'critic', tuple: 'p/m', cost_usd: 2, batch_id: 'b2'});
    assert.equal(room.ledger.spentToday('E14'), 2); assert.equal(room.ledger.spentToday('E14', 'writer'), 1.25);
    assert.equal(room.ledger.spentBatch('b1'), 2); assert.equal(room.ledger.spentAllToday(), 4);
    for (const bad of [{engine_id: 'X1', role: 'a', tuple: 'b', cost_usd: 1}, {engine_id: 'E14', role: 'a', tuple: 'b', cost_usd: -1}, {engine_id: 'E14', role: 'a', tuple: 'b', cost_usd: NaN}]) assert.throws(() => room.ledger.record(bad), /invalid_cost/);
    // an old row does not count for today
    t.app.db.prepare("INSERT INTO cost_ledger VALUES('old','E14','writer','p/m',50,NULL,'2020-01-01T00:00:00.000Z')").run();
    assert.equal(room.ledger.spentToday('E14'), 2);
    assert.equal((await t.call('/api/admin/engines/E14', {cookie: admin})).data.engine.costTodayUsd, 2);
    assert.equal(dayStart('2026-12-17T13:45:00.000Z'), '2026-12-17T00:00:00.000Z');
  } finally { await t.stop(); }
});

test('enforced pause E26: voice playback is off for children while paused, and back after resume', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('ADMIN');
    assert.equal((await t.call('/api/config')).data.voicePlayback, true, 'before: as always');
    await t.call('/api/admin/engines/E26/pause', {method: 'POST', cookie: admin, body: {reason: 'voice problem in production'}});
    assert.equal((await t.call('/api/config')).data.voicePlayback, false, 'captions only');
    await t.call('/api/admin/engines/E26/resume', {method: 'POST', cookie: admin, body: {reason: 'voice problem fixed'}});
    assert.equal((await t.call('/api/config')).data.voicePlayback, true);
  } finally { await t.stop(); }
});

test('enforced pause E17: the live tutor is skipped and the child gets the approved rule-based help', async () => {
  let live = 0;
  const t = await startAdminApp({aiGuide: async () => { live++; return {ok: true, reply: 'a live answer'}; }});
  try {
    const admin = await t.staff('ADMIN'), kid = t.mintLearner({liveAi: true});
    const ask = () => t.call('/api/assist', {method: 'POST', cookie: kid.learner, body: {message: 'help me with loops', companionId: 'codey'}});
    const before = await ask();
    assert.equal(before.status, 200, JSON.stringify(before.data)); assert.equal(before.data.mode, 'LIVE_AI'); assert.equal(live, 1);
    assert.ok((await t.call('/api/admin/engines/E17', {cookie: admin})).data.engine.lastRun, 'a good live answer is a run on the card');
    const controls = () => t.call('/api/guardian/children/' + kid.learnerId + '/controls', {cookie: kid.guardian});
    assert.equal((await controls()).data.controls.liveAiAvailable, true);
    await t.call('/api/admin/engines/E17/pause', {method: 'POST', cookie: admin, body: {reason: 'tutor gave a wrong answer'}});
    assert.equal((await controls()).data.controls.liveAiAvailable, false, 'guardians are not offered a tutor that is paused');
    const paused = await ask();
    assert.equal(paused.data.mode, 'GUIDED_RULES'); assert.equal(live, 1, 'the provider was not called');
    await t.call('/api/admin/engines/E17/resume', {method: 'POST', cookie: admin, body: {reason: 'tutor checked again'}});
    assert.equal((await ask()).data.mode, 'LIVE_AI');
  } finally { await t.stop(); }
});

test('E17 feeds the engine room: a provider failure and a blocked reply are counted errors, and the error threshold can pause the tutor', async () => {
  let reason = 'error';
  const t = await startAdminApp({aiGuide: async () => ({ok: false, reason})});
  try {
    const admin = await t.staff('ADMIN'), kid = t.mintLearner({liveAi: true});
    await t.call('/api/admin/engines/E17/config', {method: 'PUT', cookie: admin, body: {values: {error_pause_threshold: 3}, reason: 'pause after three failures'}});
    const ask = () => t.call('/api/assist', {method: 'POST', cookie: kid.learner, body: {message: 'help me with loops', companionId: 'codey'}});
    assert.equal((await ask()).data.mode, 'GUIDED_RULES', 'the child still gets rule-based help');
    reason = 'blocked_output'; await ask();
    reason = 'limit'; await ask();
    assert.equal((await t.call('/api/admin/engines/E17', {cookie: admin})).data.engine.errors.lastHour, 2, 'a limit is not an error');
    reason = 'error'; await ask();
    const card = (await t.call('/api/admin/engines/E17', {cookie: admin})).data.engine;
    assert.equal(card.status, 'paused'); assert.match(card.pausedReason, /automatic/);
  } finally { await t.stop(); }
});

test('the cost ledger accepts fixed words and ids only: a key-shaped or free text value is refused', async () => {
  const t = await startAdminApp();
  try {
    const room = createEngineRoom({db: t.app.db, audit: () => {}});
    const ok = {engine_id: 'E14', role: 'writer', tuple: 'provider-1/model.v2:q4', cost_usd: 0.5, batch_id: 'batch_2026-12-17'};
    room.ledger.record(ok);
    for (const bad of [{role: 'Writer With Spaces'}, {role: 'sk-live-abc'}, {tuple: 'sk-live-' + 'a1B2c3D4'.repeat(12)}, {tuple: 'has space'}, {tuple: ''}, {batch_id: 'a b'}, {batch_id: 'x'.repeat(61)}]) assert.throws(() => room.ledger.record({...ok, ...bad}), /invalid_cost/, JSON.stringify(bad));
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM cost_ledger').get().n, 1);
  } finally { await t.stop(); }
});

test('enforced pause E25: CMS-only missions disappear while the CMS engine is paused, the built-in ones stay', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('OWNER');
    const id = 'zz-cms-only', payload = {...missions[0], id, en: 'Made in the CMS'};
    const made = await t.call('/api/admin/content', {method: 'POST', cookie: admin, body: {id, kind: 'mission', titleAr: 'عنوان', titleEn: 'Title', payload, source: 'authored', license: 'owner', attribution: 'USAM', reviewedBy: 'reviewer'}});
    assert.equal(made.status, 201, JSON.stringify(made.data));
    for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await t.call('/api/admin/content/' + id + '/transition', {method: 'POST', cookie: admin, body: {to}})).status, 200, to);
    const kid = t.mintLearner();
    const ids = async () => (await t.call('/api/admin/curriculum', {cookie: admin})).data.missions.map(m => m.id);
    const catalogIds = async () => (await t.call('/api/catalog', {cookie: kid.learner})).data.missions.map(m => m.id);
    const attempt = () => t.call('/api/attempts', {method: 'POST', cookie: kid.learner, body: {missionId: id, answers: payload.questions.map(() => 0)}});
    assert.ok((await ids()).includes(id), 'served while active');
    assert.ok((await catalogIds()).includes(id), 'in the learner catalog while active');
    assert.ok((await attempt()).status < 400, 'a child can answer it while active');
    await t.call('/api/admin/engines/E25/pause', {method: 'POST', cookie: admin, body: {reason: 'bad content published by mistake'}});
    const paused = await ids();
    assert.ok(!paused.includes(id), 'the CMS mission is gone while paused');
    assert.equal(paused.length, missions.length, 'the built-in list is complete');
    assert.ok(!(await catalogIds()).includes(id), 'gone from the learner catalog too');
    assert.equal((await catalogIds()).length, missions.length);
    const refused = await attempt();
    assert.equal(refused.status, 400); assert.equal(refused.data.error, 'invalid_attempt', 'and it cannot be scored while paused');
    const builtIn = await t.call('/api/attempts', {method: 'POST', cookie: kid.learner, body: {missionId: missions[0].id, answers: missions[0].questions.map(() => 0)}});
    assert.ok(builtIn.status < 400, 'built-in missions still work: ' + JSON.stringify(builtIn.data));
    await t.call('/api/admin/engines/E25/resume', {method: 'POST', cookie: admin, body: {reason: 'content fixed'}});
    assert.ok((await ids()).includes(id));
    assert.ok((await catalogIds()).includes(id));
  } finally { await t.stop(); }
});

test('with no engine paused the app answers as before (flags and rows absent = active)', async () => {
  const t = await startAdminApp();
  try {
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM engine_state').get().n, 0);
    for (const key of ['AUTOMATION_ENABLED', 'ADMIN_ALERTS_ENABLED', 'ADMIN_ALERT_EMAILS']) assert.equal(t.app.db.prepare('SELECT enabled FROM feature_flags WHERE key=?').get(key).enabled, 0, key + ' default OFF');
    assert.equal((await t.call('/api/config')).data.voicePlayback, true);
    assert.deepEqual(await t.app.runScheduled(), {rules: 0, alertsCreated: 0, mail: {sent: 0, failed: 0, skipped: true}});
  } finally { await t.stop(); }
});

test('roles and negative auth: only ADMIN and the top roles reach the engine room; a write from another origin is refused', async () => {
  const t = await startAdminApp();
  try {
    const kid = t.mintLearner();
    const anon = await t.call('/api/admin/engines');
    assert.equal(anon.status, 401);
    assert.equal((await t.call('/api/admin/engines', {cookie: kid.guardian})).status, 403);
    assert.ok([401, 403].includes((await t.call('/api/admin/engines', {cookie: kid.learner})).status), 'a child session');
    for (const role of ['SAFETY_MODERATOR', 'SUPPORT', 'FINANCE', 'CONTENT_LEAD', 'CONTENT_EDITOR']) {
      const cookie = await t.staff(role);
      assert.equal((await t.call('/api/admin/engines', {cookie})).status, 403, role + ' read');
      assert.equal((await t.call('/api/admin/engines/E17/pause', {method: 'POST', cookie, body: {reason: 'not allowed to do this'}})).status, 403, role + ' pause');
    }
    for (const role of ['ADMIN', 'OWNER']) assert.equal((await t.call('/api/admin/engines', {cookie: await t.staff(role)})).status, 200, role);
    const admin = await t.staff('ADMIN');
    assert.equal((await t.call('/api/admin/engines/E17/pause', {method: 'POST', cookie: admin, body: {reason: 'from another website'}, origin: 'https://evil.example'})).status, 403, 'a write from another origin');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM engine_state').get().n, 0);
    for (const [method, path] of [['DELETE', '/api/admin/engines/E17'], ['PATCH', '/api/admin/engines/E17/pause'], ['POST', '/api/admin/engines']]) {
      const r = await t.call(path, {method, cookie: admin, body: {}}); assert.ok(r.status >= 400 && r.status < 500, method + ' ' + path + ' ' + r.status);
    }
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM engine_state').get().n, 0);
    // an error response never carries a stack or file path
    const missing = await t.call('/api/admin/engines/E99', {cookie: admin});
    assert.doesNotMatch(JSON.stringify(missing.data), /\.mjs|at |node_modules/);
  } finally { await t.stop(); }
});
