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
  const stepUp = async cookie => (await call('/api/admin/security/step-up', {method: 'POST', cookie, body: {password: PW}})).status;
  return {app, gw, sent, call, admin, stepUp, guardian, child, setFlag, stop: () => new Promise(r => app.server.close(() => { app.db.close?.(); r(); }))};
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
    assert.equal(bad.data.status, 'REVIEW'); assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants WHERE guardian_id=?').get(other.id).n, 0);
    assert.equal(t.app.db.prepare('SELECT captured_minor c FROM orders WHERE id=?').get(c2.data.orderId).c, 100, 'what the bank really took is kept for the owner');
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
    assert.equal(t.app.db.prepare("SELECT status FROM orders").get().status, 'CANCELED', 'no session was made, so nothing can be paid on it');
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
    assert.equal((await t.call('/api/admin/plans', {cookie: t.admin})).data.plans.length, 6);
    const put = (id, body) => t.call('/api/admin/plans/' + id, {method: 'PUT', cookie: t.admin, body});
    assert.equal((await put('CHILD', {priceMonthMinor: 24900})).status, 403, 'a price change needs a fresh step-up even with the flag off');
    assert.equal(await t.stepUp(t.admin), 200);
    assert.equal((await put('CHILD', {priceMonthMinor: 24900})).status, 200);
    await checkout(t, g, 'CHILD', 'MONTH');
    assert.equal(t.gw.calls.filter(x => x.path.endsWith('/session')).at(-1).body.order.amount, '249.00');
    for (const body of [{priceMonthMinor: -1}, {priceMonthMinor: 1.5}, {priceMonthMinor: '199'}, {priceMonthMinor: null}, {priceYearMinor: 99999999999}, {maxChildren: 0}, {active: 'yes'}, {priceMonthMinor: 0}]) assert.equal((await put('CHILD', body)).status, 400, JSON.stringify(body));
    assert.equal((await put('FREE', {priceMonthMinor: 100})).status, 400); assert.equal((await put('FREE', {active: false})).status, 400);
    assert.equal((await put('NOPE', {})).status, 404); assert.equal((await put('__proto__', {})).status, 404);
    assert.ok(t.app.db.prepare("SELECT COUNT(*) n FROM audit WHERE action='PLAN_UPDATED'").get().n >= 1);
    assert.equal(listPlans(t.app.db).find(p => p.id === 'CHILD').priceMonthMinor, 24900);
  } finally { await t.stop(); }
});

test('a refund is admin only with a fresh step-up, needs a reason, is claimed first, and survives a bank that times out or refuses', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('rf@example.test'), k = await t.child(g, 'Kid');
    const first = async () => { const c = await checkout(t, g, 'CHILD', 'MONTH'); t.gw.pay(c.data.orderId); await t.call('/api/guardian/orders/' + c.data.orderId + '/confirm', {method: 'POST', cookie: g.cookie, body: {}}); return c.data.orderId; };
    const id1 = await first();
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1', {cookie: k.cookie})).status, 200);
    const url = id => '/api/admin/orders/' + id + '/refund';
    const post = (id, body, cookie = t.admin) => t.call(url(id), {method: 'POST', cookie, body});
    assert.equal((await post(id1, {reason: 'asked by the parent'})).status, 403, 'no step-up yet: refused even with the flag off');
    assert.equal(await t.stepUp(t.admin), 200);
    assert.equal((await post(id1, {})).status, 400, 'a reason is required');
    assert.equal((await post(id1, {reason: 'please'}, g.cookie)).status, 403, 'a parent cannot refund');
    assert.equal((await post(id1, {reason: 'asked by the parent'})).data.status, 'REFUNDED');
    const rcall = t.gw.calls.find(x => x.method === 'PUT');
    assert.equal(rcall.body.apiOperation, 'REFUND'); assert.equal(rcall.body.transaction.targetTransactionId, 'TXN-' + id1); assert.equal(rcall.body.transaction.amount, '199.00');
    assert.equal((await post(id1, {reason: 'again'})).status, 409, 'not twice');
    assert.equal(t.gw.calls.filter(x => x.method === 'PUT').length, 1);
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1', {cookie: k.cookie})).status, 403, 'access ends with the refund');
    assert.match(t.app.db.prepare('SELECT refund_txn_id r FROM orders WHERE id=?').get(id1).r, new RegExp('^refund-' + id1 + '-[0-9a-f]{8}$'));

    // the bank refuses clearly: everything goes back, the family keeps the plan
    const id2 = await first(); t.gw.setRefuse(true);
    assert.equal((await post(id2, {reason: 'try'})).status, 502);
    assert.equal(t.app.db.prepare('SELECT status FROM orders WHERE id=?').get(id2).status, 'PAID');
    assert.equal(t.app.db.prepare("SELECT status FROM plan_grants WHERE order_id=?").get(id2).status, 'ACTIVE');
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1', {cookie: k.cookie})).status, 200);
    t.gw.setRefuse(false);
    assert.equal(t.app.db.prepare('SELECT refund_txn_id r FROM orders WHERE id=?').get(id2).r, null, 'a refused refund id is forgotten: the gateway keeps it, so the next try needs a new one');

    // the bank did the refund but the answer never arrived: the order waits as REFUND_PENDING and access stays closed; the retry asks the bank first and does not refund twice
    t.gw.setFailAfterRefund(true);
    const unsure = await post(id2, {reason: 'timeout case'});
    assert.equal(unsure.status, 202); assert.equal(unsure.data.status, 'REFUND_PENDING');
    assert.equal(t.app.db.prepare("SELECT status FROM plan_grants WHERE order_id=?").get(id2).status, 'REFUNDED', 'the period is closed while the refund is not sure');
    t.gw.setFailAfterRefund(false);
    const puts = t.gw.calls.filter(x => x.method === 'PUT').length;
    t.app.db.prepare('UPDATE orders SET updated_at=? WHERE id=?').run(new Date(Date.now() - 120000).toISOString(), id2);   // the first answer is old enough that the retry may go
    const retry = await post(id2, {reason: 'timeout case'});
    assert.equal(retry.status, 200); assert.equal(retry.data.status, 'REFUNDED');
    assert.equal(t.gw.calls.filter(x => x.method === 'PUT').length, puts, 'the bank had already refunded: no second refund call');

    // money captured for another amount: no plan, REVIEW, and the owner refunds what was really taken
    t.gw.setWrongAmount(true);
    const c3 = await checkout(t, g, 'CHILD', 'MONTH'); t.gw.pay(c3.data.orderId);
    assert.equal((await t.call('/api/guardian/orders/' + c3.data.orderId + '/confirm', {method: 'POST', cookie: g.cookie, body: {}})).data.status, 'REVIEW');
    assert.equal((await post(c3.data.orderId, {reason: 'wrong amount taken'})).data.status, 'REFUNDED');
    assert.equal(t.gw.calls.filter(x => x.method === 'PUT').at(-1).body.transaction.amount, '1.00', 'only what was captured goes back');
    assert.ok((await t.call('/api/admin/finance/orders', {cookie: t.admin})).data.orders.length >= 3);
  } finally { await t.stop(); }
});

test('two refunds at the same moment refund once and never put the order back; failed attempts do not starve the scheduled pass; a refund in flight is closed by the pass', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('race@example.test'), k = await t.child(g, 'Kid');
    const c = await checkout(t, g, 'CHILD', 'MONTH'); t.gw.pay(c.data.orderId);
    await t.call('/api/guardian/orders/' + c.data.orderId + '/confirm', {method: 'POST', cookie: g.cookie, body: {}});
    assert.equal(await t.stepUp(t.admin), 200);
    const refund = () => t.call('/api/admin/orders/' + c.data.orderId + '/refund', {method: 'POST', cookie: t.admin, body: {reason: 'double click'}});
    const both = await Promise.all([refund(), refund()]);
    assert.equal(both.filter(r => r.status === 200).length, 1, JSON.stringify(both.map(r => [r.status, r.data])));
    assert.ok(both.every(r => [200, 409].includes(r.status)));
    assert.equal(t.app.db.prepare('SELECT status FROM orders WHERE id=?').get(c.data.orderId).status, 'REFUNDED', 'a second call never flips the order back to PAID');
    assert.equal(t.app.db.prepare('SELECT status FROM plan_grants WHERE order_id=?').get(c.data.orderId).status, 'REFUNDED');
    assert.equal(t.gw.calls.filter(x => x.method === 'PUT').length, 1);
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1', {cookie: k.cookie})).status, 403);

    // twenty failed attempts do not keep a paid order from being asked about
    const old = new Date(Date.now() - 600000).toISOString();
    for (let i = 0; i < 25; i++) {
      t.app.db.prepare("INSERT INTO orders(id,guardian_id,plan_id,period,amount_minor,currency,status,provider,gateway_session_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
        .run('ORD' + String(i).padStart(24, '0'), g.id, 'CHILD', 'MONTH', 19900, 'EGP', 'FAILED', 'mpgs', 'SESSION-OLD-' + i, old, old);
    }
    const paid = await checkout(t, g, 'FAMILY', 'MONTH'); t.gw.pay(paid.data.orderId);
    t.app.db.prepare('UPDATE orders SET updated_at=? WHERE id=?').run(new Date(Date.now() - 120000).toISOString(), paid.data.orderId);
    let passes = 0;
    while (t.app.db.prepare('SELECT status FROM orders WHERE id=?').get(paid.data.orderId).status !== 'PAID' && passes < 5) { await t.app.settler.reconcile(); passes++; }
    assert.ok(passes <= 2, 'the paid order is settled in the first passes, not after every failed one (passes: ' + passes + ')');

    // a refund whose answer was lost is closed by the scheduled pass once the bank shows it as refunded
    t.gw.setFailAfterRefund(true);
    const unsure = await t.call('/api/admin/orders/' + paid.data.orderId + '/refund', {method: 'POST', cookie: t.admin, body: {reason: 'lost answer'}});
    assert.equal(unsure.data.status, 'REFUND_PENDING');
    const again = await t.call('/api/admin/orders/' + paid.data.orderId + '/refund', {method: 'POST', cookie: t.admin, body: {reason: 'lost answer'}});
    assert.equal(again.status, 409); assert.equal(again.data.error, 'refund_in_progress', 'a retry while the first is fresh does not call the bank');
    t.app.db.prepare('UPDATE orders SET updated_at=? WHERE id=?').run(new Date(Date.now() - 300000).toISOString(), paid.data.orderId);
    await t.app.settler.reconcile();
    assert.equal(t.app.db.prepare('SELECT status FROM orders WHERE id=?').get(paid.data.orderId).status, 'REFUNDED');
  } finally { await t.stop(); }
});

test('a failed bank attempt can still be paid on the same session; the same plan and period reopens the same order; the scheduled pass settles a parent who never came back', async () => {
  const t = await start();
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('retry@example.test');
    const c = await checkout(t, g, 'CHILD', 'MONTH');
    const again = await checkout(t, g, 'CHILD', 'MONTH');
    assert.equal(again.data.orderId, c.data.orderId, 'a double click does not make a second order'); assert.equal(again.data.payUrl, c.data.payUrl);
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM orders').get().n, 1);
    assert.notEqual((await checkout(t, g, 'FAMILY', 'MONTH')).data.orderId, c.data.orderId, 'another plan is another order');
    t.gw.fail(c.data.orderId);
    const url = '/api/guardian/orders/' + c.data.orderId + '/confirm';
    assert.equal((await t.call(url, {method: 'POST', cookie: g.cookie, body: {}})).data.status, 'FAILED');
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 0);
    t.gw.pay(c.data.orderId);   // the parent tried the card again on the same bank session and it went through
    assert.equal((await t.call(url, {method: 'POST', cookie: g.cookie, body: {}})).data.status, 'PAID');
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 1);
    // the scheduled pass: paid at the bank, parent never returned, nobody opened the page
    const lost = await checkout(t, g, 'FAMILY', 'YEAR'); t.gw.pay(lost.data.orderId);
    t.app.db.prepare('UPDATE orders SET updated_at=? WHERE id=?').run(new Date(Date.now() - 120000).toISOString(), lost.data.orderId);
    assert.equal(await t.app.settler.reconcile(), 1);
    assert.equal(t.app.db.prepare('SELECT status FROM orders WHERE id=?').get(lost.data.orderId).status, 'PAID');
    // two confirms at the same moment grant once
    const racy = await checkout(t, g, 'FAMILY', 'MONTH'); t.gw.pay(racy.data.orderId);
    const rurl = '/api/guardian/orders/' + racy.data.orderId + '/confirm';
    const both = await Promise.all([t.call(rurl, {method: 'POST', cookie: g.cookie, body: {}}), t.call(rurl, {method: 'POST', cookie: g.cookie, body: {}})]);
    assert.deepEqual(both.map(x => x.data.status), ['PAID', 'PAID']);
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants WHERE order_id=?').get(racy.data.orderId).n, 1);
  } finally { await t.stop(); }
});

test('payments are open only with the flag AND the gateway; older missions are gated by level too; a staff role below the top cannot change prices', async () => {
  const t = await start({env: {}});
  try {
    t.setFlag('PAYMENTS_ENABLED', true);
    const g = await t.guardian('open@example.test'), k = await t.child(g, 'Kid');
    assert.equal((await t.call('/api/plans')).data.paymentsEnabled, false, 'the flag is ON but there is no gateway: payments are not open');
    assert.equal((await t.call('/api/config')).data.paymentsEnabled, false);
    assert.equal((await t.call('/api/learner/missions/life.L02.s1-learn-1', {cookie: k.cookie})).status, 200, 'so no child is locked out');
  } finally { await t.stop(); }
  const u = await start();
  try {
    u.setFlag('PAYMENTS_ENABLED', true);
    const g = await u.guardian('legacy@example.test'), k = await u.child(g, 'Kid');
    assert.equal((await u.call('/api/config')).data.paymentsEnabled, true);
    // an older mission of level 2 (data.js) cannot be started, answered or hinted by a free family; level 1 can
    const level2 = (await import('../src/data.js')).missions.find(m => m.level === 2), level1 = (await import('../src/data.js')).missions.find(m => m.level === 1);
    const start1 = id => u.call('/api/learning-sessions', {method: 'POST', cookie: k.cookie, body: {mode: 'MISSION', missionId: id}});
    assert.equal((await start1(level2.id)).status, 403); assert.equal((await start1(level2.id)).data.error, 'plan_required');
    assert.equal((await start1(level1.id)).status, 200);
    assert.equal((await u.call('/api/attempts', {method: 'POST', cookie: k.cookie, body: {missionId: level2.id, answers: []}})).status, 403);
    // a staff role below the top never changes a price or refunds, with or without step-up
    u.app.db.prepare("INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES((SELECT id FROM users WHERE email='admin@example.test'),'ADMIN','x','x')").run();
    assert.equal(await u.stepUp(u.admin), 200);
    assert.equal((await u.call('/api/admin/plans/CHILD', {method: 'PUT', cookie: u.admin, body: {priceMonthMinor: 20000}})).status, 403);
    assert.equal((await u.call('/api/admin/orders/ORD000000000000000000000000/refund', {method: 'POST', cookie: u.admin, body: {reason: 'no'}})).status, 403);
  } finally { await u.stop(); }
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
    assert.equal(missionGate(t.app.db, k.id, undefined, {paymentsEnabled: true}).ok, false, 'a mission without a level is locked (fail closed)');
    assert.equal(missionGate(t.app.db, k.id, '1', {paymentsEnabled: true}).ok, false, 'a level that is not a whole number is locked');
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
    t.app.db.prepare('UPDATE orders SET updated_at=? WHERE id=?').run(new Date(Date.now() - 60000).toISOString(), c.data.orderId);   // an order asked about in the last 20 seconds is left alone
    const page = await t.call('/api/guardian/billing', {cookie: g.cookie});
    assert.equal(page.data.entitlement.planId, 'CHILD'); assert.equal(page.data.orders[0].status, 'PAID');
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 1);
    await t.call('/api/guardian/billing', {cookie: g.cookie});
    assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n, 1, 'opening the page again grants nothing more');
    // an order older than 2 days is no longer asked about on its own
    const old = await checkout(t, g, 'FAMILY', 'MONTH'); t.gw.pay(old.data.orderId);
    t.app.db.prepare('UPDATE orders SET created_at=?, updated_at=? WHERE id=?').run(new Date(Date.now() - 3 * 86400000).toISOString(), new Date(Date.now() - 3 * 86400000).toISOString(), old.data.orderId);
    await t.call('/api/guardian/billing', {cookie: g.cookie});
    assert.equal(t.app.db.prepare('SELECT status FROM orders WHERE id=?').get(old.data.orderId).status, 'CREATED');
    // the gateway being down does not break the page
    t.gw.setDown(true);
    assert.equal((await t.call('/api/guardian/billing', {cookie: g.cookie})).status, 200);
  } finally { await t.stop(); }
});

test('a paid plan covers a number of children (Child 1, Family 4); the free level and payments-off have no child limit', async () => {
  const t = await start();
  try {
    const add = (g, name) => t.call('/api/guardians/learners', {method: 'POST', cookie: g.cookie, body: {nickname: name, ageYear: 8}});
    const off = await t.guardian('limit-off@example.test');
    for (const n of ['Kid Aa', 'Kid Bb', 'Kid Cc']) assert.equal((await add(off, n)).status, 201, 'payments off: no limit');
    t.setFlag('PAYMENTS_ENABLED', true);
    assert.equal((await add(off, 'Kid Dd')).status, 201, 'free level: no child limit of its own');
    const g = await t.guardian('limit-paid@example.test');
    assert.equal((await add(g, 'Kid One')).status, 201);
    await pay(t, g, 'CHILD', 'MONTH');
    const second = await add(g, 'Kid Two');
    assert.equal(second.status, 403); assert.equal(second.data.error, 'plan_child_limit'); assert.equal(second.data.needs, 'FAMILY');
    await pay(t, g, 'FAMILY', 'MONTH');
    for (const n of ['Kid Two', 'Kid Three', 'Kid Four']) assert.equal((await add(g, n)).status, 201, n);
    assert.equal((await add(g, 'Kid Five')).status, 403, 'the Family plan covers 4');
  } finally { await t.stop(); }
});

test('migration 30: rollback works while there are no orders and refuses once money records exist', async () => {
  const {runMigrations, rollbackMigration} = await import('../server/migrate.mjs');
  const t = await start();
  try {
    const db = t.app.db;
    assert.equal(db.prepare('SELECT COUNT(*) n FROM plans').get().n, 6);
    assert.equal(rollbackMigration(db, 30), true);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('plans','orders','plan_grants')").get().n, 0);
    runMigrations(db);
    const g = await t.guardian('rollback@example.test');
    const at = new Date().toISOString();
    db.prepare("INSERT INTO orders(id,guardian_id,plan_id,period,amount_minor,currency,status,provider,created_at,updated_at) VALUES('ORD000000000000000000000001',?,'CHILD','MONTH',19900,'EGP','PAID','mpgs',?,?)").run(g.id, at, at);
    assert.throws(() => rollbackMigration(db, 30), /orders_exist_rollback_refused/);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 1, 'the order is still there');
  } finally { await t.stop(); }
});
