// VP-3: plans, prepaid periods and payment through MPGS (Bank of Alexandria Hosted Checkout), with a mock gateway. No network, no real money.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {loadMissionCatalog} from '../server/engines/activities/catalog.mjs';
import {readMpgsConfig} from '../server/providers/mpgs.mjs';
import {runPlanReminders} from '../server/routes/billing.mjs';
import {periodEnd, listPlans, missionGate} from '../server/billing/plans.mjs';

import {ORIGIN, ENV, PW, GPW, mockGateway} from './helpers/mock-mpgs.mjs';

async function start({env = ENV} = {}) {
  loadMissionCatalog();
  const gw = mockGateway();
  const sent = [];
  const emailSender = async x => { sent.push(x); };
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: ORIGIN, adminEmail: 'admin@example.test', adminPassword: PW, fetchImpl: gw.fetchImpl, paymentsEnv: env, emailSender});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie, origin = ORIGIN} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' && origin ? {Origin: origin} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: PW}})).cookie;
  const guardian = async email => {
    await call('/api/auth/register', {method: 'POST', body: {email, password: GPW, displayName: 'Parent'}});
    // the email service is on (a receipt needs it), so a parent must be verified; the test marks it done, as the link in the email would
    const at = new Date().toISOString();
    app.db.prepare('UPDATE users SET email_verified_at=?, guardian_approved_at=? WHERE email=?').run(at, at, email);
    const login = await call('/api/auth/login', {method: 'POST', body: {email, password: GPW}});
    return {email, cookie: login.cookie, id: app.db.prepare('SELECT id FROM users WHERE email=?').get(email).id};
  };
  const child = async (g, nickname) => {
    const learner = (await call('/api/guardians/learners', {method: 'POST', cookie: g.cookie, body: {nickname, ageYear: 8}})).data.id;
    const cookie = (await call('/api/guardians/learners/' + learner + '/enter', {method: 'POST', cookie: g.cookie, body: {}})).cookie;
    // entering as a child ends the parent's browser session, so the parent signs in again, as a parent does
    g.cookie = (await call('/api/auth/login', {method: 'POST', body: {email: g.email, password: GPW}})).cookie;
    return {id: learner, cookie};
  };
  const setFlag = (key, on) => app.db.prepare('UPDATE feature_flags SET enabled=? WHERE key=?').run(on ? 1 : 0, key);
  return {app, gw, sent, call, admin, guardian, child, setFlag, stop: () => new Promise(r => app.server.close(() => { app.db.close?.(); r(); }))};
}

const checkout = (t, g, plan = 'CHILD', period = 'MONTH') => t.call('/api/guardian/checkout', {method: 'POST', cookie: g.cookie, body: {plan, period}});
const pay = async (t, g, plan, period) => { const c = await checkout(t, g, plan, period); t.gw.pay(c.data.orderId); return t.call('/api/guardian/orders/' + c.data.orderId + '/confirm', {method: 'POST', cookie: g.cookie, body: {}}); };

test('the three plans exist with the owner prices, and the public list needs no account', async () => {
  const t = await start();
  try {
    const r = await t.call('/api/plans');
    assert.equal(r.status, 200); assert.equal(r.data.paymentsEnabled, false); assert.equal(r.data.currency, 'EGP'); assert.equal(r.data.vatIncluded, true);
    const by = Object.fromEntries(r.data.plans.map(p => [p.id, p]));
    assert.deepEqual([by.FREE.priceMonthMinor, by.FREE.priceYearMinor, by.FREE.levelsOpen, by.FREE.practicePerDay], [0, 0, 1, 10]);
    assert.deepEqual([by.CHILD.priceMonthMinor, by.CHILD.priceYearMinor, by.CHILD.maxChildren], [19900, 199000, 1]);
    assert.deepEqual([by.FAMILY.priceMonthMinor, by.FAMILY.priceYearMinor, by.FAMILY.maxChildren], [29900, 299000, 4]);
    assert.ok(!JSON.stringify(r.data).includes('updated_by'));
  } finally { await t.stop(); }
});

test('with the flag OFF (the default) every family keeps full access and the checkout is closed', async () => {
  const t = await start();
  try {
    const g = await t.guardian('off@example.test'), k = await t.child(g, 'Kid');
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1', {cookie: k.cookie})).status, 200, 'level 2 is open');
    const c = await checkout(t, g);
    assert.equal(c.status, 503); assert.equal(c.data.error, 'payments_not_open');
    assert.equal(t.gw.calls.length, 0, 'the gateway was not called');
    assert.equal((await t.call('/api/config')).data.paymentsEnabled, false);
  } finally { await t.stop(); }
});

test('with the flag ON a free family plays level 1 only; the lock names the plan; a paid period opens everything', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('on@example.test'), k = await t.child(g, 'Kid');
    assert.equal((await t.call('/api/learner/missions/life.L01.s1-learn-1', {cookie: k.cookie})).status, 200, 'level 1 is free');
    for (const path of ['/api/learner/missions/life.L02.s1-learn-1', '/api/learner/missions/life.L02.s1-learn-1/progress']) {
      const locked = await t.call(path, {cookie: k.cookie});
      assert.equal(locked.status, 403, path); assert.equal(locked.data.error, 'plan_required'); assert.equal(locked.data.needs, 'CHILD');
    }
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1/steps/1/answer', {method: 'POST', cookie: k.cookie, body: {response: {optionId: 'a'}}})).status, 403);
    assert.equal((await t.call('/api/hints', {method: 'POST', cookie: k.cookie, body: {mission_id: 'life.L02.s1-learn-1', step: 1}})).status, 403);
    assert.equal((await t.call('/api/trial/missions/life.L01.s1-learn-1')).status, 200, 'the trial is untouched');
    const paid = await pay(t, g, 'CHILD', 'MONTH');
    assert.equal(paid.data.status, 'PAID');
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1', {cookie: k.cookie})).status, 200, 'level 2 opens after a verified payment');
  } finally { await t.stop(); }
});

test('checkout: the order is made on the server with the price from the table; the gateway gets the right amount and the secret stays secret', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('co@example.test');
    const c = await checkout(t, g, 'CHILD', 'YEAR');
    assert.equal(c.status, 200); assert.match(c.data.orderId, /^ORD[0-9a-f]{24}$/);
    assert.match(c.data.payUrl, /^https:\/\/test-gateway\.example\.com\/checkout\/pay\/SESSION\d+\?checkoutVersion=1\.0\.0$/, 'the parent goes to the bank page by navigation');
    assert.deepEqual(Object.keys(c.data).sort(), ['orderId', 'payUrl'], 'nothing else leaves the server');
    const call = t.gw.calls.find(x => x.path.endsWith('/session'));
    assert.equal(call.host, 'test-gateway.example.com'); assert.match(call.path, /\/api\/rest\/version\/100\/merchant\/TESTUSAM\/session$/);
    assert.equal(call.body.order.amount, '1990.00'); assert.equal(call.body.order.currency, 'EGP'); assert.equal(call.body.apiOperation, 'INITIATE_CHECKOUT');
    assert.equal(call.body.interaction.returnUrl, ORIGIN + '/guardian/payments/return?order=' + c.data.orderId);
    const everything = JSON.stringify([c.data, t.app.db.prepare('SELECT * FROM orders').all(), (await t.call('/api/guardian/billing', {cookie: g.cookie})).data]);
    assert.ok(!everything.includes(ENV.MPGS_API_PASSWORD), 'the password is nowhere in what a parent can read or in the order rows');
    assert.ok(!JSON.stringify(t.app.db.prepare('SELECT * FROM audit').all()).includes(ENV.MPGS_API_PASSWORD), 'nor in the audit log');
    // the browser cannot choose a price or a plan that does not exist
    for (const body of [{plan: 'FREE', period: 'MONTH'}, {plan: 'GOLD', period: 'MONTH'}, {plan: 'CHILD', period: 'WEEK'}, {plan: '__proto__', period: 'MONTH'}, {}]) {
      assert.equal((await t.call('/api/guardian/checkout', {method: 'POST', cookie: g.cookie, body})).status, 400, JSON.stringify(body));
    }
    assert.equal((await t.call('/api/guardian/checkout', {method: 'POST', cookie: g.cookie, body: {plan: 'CHILD', period: 'MONTH', amount: 1}})).status, 200);
    assert.equal(t.gw.calls.filter(x => x.path.endsWith('/session')).at(-1).body.order.amount, '199.00', 'a price sent by the browser is ignored');
  } finally { await t.stop(); }
});

test('the redirect alone grants nothing; only a capture confirmed by the gateway (same amount) opens the period, once', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('cf@example.test'), other = await t.guardian('cf-other@example.test');
    const c = await checkout(t, g, 'FAMILY', 'MONTH');
    const url = '/api/guardian/orders/' + c.data.orderId + '/confirm';
    const early = await t.call(url, {method: 'POST', cookie: g.cookie, body: {resultIndicator: 'anything'}});
    assert.equal(early.data.status, 'CREATED'); assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 0, 'a claim from the browser opens nothing');
    assert.equal((await t.call(url, {method: 'POST', cookie: other.cookie, body: {}})).status, 404, 'another parent cannot see or confirm the order');
    t.gw.pay(c.data.orderId);
    const paid = await t.call(url, {method: 'POST', cookie: g.cookie, body: {}});
    assert.equal(paid.data.status, 'PAID');
    const again = await t.call(url, {method: 'POST', cookie: g.cookie, body: {}});
    assert.equal(again.data.status, 'PAID'); assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 1, 'confirming twice does not grant twice');
    const grant = t.app.db.prepare('SELECT * FROM plan_grants').get();
    assert.equal(grant.plan_id, 'FAMILY'); assert.ok(new Date(grant.ends_at) - new Date(grant.starts_at) >= 28 * 86400000);
    assert.equal(t.sent.filter(m => m.noticeKind === 'payment_receipt').length, 1, 'one receipt email');
    const billing = (await t.call('/api/guardian/billing', {cookie: g.cookie})).data;
    assert.equal(billing.entitlement.planId, 'FAMILY'); assert.equal(billing.orders[0].status, 'PAID');
    // a capture of the wrong amount never grants
    t.gw.setWrongAmount(true);
    const c2 = await checkout(t, other, 'CHILD', 'MONTH'); t.gw.pay(c2.data.orderId);
    const bad = await t.call('/api/guardian/orders/' + c2.data.orderId + '/confirm', {method: 'POST', cookie: other.cookie, body: {}});
    assert.equal(bad.data.status, 'FAILED'); assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants WHERE guardian_id=?').get(other.id).n, 0);
  } finally { await t.stop(); }
});

test('a second period of the same plan starts where the first ends; month arithmetic ends on the last day', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('st@example.test');
    await pay(t, g, 'CHILD', 'MONTH'); await pay(t, g, 'CHILD', 'MONTH');
    const rows = t.app.db.prepare('SELECT starts_at, ends_at FROM plan_grants ORDER BY starts_at').all();
    assert.equal(rows.length, 2); assert.equal(rows[1].starts_at, rows[0].ends_at, 'nothing paid is lost');
    assert.equal(periodEnd(new Date('2027-01-31T10:00:00Z'), 'MONTH').toISOString(), '2027-02-28T10:00:00.000Z');
    assert.equal(periodEnd(new Date('2028-01-31T10:00:00Z'), 'MONTH').toISOString(), '2028-02-29T10:00:00.000Z');
    assert.equal(periodEnd(new Date('2028-02-29T10:00:00Z'), 'YEAR').toISOString(), '2029-02-28T10:00:00.000Z');
  } finally { await t.stop(); }
});

test('the plan must fit the family: 2 children cannot buy the 1-child plan', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('kids@example.test');
    await t.child(g, 'One'); await t.child(g, 'Two');
    const r = await checkout(t, g, 'CHILD', 'MONTH');
    assert.equal(r.status, 409); assert.equal(r.data.error, 'too_many_children');
    assert.equal((await checkout(t, g, 'FAMILY', 'MONTH')).status, 200);
  } finally { await t.stop(); }
});

test('who may call what: no sign-in, a child, a wrong origin and a gateway outage are all refused calmly', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('neg@example.test'), k = await t.child(g, 'Kid');
    for (const [method, path] of [['GET', '/api/guardian/billing'], ['POST', '/api/guardian/checkout'], ['POST', '/api/guardian/orders/ORD000000000000000000000000/confirm'], ['GET', '/api/admin/plans'], ['PUT', '/api/admin/plans/CHILD'], ['GET', '/api/admin/finance/orders'], ['POST', '/api/admin/orders/ORD000000000000000000000000/refund']]) {
      assert.equal((await t.call(path, {method, body: method === 'GET' ? undefined : {}})).status, 401, 'no sign-in: ' + path);
      assert.equal((await t.call(path, {method, cookie: k.cookie, body: method === 'GET' ? undefined : {}})).status, 403, 'a child: ' + path);
      if (path.startsWith('/api/admin')) assert.equal((await t.call(path, {method, cookie: g.cookie, body: method === 'GET' ? undefined : {}})).status, 403, 'a parent: ' + path);
    }
    assert.equal((await t.call('/api/guardian/checkout', {method: 'POST', cookie: g.cookie, body: {plan: 'CHILD', period: 'MONTH'}, origin: 'https://evil.example'})).status, 403);
    assert.equal((await t.call('/api/guardian/orders/not-an-order/confirm', {method: 'POST', cookie: g.cookie, body: {}})).status, 404);
    t.gw.setDown(true);
    const down = await checkout(t, g);
    assert.equal(down.status, 502); assert.equal(down.data.error, 'gateway_unavailable');
    assert.equal(t.app.db.prepare("SELECT status FROM orders").get().status, 'FAILED');
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 0);
  } finally { await t.stop(); }
});

test('with no gateway settings the checkout stays closed even when the flag is ON', async () => {
  const t = await start({env: {}});
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('nogw@example.test');
    assert.equal((await checkout(t, g)).status, 503);
    assert.equal((await t.call('/api/guardian/billing', {cookie: g.cookie})).data.checkoutOpen, false);
  } finally { await t.stop(); }
});

test('the admin changes prices in the table (checked, audited), and the new price is what the gateway is asked for', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('price@example.test');
    assert.equal((await t.call('/api/admin/plans', {cookie: t.admin})).data.plans.length, 3);
    const put = (id, body) => t.call('/api/admin/plans/' + id, {method: 'PUT', cookie: t.admin, body});
    assert.equal((await put('CHILD', {priceMonthMinor: 24900})).status, 200);
    await checkout(t, g, 'CHILD', 'MONTH');
    assert.equal(t.gw.calls.filter(x => x.path.endsWith('/session')).at(-1).body.order.amount, '249.00');
    for (const body of [{priceMonthMinor: -1}, {priceMonthMinor: 1.5}, {priceMonthMinor: '199'}, {priceYearMinor: 99999999999}, {maxChildren: 0}, {active: 'yes'}, {priceMonthMinor: 0}]) assert.equal((await put('CHILD', body)).status, 400, JSON.stringify(body));
    assert.equal((await put('FREE', {priceMonthMinor: 100})).status, 400); assert.equal((await put('FREE', {active: false})).status, 400);
    assert.equal((await put('NOPE', {})).status, 404); assert.equal((await put('__proto__', {})).status, 404);
    assert.ok(t.app.db.prepare("SELECT COUNT(*) n FROM audit WHERE action='PLAN_UPDATED'").get().n >= 1);
    assert.equal(listPlans(t.app.db).find(p => p.id === 'CHILD').priceMonthMinor, 24900);
  } finally { await t.stop(); }
});

test('a refund is admin only, needs a reason, goes to the gateway once, and closes the period', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('rf@example.test'), k = await t.child(g, 'Kid');
    const paid = await checkout(t, g, 'CHILD', 'MONTH'); t.gw.pay(paid.data.orderId);
    await t.call('/api/guardian/orders/' + paid.data.orderId + '/confirm', {method: 'POST', cookie: g.cookie, body: {}});
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1', {cookie: k.cookie})).status, 200);
    const url = '/api/admin/orders/' + paid.data.orderId + '/refund';
    assert.equal((await t.call(url, {method: 'POST', cookie: t.admin, body: {}})).status, 400, 'a reason is required');
    assert.equal((await t.call(url, {method: 'POST', cookie: g.cookie, body: {reason: 'please'}})).status, 403, 'a parent cannot refund');
    assert.equal((await t.call(url, {method: 'POST', cookie: t.admin, body: {reason: 'asked by the parent'}})).data.status, 'REFUNDED');
    const rcall = t.gw.calls.find(x => x.method === 'PUT');
    assert.equal(rcall.body.apiOperation, 'REFUND'); assert.equal(rcall.body.transaction.targetTransactionId, 'TXN-' + paid.data.orderId); assert.equal(rcall.body.transaction.amount, '199.00');
    assert.equal((await t.call(url, {method: 'POST', cookie: t.admin, body: {reason: 'again'}})).status, 409, 'not twice');
    assert.equal(t.gw.calls.filter(x => x.method === 'PUT').length, 1);
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1', {cookie: k.cookie})).status, 403, 'access ends with the refund');
    // a gateway that refuses leaves the order paid
    const second = await checkout(t, g, 'CHILD', 'MONTH'); t.gw.pay(second.data.orderId);
    await t.call('/api/guardian/orders/' + second.data.orderId + '/confirm', {method: 'POST', cookie: g.cookie, body: {}});
    t.gw.setDown(true);
    assert.equal((await t.call('/api/admin/orders/' + second.data.orderId + '/refund', {method: 'POST', cookie: t.admin, body: {reason: 'try'}})).status, 502);
    assert.equal(t.app.db.prepare('SELECT status FROM orders WHERE id=?').get(second.data.orderId).status, 'PAID');
    assert.ok((await t.call('/api/admin/finance/orders', {cookie: t.admin})).data.orders.length >= 2);
  } finally { await t.stop(); }
});

test('reminders: one email 7 days before and one 1 day before the end, never twice, none when the next period is already paid; no auto-renew', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('rem@example.test');
    await pay(t, g, 'CHILD', 'MONTH');
    const grant = t.app.db.prepare('SELECT * FROM plan_grants').get();
    const mail = async (guardianId, kind) => { t.sent.push({to: guardianId, noticeKind: kind}); };
    const day = 86400000, end = new Date(grant.ends_at).getTime();
    t.sent.length = 0;
    assert.equal(await runPlanReminders({db: t.app.db, mail, now: new Date(end - 20 * day)}), 0, 'too early');
    assert.equal(await runPlanReminders({db: t.app.db, mail, now: new Date(end - 6.5 * day)}), 1);
    assert.equal(await runPlanReminders({db: t.app.db, mail, now: new Date(end - 6 * day)}), 0, 'not twice');
    assert.equal(await runPlanReminders({db: t.app.db, mail, now: new Date(end - 0.5 * day)}), 1);
    assert.equal(await runPlanReminders({db: t.app.db, mail, now: new Date(end - 0.4 * day)}), 0);
    assert.deepEqual(t.sent.map(m => m.noticeKind), ['plan_ending_7', 'plan_ending_1']);
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM orders').get().n, 1, 'nothing was charged again');
    // a family that already paid for the next period gets no reminder
    const g2 = await t.guardian('rem2@example.test'); await pay(t, g2, 'CHILD', 'MONTH'); await pay(t, g2, 'CHILD', 'MONTH');
    t.sent.length = 0;
    const first = t.app.db.prepare('SELECT * FROM plan_grants WHERE guardian_id=? ORDER BY starts_at').get(g2.id);
    await runPlanReminders({db: t.app.db, mail, now: new Date(new Date(first.ends_at).getTime() - 0.5 * day)});
    assert.equal(t.sent.filter(m => m.to === g2.id).length, 0);
    // a failed email is tried again at the next tick
    const g3 = await t.guardian('rem3@example.test'); await pay(t, g3, 'CHILD', 'MONTH');
    const grant3 = t.app.db.prepare('SELECT * FROM plan_grants WHERE guardian_id=?').get(g3.id);
    const at = new Date(new Date(grant3.ends_at).getTime() - 0.5 * day);
    assert.equal(await runPlanReminders({db: t.app.db, mail: async () => { throw new Error('email_disabled'); }, now: at}), 0);
    assert.equal(await runPlanReminders({db: t.app.db, mail, now: at}), 1);
  } finally { await t.stop(); }
});

test('the gateway settings are checked: a bad host or a missing password is named, a good set is read, other providers are ignored', () => {
  assert.equal(readMpgsConfig({}), null); assert.equal(readMpgsConfig({PAYMENTS_PROVIDER: 'paymob'}), null);
  assert.deepEqual(Object.keys(readMpgsConfig(ENV)).sort(), ['host', 'merchantId', 'password', 'version']);
  for (const bad of [{MPGS_GATEWAY_HOST: 'https://gw.example.com'}, {MPGS_GATEWAY_HOST: 'gw.example.com/path'}, {MPGS_GATEWAY_HOST: 'localhost'}, {MPGS_API_PASSWORD: ''}, {MPGS_MERCHANT_ID: ''}, {MPGS_API_VERSION: 'latest'}]) {
    const r = readMpgsConfig({...ENV, ...bad});
    assert.ok(r.error, JSON.stringify(bad)); assert.ok(!r.error.includes(ENV.MPGS_API_PASSWORD), 'the error never holds the password');
  }
});

test('missionGate: no limit when payments are off, level 1 only for free, and an odd level is refused', async () => {
  const t = await start();
  try {
    const g = await t.guardian('gate@example.test'), k = await t.child(g, 'Kid');
    assert.deepEqual(missionGate(t.app.db, k.id, 5, {paymentsEnabled: false}), {ok: true});
    assert.deepEqual(missionGate(t.app.db, k.id, 1, {paymentsEnabled: true}), {ok: true});
    assert.deepEqual(missionGate(t.app.db, k.id, 2, {paymentsEnabled: true}), {ok: false, needs: 'CHILD'});
    assert.equal(missionGate(t.app.db, k.id, undefined, {paymentsEnabled: true}).ok, true, 'a mission without a level is not locked by level');
  } finally { await t.stop(); }
});

test('a parent who paid but never came back from the bank page still gets the plan when the payments page opens; old waiting orders are left alone', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('lost@example.test');
    const c = await checkout(t, g, 'CHILD', 'MONTH');
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 0);
    t.gw.pay(c.data.orderId);   // the bank captured; the parent closed the tab and never reached our return page
    const page = await t.call('/api/guardian/billing', {cookie: g.cookie});
    assert.equal(page.data.entitlement.planId, 'CHILD'); assert.equal(page.data.orders[0].status, 'PAID');
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 1);
    await t.call('/api/guardian/billing', {cookie: g.cookie});
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 1, 'opening the page again grants nothing more');
    // an order older than 2 days is no longer asked about on its own
    const old = await checkout(t, g, 'FAMILY', 'MONTH'); t.gw.pay(old.data.orderId);
    t.app.db.prepare('UPDATE orders SET created_at=? WHERE id=?').run(new Date(Date.now() - 3 * 86400000).toISOString(), old.data.orderId);
    await t.call('/api/guardian/billing', {cookie: g.cookie});
    assert.equal(t.app.db.prepare('SELECT status FROM orders WHERE id=?').get(old.data.orderId).status, 'CREATED');
    // the gateway being down does not break the page
    t.gw.setDown(true);
    assert.equal((await t.call('/api/guardian/billing', {cookie: g.cookie})).status, 200);
  } finally { await t.stop(); }
});
