// T018 (P-69): the admin data endpoints of the generator registry and the coverage gate: the data, the switch, roles and negative auth.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startAdminApp} from './admin-test-kit.mjs';
import {validateDefinition, loadDefinitions, REQUIRED_SEEDS} from '../server/engines/generators/generator-registry.mjs';
import {GENERATOR_DEFINITIONS} from '../server/engines/generators/definitions.mjs';

const def = (extra = {}) => validateDefinition({id: 'math.base_ten.a', activity_type: 'base_ten_blocks', domains: ['math'], bands: ['A'], skills: ['math.L01.s1', 'math.L01.s2', 'math.L01.s3'], kind: 'CONSTRUCTIVE', version: 1, capacity: 5000, constitution_checks: ['U01'], owner: 'P-37', ...extra});

test('the shipped registry lists the 11 generators (8 math, 3 code), all off and not run: every level stays red and nothing is hidden', async () => {
  const t = await startAdminApp();
  try {
    assert.equal(GENERATOR_DEFINITIONS.length, 11);
    const admin = await t.staff('ADMIN');
    const r = await t.call('/api/admin/generators', {cookie: admin});
    assert.equal(r.status, 200);
    assert.equal(r.data.generators.length, 11); assert.ok(r.data.generators.every(g => g.enabled === false && g.eligible === false && g.tests.status === 'not_run' && g.owner === (g.id.startsWith('gen.code.') ? 'P-38' : 'P-37')));
    assert.equal(r.data.requiredSeeds, REQUIRED_SEEDS); assert.deepEqual(r.data.kinds, ['CONSTRUCTIVE', 'TEMPLATE_FAMILY']);
    assert.equal(r.data.cells.length, 28); assert.equal(r.data.totals.levels, 168); assert.equal(r.data.totals.green, 0);
    const full = await t.call('/api/admin/generators/gate', {cookie: admin});
    assert.equal(full.data.levels.length, 168); assert.ok(full.data.levels.every(l => l.green === false));
    const one = await t.call('/api/admin/generators/gate/math/1', {cookie: admin});
    assert.equal(one.data.allowed, false); assert.equal(one.data.gate.band, 'A'); assert.deepEqual(one.data.gate.missingSkills, ['math.L01.s1', 'math.L01.s2', 'math.L01.s3']);
    assert.equal((await t.call('/api/admin/generators/gate/math/25', {cookie: admin})).status, 400);
    assert.equal((await t.call('/api/admin/generators/gate/art/1', {cookie: admin})).status, 400);
  } finally { await t.stop(); }
});

test('the registry and the gate follow the switch: test run, enable with a reason, level turns green, disable closes it again', async () => {
  const t = await startAdminApp({generatorDefinitions: loadDefinitions([def()])});
  try {
    const admin = await t.staff('ADMIN');
    const list = async () => (await t.call('/api/admin/generators', {cookie: admin})).data;
    const [row] = (await list()).generators;
    assert.deepEqual([row.id, row.enabled, row.tests.status, row.eligible, row.kind, row.owner], ['math.base_ten.a', false, 'not_run', false, 'CONSTRUCTIVE', 'P-37']);
    const enable = (reason = 'tests are green, go') => t.call('/api/admin/generators/math.base_ten.a/enable', {method: 'POST', cookie: admin, body: {reason}});
    assert.equal((await enable()).data.error, 'tests_required');
    t.app.generators.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: true}, 'runner');
    assert.equal((await t.call('/api/admin/generators/math.base_ten.a/enable', {method: 'POST', cookie: admin, body: {}})).data.error, 'reason_required');
    assert.equal((await t.call('/api/admin/generators/math.base_ten.a/enable', {method: 'POST', cookie: admin, body: {reason: 'no'}})).data.error, 'reason_required');
    assert.equal((await enable()).status, 200);
    assert.equal((await t.call('/api/admin/generators/gate/math/1', {cookie: admin})).data.allowed, true);
    assert.equal((await list()).totals.green, 1);
    assert.equal((await t.call('/api/admin/generators/math.base_ten.a/disable', {method: 'POST', cookie: admin, body: {reason: 'pulled for a fix'}})).data.generator.enabled, false);
    assert.equal((await t.call('/api/admin/generators/gate/math/1', {cookie: admin})).data.allowed, false);
    assert.equal((await t.call('/api/admin/generators/nope.nope.nope/enable', {method: 'POST', cookie: admin, body: {reason: 'a generator that is missing'}})).status, 404);
    const actions = t.app.db.prepare("SELECT action FROM audit WHERE target_type='generator' ORDER BY rowid").all().map(r => r.action);
    assert.deepEqual(actions, ['GENERATOR_TESTED:pass:v1', 'GENERATOR_ENABLED:v1', 'GENERATOR_DISABLED']);
    assert.equal((await t.call('/api/admin/generators/math.base_ten.a/enable', {method: 'POST', cookie: admin, body: {reason: 'from another website'}, origin: 'https://evil.example'})).status, 403);
    assert.equal(t.app.db.prepare('SELECT enabled FROM generator_state').get().enabled, 0, 'the refused write changed nothing');
  } finally { await t.stop(); }
});

test('roles and negative auth: CONTENT_LEAD reads, ADMIN and the top roles also switch; every other role, guardians, children and signed-out callers are refused', async () => {
  const t = await startAdminApp({generatorDefinitions: loadDefinitions([def()])});
  try {
    const kid = t.mintLearner();
    assert.equal((await t.call('/api/admin/generators')).status, 401);
    assert.equal((await t.call('/api/admin/generators', {cookie: kid.guardian})).status, 403);
    assert.ok([401, 403].includes((await t.call('/api/admin/generators', {cookie: kid.learner})).status));
    for (const role of ['ADMIN', 'OWNER', 'CONTENT_LEAD']) assert.equal((await t.call('/api/admin/generators', {cookie: await t.staff(role)})).status, 200, role + ' reads');
    for (const role of ['SUPPORT', 'FINANCE', 'CONTENT_EDITOR', 'SAFETY_MODERATOR']) assert.equal((await t.call('/api/admin/generators', {cookie: await t.staff(role)})).status, 403, role + ' is refused');
    t.app.generators.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: true});
    const lead = await t.staff('CONTENT_LEAD');
    assert.equal((await t.call('/api/admin/generators/math.base_ten.a/enable', {method: 'POST', cookie: lead, body: {reason: 'a content lead may not switch'}})).status, 403, 'CONTENT_LEAD reads only');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM generator_state WHERE enabled=1').get().n, 0);
    assert.equal((await t.call('/api/admin/generators/math.base_ten.a/enable', {method: 'POST', cookie: await t.staff('OWNER'), body: {reason: 'the owner switches it on'}})).status, 200);
    for (const [method, path] of [['DELETE', '/api/admin/generators/math.base_ten.a'], ['PUT', '/api/admin/generators'], ['POST', '/api/admin/generators']]) {
      const r = await t.call(path, {method, cookie: await t.staff('ADMIN'), body: {}}); assert.ok(r.status >= 400 && r.status < 500, method + ' ' + path + ' ' + r.status);
    }
    assert.doesNotMatch(JSON.stringify((await t.call('/api/admin/generators/gate/math/99', {cookie: await t.staff('ADMIN')})).data), /\.mjs|at |node_modules/);
  } finally { await t.stop(); }
});
