// T017 (P-67): alerts. In the panel always; by email to staff only when the flag is ON and a provider exists; thresholds are editable.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {startAdminApp} from './admin-test-kit.mjs';
import {createEngineRoom} from '../server/engines/admin/engine-room.mjs';
import {createAlerts, ALERT_KINDS, THRESHOLDS} from '../server/engines/admin/alerts.mjs';
import {ALERT_TEXT, renderEmail, buildRequest} from '../server/providers/email.mjs';

function modules(t, {emailSender = null, publicOrigin = '', flags = {}} = {}) {
  let clock = Date.parse('2026-12-17T10:00:00.000Z');
  const now = () => new Date(clock).toISOString();
  const audit = (actor, action, type, id) => t.app.db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run(randomUUID(), actor, action, type, id, now());
  const room = createEngineRoom({db: t.app.db, audit, now});
  const alerts = createAlerts({db: t.app.db, audit, now, room, emailSender, publicOrigin, flagOn: key => !!flags[key]});
  return {room, alerts, flags, advance: ms => { clock += ms; }};
}

test('the email text list and the alert kinds list are the same list', () => {
  assert.deepEqual(Object.keys(ALERT_TEXT).sort(), Object.keys(ALERT_KINDS).sort());
  for (const [kind, severity] of Object.entries(ALERT_KINDS)) assert.ok(['info', 'warning', 'critical'].includes(severity), kind);
  const mail = renderEmail('staff-alert', 'https://kids.example.test/admin/control/live', 'error_spike');
  assert.match(mail.subject, /تنبيه/); assert.match(mail.subject, /alert/i);
  assert.match(mail.text, /أخطاء/); assert.match(mail.text, /spike of errors/); assert.match(mail.text, /admin\/control\/live/);
  assert.match(renderEmail('staff-alert', 'https://x/y', 'unknown_kind').text, /new alert/, 'an unknown kind gets the generic text');
  const hook = buildRequest('webhook', {url: 'https://mail.example/hook'}, {to: 'a@example.test', template: 'staff-alert', url: 'https://x/y', kind: 'cost_over_cap'});
  assert.equal(hook.body.alertKind, 'cost_over_cap'); assert.equal(hook.body.alertUrl, 'https://x/y'); assert.equal(hook.body.template, 'staff-alert');
});

test('an alert holds a fixed kind and fixed params only: free text, long text and unknown kinds are refused', async () => {
  const t = await startAdminApp();
  try {
    const m = modules(t);
    for (const bad of [{kind: 'nope'}, {kind: 'error_spike', params: {note: 'a child said something'}}, {kind: 'error_spike', params: {Bad: 1}}, {kind: 'error_spike', params: {x: 'y'.repeat(61)}}, {kind: 'error_spike', params: {x: {a: 1}}}, {kind: 'error_spike', params: {x: NaN}}, {kind: 'error_spike', dedupeKey: 'has space'}]) {
      assert.throws(() => m.alerts.raise(bad), /invalid_alert/, JSON.stringify(bad));
    }
    assert.equal(m.alerts.openCount(), 0);
    assert.equal(m.alerts.raise({kind: 'error_spike', engineId: 'E23', params: {errors: 5, window_min: 60}, dedupeKey: 'error_spike:E23'}).created, true);
    assert.equal(m.alerts.raise({kind: 'error_spike', engineId: 'E23', params: {errors: 6}, dedupeKey: 'error_spike:E23'}).created, false, 'one open alert per key');
    const [a] = m.alerts.list();
    assert.equal(a.severity, 'warning'); assert.deepEqual(a.params, {errors: 5, window_min: 60});
    m.alerts.ack(a.id, 'u1');
    assert.equal(m.alerts.openCount(), 0);
    assert.equal(m.alerts.raise({kind: 'error_spike', engineId: 'E23', params: {errors: 7}, dedupeKey: 'error_spike:E23'}).created, true, 'after an acknowledge a new one can come');
    assert.throws(() => m.alerts.ack(a.id, 'u1'), /not_found/, 'already acknowledged');
    assert.throws(() => m.alerts.ack('alert-nope', 'u1'), /not_found/);
  } finally { await t.stop(); }
});

test('thresholds are editable, range checked and audited; the built-in checks follow them', async () => {
  const t = await startAdminApp();
  try {
    const m = modules(t);
    assert.deepEqual(Object.keys(m.alerts.thresholds()).sort(), Object.keys(THRESHOLDS).sort());
    assert.equal(m.alerts.threshold('error_spike_count'), 5);
    for (let i = 0; i < 3; i++) m.room.recordError('E23', 'timeout');
    assert.equal(m.alerts.evaluate(), 0, '3 errors are under 5');
    m.alerts.setThreshold('error_spike_count', 3, 'u1');
    assert.equal(m.alerts.evaluate(), 1, 'the new threshold applies');
    assert.equal(m.alerts.evaluate(), 0, 'the open alert is not raised again');
    // cost
    m.room.ledger.record({engine_id: 'E14', role: 'writer', tuple: 'p/m', cost_usd: 25});
    assert.equal(m.alerts.evaluate(), 1, 'default 20 usd per day');
    assert.deepEqual(m.alerts.list().find(a => a.kind === 'cost_over_cap').params, {spent_usd: 25, cap_usd: 20});
    m.alerts.setThreshold('cost_day_usd', 0, 'u1');
    for (const a of m.alerts.list()) m.alerts.ack(a.id, 'u1');
    assert.equal(m.alerts.evaluate(), 1, 'only the error alert comes back (cost check is off at 0)');
    for (const [key, value] of [['error_spike_count', 0], ['error_spike_count', 1001], ['error_spike_window_min', 4], ['cost_day_usd', -1], ['cost_day_usd', '5'], ['cost_day_usd', NaN], ['error_spike_count', null]]) assert.throws(() => m.alerts.setThreshold(key, value, 'u1'), /invalid_threshold/, key + String(value));
    for (const key of ['nope', '__proto__', 'constructor', undefined]) assert.throws(() => m.alerts.setThreshold(key, 1, 'u1'), /not_found/, String(key));
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM audit WHERE action LIKE 'ALERT_THRESHOLD_SET:%'").get().n, 2);
  } finally { await t.stop(); }
});

test('email: nothing is sent with the flag OFF; with it ON, staff accounts only get one fixed message per alert, with no data', async () => {
  const sent = [];
  const t = await startAdminApp();
  try {
    const m = modules(t, {emailSender: async msg => { sent.push(msg); }, publicOrigin: 'https://kids.example.test'});
    await t.staff('OWNER'); await t.staff('ADMIN'); await t.staff('SAFETY_MODERATOR'); await t.staff('SUPPORT'); await t.staff('FINANCE');
    const kid = t.mintLearner();
    m.alerts.raise({kind: 'cost_over_cap', params: {spent_usd: 30, cap_usd: 20}, dedupeKey: 'cost_day:2026-12-17'});
    assert.deepEqual(await m.alerts.deliverPending(), {sent: 0, failed: 0, skipped: true});
    assert.equal(sent.length, 0, 'flag OFF');
    m.flags.ADMIN_ALERT_EMAILS = true;
    assert.deepEqual(await m.alerts.deliverPending(), {sent: 1, failed: 0, skipped: false});
    const to = sent.map(x => x.to).sort();
    assert.deepEqual(to, ['admin@example.test', 'staff-admin@example.test', 'staff-owner@example.test'], 'the bootstrap admin, ADMIN and OWNER only');
    assert.ok(!to.some(a => /moderator|support|finance/.test(a)), 'moderators, support and finance are not emailed');
    assert.ok(!JSON.stringify(sent).includes(kid.guardianId), 'never a guardian');
    for (const msg of sent) assert.deepEqual(Object.keys(msg).sort(), ['alertKind', 'alertUrl', 'to'], 'a fixed shape: no params, no text');
    assert.equal(sent[0].alertKind, 'cost_over_cap'); assert.equal(sent[0].alertUrl, 'https://kids.example.test/admin/control/live');
    assert.equal(m.alerts.list()[0].emailStatus, 'sent');
    assert.deepEqual(await m.alerts.deliverPending(), {sent: 0, failed: 0, skipped: false}, 'each alert is sent once');
    assert.equal(sent.length, 3);
  } finally { await t.stop(); }
});

test('email: no provider, no public address, a failing provider and an old alert never break anything', async () => {
  const t = await startAdminApp();
  try {
    const none = modules(t, {flags: {ADMIN_ALERT_EMAILS: true}});
    none.alerts.raise({kind: 'error_spike', engineId: 'E23', params: {errors: 5}, dedupeKey: 'a1'});
    assert.deepEqual(await none.alerts.deliverPending(), {sent: 0, failed: 0, skipped: false});
    assert.equal(none.alerts.list()[0].emailStatus, null, 'no provider: shown in the panel only, and left unsent');
    const noOrigin = modules(t, {flags: {ADMIN_ALERT_EMAILS: true}, emailSender: async () => {}});
    noOrigin.alerts.raise({kind: 'error_spike', engineId: 'E22', params: {errors: 5}, dedupeKey: 'a2'});
    await noOrigin.alerts.deliverPending();
    assert.equal(noOrigin.alerts.list().find(a => a.engineId === 'E22').emailStatus, null, 'no public address for the link: left unsent');
    // once a provider and a public address exist, the same alerts go out
    const sentLater = [];
    const later = modules(t, {flags: {ADMIN_ALERT_EMAILS: true}, publicOrigin: 'https://kids.example.test', emailSender: async msg => { sentLater.push(msg.alertKind); }});
    assert.deepEqual(await later.alerts.deliverPending(), {sent: 2, failed: 0, skipped: false});
    assert.deepEqual(sentLater, ['error_spike', 'error_spike'], 'one message for the one staff account, per alert');
    let tries = 0;
    const failing = modules(t, {flags: {ADMIN_ALERT_EMAILS: true}, publicOrigin: 'https://kids.example.test', emailSender: async () => { tries++; throw new Error('email_delivery_failed'); }});
    failing.alerts.raise({kind: 'voice_rerender', params: {line_id: 'l1'}, dedupeKey: 'a3'});
    assert.deepEqual(await failing.alerts.deliverPending(), {sent: 0, failed: 1, skipped: false});
    assert.ok(tries >= 1); assert.equal(failing.alerts.list().find(a => a.kind === 'voice_rerender').emailStatus, 'failed');
    // an alert older than 24 hours is not sent late
    const late = modules(t, {flags: {ADMIN_ALERT_EMAILS: true}, publicOrigin: 'https://kids.example.test', emailSender: async () => { throw new Error('must not be called'); }});
    late.alerts.raise({kind: 'automation_failed', params: {rule: 'abc'}, dedupeKey: 'a4'});
    late.advance(25 * 3600 * 1000);
    assert.deepEqual(await late.alerts.deliverPending(), {sent: 0, failed: 0, skipped: false});
    assert.equal(late.alerts.list().find(a => a.kind === 'automation_failed').emailStatus, null);
  } finally { await t.stop(); }
});

test('email: two overlapping delivery runs send each alert once (the first claims it), and the scheduler itself does not overlap', async () => {
  let calls = 0, release;
  const gate = new Promise(r => { release = r; });
  const t = await startAdminApp();
  try {
    const m = modules(t, {flags: {ADMIN_ALERT_EMAILS: true}, publicOrigin: 'https://kids.example.test', emailSender: async () => { calls++; await gate; }});
    m.alerts.raise({kind: 'error_spike', engineId: 'E23', params: {errors: 5}, dedupeKey: 'ov1'});
    const first = m.alerts.deliverPending();
    const second = m.alerts.deliverPending();
    release();
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a.sent + b.sent, 1, 'one run sent it, the other found it claimed');
    assert.equal(calls, 1, 'one staff account, one message');
  } finally { await t.stop(); }
  const slow = await startAdminApp({emailSender: async () => { await new Promise(r => setTimeout(r, 150)); }, publicOrigin: 'https://kids.example.test'});
  try {
    slow.flag('ADMIN_ALERT_EMAILS', true);
    const row = id => slow.app.db.prepare("INSERT INTO alerts(id,kind,severity,engine_id,params_json,dedupe_key,created_at) VALUES(?,?,?,?,?,?,?)").run('alert-' + id, 'error_spike', 'warning', 'E23', '{}', 'k' + id, new Date().toISOString());
    row('aaaa1111');
    const [x, y] = await Promise.all([slow.app.runScheduled(), slow.app.runScheduled()]);
    assert.ok([x, y].some(r => r.busy === true), 'the second scheduled run is skipped while the first works');
    assert.equal(slow.app.db.prepare("SELECT email_status FROM alerts WHERE id='alert-aaaa1111'").get().email_status, 'sent');
  } finally { await slow.stop(); }
});

test('the scheduler: threshold alerts and emails only run with their own flags ON', async () => {
  const sent = [];
  const t = await startAdminApp({emailSender: async msg => { sent.push(msg); }, publicOrigin: 'https://kids.example.test'});
  try {
    for (let i = 0; i < 6; i++) t.app.db.prepare("INSERT INTO engine_events(id,engine_id,kind,detail,at) VALUES(?,?,?,?,?)").run(randomUUID(), 'E23', 'error', 'timeout', new Date().toISOString());
    assert.equal((await t.app.runScheduled()).alertsCreated, 0, 'ADMIN_ALERTS_ENABLED is OFF');
    t.flag('ADMIN_ALERTS_ENABLED', true);
    const run = await t.app.runScheduled();
    assert.equal(run.alertsCreated, 1); assert.deepEqual(run.mail, {sent: 0, failed: 0, skipped: true}); assert.equal(sent.length, 0, 'ADMIN_ALERT_EMAILS is OFF');
    t.flag('ADMIN_ALERT_EMAILS', true);
    assert.equal((await t.app.runScheduled()).mail.sent, 1);
    assert.deepEqual(sent.map(x => x.to), ['admin@example.test']);
  } finally { await t.stop(); }
});

test('over HTTP: read with overview.read, acknowledge and thresholds with ADMIN or a top role only', async () => {
  const t = await startAdminApp();
  try {
    const admin = await t.staff('ADMIN'), support = await t.staff('SUPPORT'), moderator = await t.staff('SAFETY_MODERATOR'), finance = await t.staff('FINANCE'), kid = t.mintLearner();
    const m = modules(t);
    const {id} = m.alerts.raise({kind: 'error_spike', engineId: 'E23', params: {errors: 9}, dedupeKey: 'http1'});
    assert.equal((await t.call('/api/admin/alerts')).status, 401);
    assert.equal((await t.call('/api/admin/alerts', {cookie: kid.guardian})).status, 403);
    assert.equal((await t.call('/api/admin/alerts', {cookie: moderator})).status, 403);
    assert.equal((await t.call('/api/admin/alerts', {cookie: finance})).status, 403);
    assert.equal((await t.call('/api/admin/alerts', {cookie: support})).data.alerts.length, 1, 'support can read');
    assert.equal((await t.call('/api/admin/alerts/' + id + '/ack', {method: 'POST', cookie: support, body: {}})).status, 403, 'but not acknowledge');
    assert.equal((await t.call('/api/admin/alerts/thresholds', {method: 'PUT', cookie: support, body: {key: 'error_spike_count', value: 2}})).status, 403);
    assert.equal((await t.call('/api/admin/alerts/thresholds', {cookie: admin})).data.thresholds.error_spike_count.value, 5);
    const put = await t.call('/api/admin/alerts/thresholds', {method: 'PUT', cookie: admin, body: {key: 'error_spike_count', value: 7}});
    assert.equal(put.status, 200); assert.equal(put.data.threshold.value, 7);
    assert.equal((await t.call('/api/admin/alerts/thresholds', {method: 'PUT', cookie: admin, body: {key: 'error_spike_count', value: 0}})).data.error, 'invalid_threshold');
    assert.equal((await t.call('/api/admin/alerts/thresholds', {method: 'PUT', cookie: admin, body: {key: 'nope', value: 1}})).status, 404);
    assert.equal((await t.call('/api/admin/alerts/' + id + '/ack', {method: 'POST', cookie: admin, body: {}, origin: 'https://evil.example'})).status, 403);
    assert.equal((await t.call('/api/admin/alerts/' + id + '/ack', {method: 'POST', cookie: admin, body: {}})).status, 200);
    assert.equal((await t.call('/api/admin/alerts', {cookie: admin})).data.alerts.length, 0);
    assert.equal((await t.call('/api/admin/alerts/' + id + '/ack', {method: 'POST', cookie: admin, body: {}})).status, 404);
  } finally { await t.stop(); }
});
