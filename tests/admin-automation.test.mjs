// T017 (P-67): automation. Safe templates only, dry-run before enable, every execution audited, the scheduler off until its flag is ON.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {startAdminApp} from './admin-test-kit.mjs';
import {createEngineRoom} from '../server/engines/admin/engine-room.mjs';
import {createAlerts} from '../server/engines/admin/alerts.mjs';
import {createAutomations, createFacts, TEMPLATES, cleanRuleParams, MAX_RULES, MAX_ACTIONS_PER_RUN} from '../server/engines/admin/automations.mjs';

/** Builds the modules around the app database with a clock the test controls. */
function modules(t, {facts, flags = {AUTOMATION_ENABLED: true}} = {}) {
  let clock = Date.parse('2026-12-17T10:00:00.000Z');
  const now = () => new Date(clock).toISOString();
  const audit = (actor, action, type, id) => t.app.db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run(randomUUID(), actor, action, type, id, now());
  const flagOn = key => !!flags[key];
  const room = createEngineRoom({db: t.app.db, audit, now});
  const alerts = createAlerts({db: t.app.db, audit, now, room, flagOn});
  const automations = createAutomations({db: t.app.db, audit, now, room, alerts, flagOn, facts: facts ? facts({room, now}) : undefined});
  return {room, alerts, automations, flags, now, advance: ms => { clock += ms; }};
}

function seedAttempts(t, learnerId, missionId, n, score, total, at = new Date('2026-12-16T09:00:00.000Z').toISOString()) {
  for (let i = 0; i < n; i++) t.app.db.prepare('INSERT INTO attempts(id,learner_id,mission_id,score,total,answers_json,created_at,next_review_at) VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(), learnerId, missionId, score, total, '[]', at, at);
}

test('only the four safe templates exist; params are checked; nothing is evaluated or executed from a rule text', () => {
  assert.deepEqual(Object.keys(TEMPLATES).sort(), ['alert_on_error_spike', 'pause_over_cost', 'rerender_voice_on_text_change', 'withdraw_below_threshold']);
  for (const t of Object.values(TEMPLATES)) for (const key of ['params', 'evaluate', 'actionFor']) assert.ok(t[key], key);
  assert.deepEqual(cleanRuleParams('withdraw_below_threshold', {}), {threshold_pct: 40, min_attempts: 50}, 'defaults');
  for (const [template, params] of [['rm_rf', {}], ['__proto__', {}], ['constructor', {}], [undefined, {}], ['withdraw_below_threshold', {threshold_pct: 4}], ['withdraw_below_threshold', {threshold_pct: 'E14; 1=1'}],
    ['withdraw_below_threshold', {script: 'process.exit()'}], ['pause_over_cost', {engine_id: 'E99'}], ['pause_over_cost', {engine_id: 'E14', cap_usd: 0}], ['alert_on_error_spike', {engine_id: 'all'}],
    ['alert_on_error_spike', {count: 1.5}], ['withdraw_below_threshold', []], ['withdraw_below_threshold', 'x']]) {
    assert.throws(() => cleanRuleParams(template, params), /unknown_template|invalid_params/, JSON.stringify([template, params]));
  }
  assert.equal(cleanRuleParams('alert_on_error_spike', {engine_id: '*'}).engine_id, '*');
});

test('a rule needs a dry-run after its last edit before it can be enabled; an edit switches it off again', async () => {
  const t = await startAdminApp();
  try {
    const m = modules(t);
    const rule = m.automations.create({template: 'alert_on_error_spike', name: 'Spike watch', params: {count: 2}, actor: 'u1'});
    assert.equal(rule.enabled, false); assert.equal(rule.dryRunCurrent, false);
    assert.throws(() => m.automations.enable(rule.id, 'u1'), /dry_run_required/);
    m.advance(1000);
    m.automations.dryRun(rule.id, 'u1');
    assert.equal(m.automations.enable(rule.id, 'u1').enabled, true);
    m.advance(1000);
    const edited = m.automations.update(rule.id, {params: {count: 3}}, 'u1');
    assert.equal(edited.enabled, false, 'an edit switches the rule off'); assert.equal(edited.dryRunCurrent, false);
    assert.throws(() => m.automations.enable(rule.id, 'u1'), /dry_run_required/);
    assert.throws(() => m.automations.runRule(rule.id), /not_enabled/);
    m.automations.dryRun(rule.id, 'u1');
    assert.equal(m.automations.enable(rule.id, 'u1').enabled, true);
    assert.equal(m.automations.disable(rule.id, 'u1').enabled, false);
  } finally { await t.stop(); }
});

test('withdraw_below_threshold: a dry-run reports and changes nothing; a real run flags the item for review once and never retires content', async () => {
  const t = await startAdminApp();
  try {
    const kid = t.mintLearner(), m = modules(t);
    seedAttempts(t, kid.learnerId, 'm-hard', 60, 1, 10);
    seedAttempts(t, kid.learnerId, 'm-fine', 60, 9, 10);
    seedAttempts(t, kid.learnerId, 'm-few', 5, 0, 10);
    const statusBefore = JSON.stringify(t.app.db.prepare('SELECT id,version,status FROM content_items ORDER BY id,version').all());
    const rule = m.automations.create({template: 'withdraw_below_threshold', name: 'Hard items', params: {threshold_pct: 40, min_attempts: 50}, actor: 'u1'});
    const dry = m.automations.dryRun(rule.id, 'u1');
    assert.equal(dry.dry, true); assert.equal(dry.matched, 1);
    assert.deepEqual(dry.actions, [{type: 'raise_alert', kind: 'item_needs_review', params: {item_id: 'm-hard', rate_pct: 10}, dedupeKey: 'item_review:m-hard'}]);
    assert.equal(m.alerts.openCount(), 0, 'a dry-run raises nothing');
    m.automations.enable(rule.id, 'u1');
    assert.deepEqual(m.automations.runRule(rule.id), {matched: 1, executed: 1, ok: true});
    assert.deepEqual(m.automations.runRule(rule.id), {matched: 1, executed: 0, ok: true}, 'the same open alert is not raised twice');
    const alerts = m.alerts.list();
    assert.equal(alerts.length, 1); assert.equal(alerts[0].kind, 'item_needs_review'); assert.deepEqual(alerts[0].params, {item_id: 'm-hard', rate_pct: 10});
    assert.equal(JSON.stringify(t.app.db.prepare('SELECT id,version,status FROM content_items ORDER BY id,version').all()), statusBefore, 'no content changed status');
    assert.ok(!JSON.stringify(alerts).includes(kid.learnerId), 'no child id in an alert');
  } finally { await t.stop(); }
});

test('pause_over_cost: reaching the cap pauses that engine with the reason, alerts staff, and does it once', async () => {
  const t = await startAdminApp();
  try {
    const m = modules(t);
    const rule = m.automations.create({template: 'pause_over_cost', name: 'Factory cap', params: {engine_id: 'E14', cap_usd: 3}, actor: 'u1'});
    m.room.ledger.record({engine_id: 'E14', role: 'writer', tuple: 'p/m', cost_usd: 2});
    assert.equal(m.automations.dryRun(rule.id, 'u1').matched, 0, 'under the cap');
    m.room.ledger.record({engine_id: 'E14', role: 'writer', tuple: 'p/m', cost_usd: 1.5, batch_id: 'b1'});
    const dry = m.automations.dryRun(rule.id, 'u1');
    assert.equal(dry.matched, 1); assert.equal(m.room.isActive('E14'), true, 'dry-run pauses nothing');
    m.automations.enable(rule.id, 'u1');
    assert.equal(m.automations.runRule(rule.id).executed, 1);
    assert.equal(m.room.isActive('E14'), false);
    assert.match(m.room.card('E14').pausedReason, /automation: daily cost cap reached/);
    assert.ok(m.alerts.list().some(a => a.kind === 'engine_paused_auto' && a.engineId === 'E14'));
    assert.equal(m.automations.runRule(rule.id).executed, 0, 'already paused');
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit WHERE actor_id='system' AND action='ENGINE_PAUSED' AND target_id='E14'").get());
  } finally { await t.stop(); }
});

test('pause_over_cost: an engine that staff resumed today is not paused again by the rule, until the next day', async () => {
  const t = await startAdminApp();
  try {
    const m = modules(t);
    const rule = m.automations.create({template: 'pause_over_cost', name: 'Factory cap', params: {engine_id: 'E14', cap_usd: 3}, actor: 'u1'});
    m.room.ledger.record({engine_id: 'E14', role: 'writer', tuple: 'p/m', cost_usd: 5});
    m.automations.dryRun(rule.id, 'u1'); m.automations.enable(rule.id, 'u1');
    assert.equal(m.automations.runRule(rule.id).executed, 1);
    m.room.resume('E14', {actor: 'u-staff', reason: 'the owner checked the spend'});
    assert.equal(m.automations.runRule(rule.id).matched, 0, 'the person decided; the rule leaves it alone today');
    assert.equal(m.room.isActive('E14'), true);
    m.advance(24 * 3600 * 1000);
    m.room.ledger.record({engine_id: 'E14', role: 'writer', tuple: 'p/m', cost_usd: 5});
    assert.equal(m.automations.runRule(rule.id).executed, 1, 'a new day, a new cap');
  } finally { await t.stop(); }
});

test('alert_on_error_spike: errors in the window raise one alert per engine; fewer do not', async () => {
  const t = await startAdminApp();
  try {
    const m = modules(t);
    const rule = m.automations.create({template: 'alert_on_error_spike', name: 'Spikes', params: {engine_id: '*', count: 3, window_min: 30}, actor: 'u1'});
    for (let i = 0; i < 2; i++) m.room.recordError('E23', 'timeout');
    assert.equal(m.automations.dryRun(rule.id, 'u1').matched, 0);
    m.room.recordError('E23', 'timeout'); for (let i = 0; i < 3; i++) m.room.recordError('E22', 'bounce');
    assert.deepEqual(m.automations.dryRun(rule.id, 'u1').actions.map(a => a.engineId).sort(), ['E22', 'E23']);
    m.automations.enable(rule.id, 'u1');
    assert.equal(m.automations.runRule(rule.id).executed, 2);
    assert.equal(m.automations.runRule(rule.id).executed, 0);
    // errors older than the window do not count
    m.advance(31 * 60000);
    assert.equal(m.automations.dryRun(rule.id, 'u1').matched, 0);
  } finally { await t.stop(); }
});

test('rerender_voice_on_text_change: with no voice bank it matches nothing; with injected changes it raises one alert per line', async () => {
  const t = await startAdminApp();
  try {
    const none = modules(t);
    const rule = none.automations.create({template: 'rerender_voice_on_text_change', name: 'Voice text', actor: 'u1'});
    assert.equal(none.automations.dryRun(rule.id, 'u1').matched, 0);
    const injected = modules(t, {facts: ({room, now}) => ({...createFacts({db: t.app.db, room, now}), voiceTextChanges: () => [{line_id: 'line-1'}, {line_id: 'line-2'}, {line_id: 'line-3'}]})});
    const r2 = injected.automations.create({template: 'rerender_voice_on_text_change', name: 'Voice text 2', params: {max_lines: 2}, actor: 'u1'});
    const dry = injected.automations.dryRun(r2.id, 'u1');
    assert.equal(dry.matched, 2, 'max_lines caps the list');
    injected.automations.enable(r2.id, 'u1');
    assert.equal(injected.automations.runRule(r2.id).executed, 2);
    assert.deepEqual(injected.alerts.list().map(a => a.params.line_id).sort(), ['line-1', 'line-2']);
  } finally { await t.stop(); }
});

test('one run does at most 20 actions and says it was cut', async () => {
  const t = await startAdminApp();
  try {
    const kid = t.mintLearner(), m = modules(t);
    for (let i = 0; i < 30; i++) seedAttempts(t, kid.learnerId, 'm-' + String(i).padStart(2, '0'), 20, 0, 10);
    const rule = m.automations.create({template: 'withdraw_below_threshold', name: 'Many', params: {threshold_pct: 50, min_attempts: 20}, actor: 'u1'});
    const dry = m.automations.dryRun(rule.id, 'u1');
    assert.equal(dry.matched, 30); assert.equal(dry.actions.length, MAX_ACTIONS_PER_RUN); assert.equal(dry.truncated, true);
  } finally { await t.stop(); }
});

test('every execution is audited and recorded, dry or real; a failing rule is recorded and raises one alert, never a crash', async () => {
  const t = await startAdminApp();
  try {
    const broken = modules(t, {facts: ({room, now}) => ({...createFacts({db: t.app.db, room, now}), engineIds: () => { throw new Error('boom'); }})});
    const rule = broken.automations.create({template: 'alert_on_error_spike', name: 'Broken', actor: 'u1'});
    assert.throws(() => broken.automations.dryRun(rule.id, 'u1'), /dry_run_failed/);
    assert.throws(() => broken.automations.enable(rule.id, 'u1'), /dry_run_required/, 'a failed dry-run is not a pass');
    t.app.db.prepare('UPDATE automation_rules SET enabled=1 WHERE id=?').run(rule.id);
    assert.deepEqual(broken.automations.runRule(rule.id), {matched: 0, executed: 0, ok: false});
    assert.ok(broken.alerts.list().some(a => a.kind === 'automation_failed'));
    const runs = broken.automations.runs(rule.id);
    assert.deepEqual(runs.map(r => [r.dry, r.ok]).sort(), [[false, false], [true, false]]);
    const audits = t.app.db.prepare("SELECT action, count(*) AS n FROM audit WHERE action LIKE 'AUTOMATION_%' GROUP BY action").all();
    const by = Object.fromEntries(audits.map(a => [a.action, a.n]));
    assert.equal(by.AUTOMATION_DRY_RUN, 1); assert.equal(by.AUTOMATION_RUN, 1); assert.equal(by['AUTOMATION_RULE_CREATED:alert_on_error_spike'], 1);
  } finally { await t.stop(); }
});

test('the scheduler runs enabled rules only when AUTOMATION_ENABLED is ON, and respects each rule interval', async () => {
  const t = await startAdminApp();
  try {
    const m = modules(t, {flags: {}});
    const rule = m.automations.create({template: 'alert_on_error_spike', name: 'Spikes', params: {count: 1}, intervalMin: 10, actor: 'u1'});
    m.automations.dryRun(rule.id, 'u1'); m.automations.enable(rule.id, 'u1');
    m.room.recordError('E23', 'timeout');
    assert.equal(m.automations.tick(), 0, 'flag OFF: nothing runs by itself');
    assert.throws(() => m.automations.runRule(rule.id), /automation_disabled/, 'flag OFF: not even "run now"');
    assert.equal(m.automations.get(rule.id).lastRunAt, null);
    m.flags.AUTOMATION_ENABLED = true;
    assert.equal(m.automations.tick(), 1);
    assert.equal(m.alerts.openCount(), 1);
    assert.equal(m.automations.tick(), 0, 'the interval has not passed');
    m.advance(11 * 60000);
    assert.equal(m.automations.tick(), 1, 'the interval passed');
    assert.ok(m.room.card('E35').lastRun, 'the panel engine shows a last run');
  } finally { await t.stop(); }
});

test('over HTTP: roles, validation, the full flow and the rule limit', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('ADMIN'), kid = t.mintLearner();
    const post = (path, body, cookie = admin) => t.call(path, {method: 'POST', cookie, body});
    assert.equal((await t.call('/api/admin/automation/rules')).status, 401);
    assert.equal((await t.call('/api/admin/automation/rules', {cookie: kid.guardian})).status, 403);
    for (const role of ['SAFETY_MODERATOR', 'SUPPORT', 'FINANCE', 'CONTENT_LEAD', 'CONTENT_EDITOR']) {
      const cookie = await t.staff(role);
      assert.equal((await t.call('/api/admin/automation/rules', {cookie})).status, 403, role);
      assert.equal((await post('/api/admin/automation/rules', {template: 'alert_on_error_spike', name: 'Nope'}, cookie)).status, 403, role + ' write');
    }
    assert.equal((await t.call('/api/admin/automation/templates', {cookie: admin})).data.templates.length, 4);
    assert.equal((await post('/api/admin/automation/rules', {template: 'rm_rf', name: 'Bad one'})).data.error, 'unknown_template');
    assert.equal((await post('/api/admin/automation/rules', {template: 'alert_on_error_spike', name: '<script>'})).data.error, 'invalid_name');
    assert.equal((await post('/api/admin/automation/rules', {template: 'alert_on_error_spike', name: 'Good name', intervalMin: 1})).data.error, 'invalid_interval');
    const made = await post('/api/admin/automation/rules', {template: 'alert_on_error_spike', name: 'Good name', params: {count: 2}});
    assert.equal(made.status, 201); const id = made.data.rule.id;
    assert.equal((await post('/api/admin/automation/rules/' + id + '/enable', {})).data.error, 'dry_run_required');
    assert.equal((await post('/api/admin/automation/rules/' + id + '/run', {})).data.error, 'not_enabled');
    assert.equal((await post('/api/admin/automation/rules/' + id + '/dry-run', {})).data.result.dry, true);
    assert.equal((await post('/api/admin/automation/rules/' + id + '/enable', {})).data.rule.enabled, true);
    assert.equal((await post('/api/admin/automation/rules/' + id + '/run', {})).data.error, 'automation_disabled', 'the flag is OFF');
    t.flag('AUTOMATION_ENABLED', true);
    assert.equal((await post('/api/admin/automation/rules/' + id + '/run', {})).status, 200);
    assert.equal((await t.call('/api/admin/automation/rules/' + id + '/runs', {cookie: admin})).data.runs.length, 2);
    assert.equal((await t.call('/api/admin/automation/rules/rule-00000000', {cookie: admin})).status, 404);
    assert.equal((await t.call('/api/admin/automation/rules/' + id, {method: 'PATCH', cookie: admin, body: {params: {count: 'many'}}})).data.error, 'invalid_params');
    assert.equal((await t.call('/api/admin/automation/rules/' + id, {method: 'DELETE', cookie: admin})).status, 200);
    assert.equal((await t.call('/api/admin/automation/rules/' + id, {cookie: admin})).status, 404);
    assert.equal((await t.call('/api/admin/automation/rules', {method: 'POST', cookie: admin, body: {template: 'alert_on_error_spike', name: 'Cross site'}, origin: 'https://evil.example'})).status, 403);
    for (let i = 0; i < MAX_RULES; i++) t.app.db.prepare("INSERT INTO automation_rules(id,template,name,params_json,interval_min,enabled,updated_at) VALUES(?,?,?,?,?,0,?)").run('rule-' + String(i).padStart(8, '0'), 'alert_on_error_spike', 'Filler ' + i, '{}', 15, new Date().toISOString());
    assert.equal((await post('/api/admin/automation/rules', {template: 'alert_on_error_spike', name: 'One too many'})).data.error, 'too_many_rules');
  } finally { await t.stop(); }
});
