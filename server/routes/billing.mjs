// VP-3: plans, checkout and the parent's payments page. The payment flag PAYMENTS_ENABLED is OFF until the owner turns it on; until then every
// family keeps full access and the checkout answers 503 payments_not_open. "Open" means the flag is ON and the gateway settings and PUBLIC_ORIGIN are there.
//   GET  /api/plans                          public: the active plans and whether payments are open
//   GET  /api/guardian/billing               the parent's plan, period end and orders (waiting orders are checked with the gateway first)
//   POST /api/guardian/checkout              {plan, period} -> opens (or reopens) a hosted checkout session for one order
//   POST /api/guardian/orders/:id/confirm    asks the gateway server to server; only a verified capture of the same amount opens the period (idempotent)
//   GET  /api/admin/plans                    every plan (permission prices.write)
//   PUT  /api/admin/plans/:id                change prices and limits (prices.write: top roles, always with a fresh step-up)
//   GET  /api/admin/finance/orders           recent orders (finance.read)
//   POST /api/admin/orders/:id/refund        refund of a paid order, or of money that was captured for another amount (prices.write, fresh step-up)
import {listPlans, getPlan, priceFor, PERIODS, grantPeriod, entitlementOf} from '../billing/plans.mjs';
import {GatewayError} from '../providers/mpgs.mjs';

const MAX_MINOR = 10_000_000;          // 100,000 EGP in piasters: a guard against a typo, not a business rule
const ORDER_ID = /^ORD[0-9a-f]{24}$/;
const REUSE_MS = 30 * 60 * 1000;       // a checkout for the same plan and period within this time reopens the same bank session (no pile of orders)
const PAGE_SETTLE_DAYS = 2;            // the payments page asks the gateway about waiting orders of the last days
const OPEN = "('CREATED','FAILED')";   // a failed attempt can still be paid on the same session, so FAILED is not final until it is old

const publicPlan = p => ({id: p.id, nameAr: p.nameAr, nameEn: p.nameEn, priceMonthMinor: p.priceMonthMinor, priceYearMinor: p.priceYearMinor, maxChildren: p.maxChildren, levelsOpen: p.levelsOpen, practicePerDay: p.practicePerDay});
const orderView = o => ({id: o.id, plan: o.plan_id, period: o.period, amountMinor: o.amount_minor, currency: o.currency, status: o.status, createdAt: o.created_at, paidAt: o.paid_at, refundedAt: o.refunded_at});
const wholeMinor = v => Number.isInteger(v) && v >= 0 && v <= MAX_MINOR;

/**
 * Settling an order: ask the gateway server to server and move the order. Only a verified capture of the same amount opens a period, once (the UPDATE claims the order).
 * Used by the confirm route, by the payments page, and by the scheduled reconcile. `gateway` may be null (then nothing settles).
 */
export function createSettler({db, gateway, mail, now, id, audit}) {
  async function settleOrder(order) {
    if (!gateway) throw new GatewayError('gateway_not_set');
    const result = await gateway.retrieveOrder({orderId: order.id, amountMinor: order.amount_minor, currency: order.currency});
    if (result.state === 'PAID') {
      let granted = false;
      db.exec('BEGIN IMMEDIATE');
      try {
        const changed = db.prepare(`UPDATE orders SET status='PAID', gateway_txn_id=?, captured_minor=?, paid_at=?, updated_at=? WHERE id=? AND status IN ${OPEN}`).run(result.transactionId, result.capturedMinor ?? order.amount_minor, now(), now(), order.id).changes;
        if (changed === 1) { grantPeriod(db, order, {id: id()}); granted = true; audit(order.guardian_id, 'ORDER_PAID', 'order', order.id); }
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      if (granted) { try { await mail(order.guardian_id, 'payment_receipt'); db.prepare('UPDATE orders SET receipt_sent=1 WHERE id=?').run(order.id); } catch { /* the receipt is on the payments page anyway */ } }
    } else if (result.state === 'MISMATCH') {
      // money was captured for another amount: no plan, and the order waits for the owner (who can refund what was really taken)
      const changed = db.prepare(`UPDATE orders SET status='REVIEW', gateway_txn_id=?, captured_minor=?, updated_at=? WHERE id=? AND status IN ${OPEN}`).run(result.transactionId, result.capturedMinor, now(), order.id).changes;
      if (changed === 1) audit(order.guardian_id, 'ORDER_AMOUNT_MISMATCH', 'order', order.id);
    } else if (result.state === 'FAILED') {
      db.prepare(`UPDATE orders SET status='FAILED', updated_at=? WHERE id=? AND status IN ${OPEN}`).run(now(), order.id);   // asked: it moves to the back of the queue, so failed attempts never starve a paid order
    } else {
      db.prepare(`UPDATE orders SET updated_at=? WHERE id=? AND status IN ${OPEN}`).run(now(), order.id);   // asked, still waiting
    }
    return db.prepare('SELECT status FROM orders WHERE id=?').get(order.id).status;
  }

  /** The scheduled pass: orders that were started in the last 3 days and were not asked about in the last minute. Never throws. */
  async function reconcile({limit = 20} = {}) {
    if (!gateway) return 0;
    const rows = db.prepare(`SELECT * FROM orders WHERE status IN ${OPEN} AND gateway_session_id IS NOT NULL AND created_at>? AND updated_at<? ORDER BY updated_at LIMIT ?`)
      .all(new Date(Date.now() - 3 * 86400000).toISOString(), new Date(Date.now() - 60000).toISOString(), limit);
    let settled = 0;
    for (const o of rows) { try { if ((await settleOrder(o)) === 'PAID') settled++; } catch { /* the gateway is down: the next pass asks again */ } }
    // a refund the gateway may have done while our answer was lost: if the bank shows the order as refunded, the order is closed as REFUNDED
    const pending = db.prepare("SELECT * FROM orders WHERE status='REFUND_PENDING' AND updated_at<? ORDER BY updated_at LIMIT 10").all(new Date(Date.now() - 120000).toISOString());
    for (const o of pending) {
      try {
        const seen = await gateway.retrieveOrder({orderId: o.id, amountMinor: o.captured_minor ?? o.amount_minor, currency: o.currency});
        if (seen.state === 'REFUNDED') { db.prepare("UPDATE orders SET status='REFUNDED', refunded_at=?, updated_at=? WHERE id=? AND status='REFUND_PENDING'").run(now(), now(), o.id); audit(o.guardian_id, 'ORDER_REFUNDED', 'order', o.id); }
      } catch { /* asked again at the next pass */ }
    }
    return settled;
  }

  /**
   * A full refund, safe for money. The order and its period are claimed first (REFUND_PENDING, period closed), then the gateway is asked.
   * - Only one caller can hold the claim: a second click, or a retry while the first call is still running, finds a fresh REFUND_PENDING and gets `inProgress`.
   * - A clear refusal of the refund itself puts everything back and forgets the refund transaction id (the gateway keeps a refused id), so the next try uses a new one.
   * - A timeout, a 5xx, or any problem before the refund was sent leaves REFUND_PENDING (the bank may have refunded): the next try asks the gateway first and reuses the same id.
   */
  async function refundOrder(order, reason, actor) {
    const was = order.status === 'REFUND_PENDING' ? (order.paid_at ? 'PAID' : 'REVIEW') : order.status;
    const refundTxn = order.refund_txn_id || 'refund-' + order.id + '-' + id().replace(/-/g, '').slice(0, 8);
    db.exec('BEGIN IMMEDIATE');
    try {
      const changed = db.prepare("UPDATE orders SET status='REFUND_PENDING', refund_reason=COALESCE(refund_reason,?), refund_txn_id=?, updated_at=? WHERE id=? AND (status IN ('PAID','REVIEW') OR (status='REFUND_PENDING' AND updated_at<?))")
        .run(reason, refundTxn, now(), order.id, new Date(Date.now() - 60000).toISOString()).changes;
      if (changed !== 1) { db.exec('ROLLBACK'); return {inProgress: order.status === 'REFUND_PENDING', conflict: order.status !== 'REFUND_PENDING'}; }
      db.prepare("UPDATE plan_grants SET status='REFUNDED' WHERE order_id=?").run(order.id);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    audit(actor, 'ORDER_REFUND_ASKED', 'order', order.id);
    const amount = order.captured_minor ?? order.amount_minor;
    const finish = txn => { db.prepare("UPDATE orders SET status='REFUNDED', refund_txn_id=?, refunded_at=?, updated_at=? WHERE id=? AND status='REFUND_PENDING'").run(txn, now(), now(), order.id); audit(actor, 'ORDER_REFUNDED', 'order', order.id); return {status: 'REFUNDED'}; };
    let seen;
    try { seen = await gateway.retrieveOrder({orderId: order.id, amountMinor: amount, currency: order.currency}); } catch { audit(actor, 'ORDER_REFUND_UNCERTAIN', 'order', order.id); return {status: 'REFUND_PENDING'}; }
    if (seen.state === 'REFUNDED') return finish(order.refund_txn_id || refundTxn);
    try {
      const done = await gateway.refund({orderId: order.id, transactionId: order.gateway_txn_id, refundTransactionId: refundTxn, amountMinor: amount, currency: order.currency});
      return finish(done.refundTransactionId);
    } catch (e) {
      if (e instanceof GatewayError && e.definite) {
        db.exec('BEGIN IMMEDIATE');
        try {
          const back = db.prepare("UPDATE orders SET status=?, refund_reason=NULL, refund_txn_id=NULL, updated_at=? WHERE id=? AND status='REFUND_PENDING'").run(was, now(), order.id).changes;
          if (back === 1 && was === 'PAID') db.prepare("UPDATE plan_grants SET status='ACTIVE' WHERE order_id=?").run(order.id);
          db.exec('COMMIT');
        } catch (err) { db.exec('ROLLBACK'); throw err; }
        audit(actor, 'ORDER_REFUND_REFUSED', 'order', order.id);
        return {refused: true};
      }
      audit(actor, 'ORDER_REFUND_UNCERTAIN', 'order', order.id);
      return {status: 'REFUND_PENDING'};
    }
  }
  return {settleOrder, reconcile, refundOrder};
}

/** h: db, s, method, p, req, res, json, fail, body, requireRole, now, id, audit, limited, flagOn, paymentsOn, gateway (or null), publicOrigin, mail(guardianId, kind), emailOn, stepUp(), settler */
export async function handleBillingRoutes(h) {
  const {db, s, method, p, req, res, json, fail, body, requireRole, now, id, audit, limited, flagOn, paymentsOn, gateway, publicOrigin, emailOn, stepUp, settler} = h;
  if (!p.startsWith('/api/plans') && !p.startsWith('/api/guardian/billing') && !p.startsWith('/api/guardian/checkout') && !p.startsWith('/api/guardian/orders/') && !p.startsWith('/api/admin/plans') && !p.startsWith('/api/admin/finance/orders') && !p.startsWith('/api/admin/orders/')) return false;
  const open = paymentsOn();   // the flag is ON and the gateway and the public address are set

  if (method === 'GET' && p === '/api/plans') {
    return json(res, 200, {paymentsEnabled: open, currency: 'EGP', vatIncluded: true, plans: listPlans(db).map(publicPlan)}), true;
  }

  if (method === 'GET' && p === '/api/guardian/billing') {
    if (!requireRole(res, s, ['GUARDIAN'])) return true;
    if (limited('billing:' + s.user_id, 30)) return fail(res, 429, 'rate_limited'), true;
    // A parent who paid but never came back from the bank page still gets the plan: waiting orders of the last days are asked about when the page opens
    // (an order asked less than 20 seconds ago is left alone, so reloading the page does not call the bank each time).
    if (gateway) {
      const waiting = db.prepare(`SELECT * FROM orders WHERE guardian_id=? AND status IN ${OPEN} AND gateway_session_id IS NOT NULL AND created_at>? AND updated_at<? ORDER BY created_at DESC LIMIT 3`)
        .all(s.user_id, new Date(Date.now() - PAGE_SETTLE_DAYS * 86400000).toISOString(), new Date(Date.now() - 20000).toISOString());
      for (const o of waiting) { try { await settler.settleOrder(o); } catch { /* the gateway is down: the list below still opens */ } }
    }
    const orders = db.prepare('SELECT * FROM orders WHERE guardian_id=? ORDER BY created_at DESC LIMIT 30').all(s.user_id).map(orderView);
    return json(res, 200, {entitlement: entitlementOf(db, s.user_id, {paymentsEnabled: open}), checkoutOpen: open, emailReminders: !!emailOn, plans: listPlans(db).map(publicPlan), orders}), true;
  }

  if (method === 'POST' && p === '/api/guardian/checkout') {
    if (!requireRole(res, s, ['GUARDIAN'])) return true;
    if (limited('checkout:' + s.user_id, 10)) return fail(res, 429, 'rate_limited'), true;
    if (!open || !gateway || !publicOrigin) return fail(res, 503, 'payments_not_open'), true;
    const b = await body(req);
    const plan = getPlan(db, b?.plan), period = b?.period;
    if (!plan || plan.id === 'FREE' || !plan.active || !PERIODS.includes(period)) return fail(res, 400, 'invalid_plan'), true;
    const amount = priceFor(plan, period);
    if (!(amount > 0)) return fail(res, 400, 'invalid_plan'), true;
    const children = db.prepare('SELECT COUNT(*) n FROM learners WHERE guardian_id=?').get(s.user_id).n;
    if (children > plan.maxChildren) return fail(res, 409, 'too_many_children'), true;
    // a double click, or a parent who came back from the bank tab, reopens the same session instead of making a second order (same price as when it was made)
    const same = db.prepare("SELECT * FROM orders WHERE guardian_id=? AND plan_id=? AND period=? AND amount_minor=? AND status='CREATED' AND gateway_session_id IS NOT NULL AND created_at>? ORDER BY created_at DESC LIMIT 1")
      .get(s.user_id, plan.id, period, amount, new Date(Date.now() - REUSE_MS).toISOString());
    if (same) return json(res, 200, {orderId: same.id, payUrl: gateway.payUrl(same.gateway_session_id)}), true;
    const orderId = 'ORD' + id().replace(/-/g, '').slice(0, 24);
    const at = now();
    db.prepare('INSERT INTO orders(id,guardian_id,plan_id,period,amount_minor,currency,status,provider,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(orderId, s.user_id, plan.id, period, amount, 'EGP', 'CREATED', 'mpgs', at, at);
    try {
      const session = await gateway.createCheckoutSession({
        orderId, amountMinor: amount, currency: 'EGP',
        description: `USAM Kids ${plan.nameEn} plan, ${period === 'YEAR' ? '1 year' : '1 month'}`,
        returnUrl: publicOrigin.replace(/\/$/, '') + '/guardian/payments/return?order=' + orderId,
      });
      db.prepare('UPDATE orders SET gateway_session_id=?, updated_at=? WHERE id=?').run(session.sessionId, now(), orderId);
      audit(s.user_id, 'ORDER_CREATED', 'order', orderId);
      return json(res, 200, {orderId, payUrl: gateway.payUrl(session.sessionId)}), true;
    } catch (e) {
      db.prepare("UPDATE orders SET status='CANCELED', updated_at=? WHERE id=? AND status='CREATED'").run(now(), orderId);   // no session was made: nothing can be paid on this order
      audit(s.user_id, 'ORDER_GATEWAY_ERROR', 'order', orderId);
      return fail(res, 502, e instanceof GatewayError ? 'gateway_unavailable' : 'checkout_failed'), true;
    }
  }

  const confirm = p.match(/^\/api\/guardian\/orders\/([^/]+)\/confirm$/);
  if (method === 'POST' && confirm) {
    if (!requireRole(res, s, ['GUARDIAN'])) return true;
    if (limited('confirm:' + s.user_id, 30)) return fail(res, 429, 'rate_limited'), true;
    if (!ORDER_ID.test(confirm[1])) return fail(res, 404, 'order_not_found'), true;
    const order = db.prepare('SELECT * FROM orders WHERE id=? AND guardian_id=?').get(confirm[1], s.user_id);
    if (!order) return fail(res, 404, 'order_not_found'), true;
    if (!['CREATED', 'FAILED'].includes(order.status)) return json(res, 200, {status: order.status}), true;
    if (!gateway) return fail(res, 503, 'payments_not_open'), true;
    try { return json(res, 200, {status: await settler.settleOrder(order)}), true; } catch { return fail(res, 502, 'gateway_unavailable'), true; }
  }

  if (method === 'GET' && p === '/api/admin/plans') {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    return json(res, 200, {plans: listPlans(db, {onlyActive: false}).map(x => ({...publicPlan(x), active: x.active})), currency: 'EGP', vatIncluded: true, paymentsEnabled: open, flagOn: flagOn('PAYMENTS_ENABLED'), gatewayReady: !!gateway && !!publicOrigin}), true;
  }

  const planPut = p.match(/^\/api\/admin\/plans\/([A-Z]+)$/);
  if (method === 'PUT' && planPut) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    if (!stepUp()) return fail(res, 403, 'step_up_required'), true;   // a price change always needs a fresh step-up, whatever the flag says
    const plan = getPlan(db, planPut[1]);
    if (!plan) return fail(res, 404, 'plan_not_found'), true;
    const b = await body(req);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(res, 400, 'invalid_plan'), true;
    // a field that is sent must be right; a wrong or null value is refused, never read as "keep the old one"
    const pick = (key, fallback) => (Object.hasOwn(b, key) ? b[key] : fallback);
    const next = {
      priceMonthMinor: pick('priceMonthMinor', plan.priceMonthMinor), priceYearMinor: pick('priceYearMinor', plan.priceYearMinor),
      maxChildren: pick('maxChildren', plan.maxChildren), active: pick('active', plan.active),
    };
    if (!wholeMinor(next.priceMonthMinor) || !wholeMinor(next.priceYearMinor) || !Number.isInteger(next.maxChildren) || next.maxChildren < 1 || next.maxChildren > 10 || typeof next.active !== 'boolean') return fail(res, 400, 'invalid_plan'), true;
    if (plan.id === 'FREE' && (next.priceMonthMinor !== 0 || next.priceYearMinor !== 0 || !next.active)) return fail(res, 400, 'free_plan_stays_free'), true;
    if (plan.id !== 'FREE' && next.active && (next.priceMonthMinor === 0 || next.priceYearMinor === 0)) return fail(res, 400, 'paid_plan_needs_a_price'), true;
    db.prepare('UPDATE plans SET price_month_minor=?, price_year_minor=?, max_children=?, active=?, updated_at=?, updated_by=? WHERE id=?')
      .run(next.priceMonthMinor, next.priceYearMinor, next.maxChildren, next.active ? 1 : 0, now(), s.user_id, plan.id);
    audit(s.user_id, 'PLAN_UPDATED', 'plan', plan.id);
    return json(res, 200, {plan: publicPlan(getPlan(db, plan.id))}), true;
  }

  if (method === 'GET' && p === '/api/admin/finance/orders') {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const rows = db.prepare('SELECT o.*, u.email AS email FROM orders o JOIN users u ON u.id=o.guardian_id ORDER BY o.created_at DESC LIMIT 100').all();
    return json(res, 200, {orders: rows.map(o => ({...orderView(o), email: o.email, receiptSent: !!o.receipt_sent, capturedMinor: o.captured_minor}))}), true;
  }

  const refund = p.match(/^\/api\/admin\/orders\/([^/]+)\/refund$/);
  if (method === 'POST' && refund) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    if (!stepUp()) return fail(res, 403, 'step_up_required'), true;   // money goes back only after a fresh step-up, whatever the flag says
    if (!ORDER_ID.test(refund[1])) return fail(res, 404, 'order_not_found'), true;
    const b = await body(req);
    const reason = typeof b?.reason === 'string' ? b.reason.trim() : '';
    if (reason.length < 3 || reason.length > 300) return fail(res, 400, 'reason_required'), true;
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(refund[1]);
    if (!order) return fail(res, 404, 'order_not_found'), true;
    if (!['PAID', 'REVIEW', 'REFUND_PENDING'].includes(order.status) || !order.gateway_txn_id) return fail(res, 409, 'order_not_refundable'), true;
    if (order.status === 'REVIEW' && order.captured_minor == null) return fail(res, 409, 'order_not_refundable'), true;   // the captured amount is not known: staff refund it at the bank by hand
    if (!gateway) return fail(res, 503, 'payments_not_open'), true;
    const done = await settler.refundOrder(order, reason, s.user_id);
    if (done.inProgress) return fail(res, 409, 'refund_in_progress'), true;
    if (done.conflict) return fail(res, 409, 'order_not_refundable'), true;
    if (done.refused) return fail(res, 502, 'gateway_refused'), true;
    return json(res, done.status === 'REFUNDED' ? 200 : 202, {status: done.status}), true;
  }

  return false;
}

/**
 * Reminder emails for a plan that ends (7 days and 1 day before). The plan is never renewed by itself. Each reminder is sent once per period;
 * a parent who already paid for the next period (a later grant) gets none. `mail(guardianId, kind)` is best effort.
 */
export async function runPlanReminders({db, mail, now = new Date()}) {
  let sent = 0;
  const due = (days, column) => db.prepare(`SELECT g.id, g.guardian_id, g.plan_id, g.ends_at FROM plan_grants g WHERE g.status='ACTIVE' AND g.${column}=0 AND g.ends_at>? AND g.ends_at<=?
    AND NOT EXISTS (SELECT 1 FROM plan_grants n WHERE n.guardian_id=g.guardian_id AND n.plan_id=g.plan_id AND n.status='ACTIVE' AND n.starts_at>=g.ends_at)`).all(now.toISOString(), new Date(now.getTime() + days * 86400000).toISOString());
  for (const [days, column, kind] of [[1, 'reminded_1', 'plan_ending_1'], [7, 'reminded_7', 'plan_ending_7']]) {
    for (const g of due(days, column)) {
      // a grant that is already inside the last day does not also get the 7-day mail
      if (column === 'reminded_7' && db.prepare('SELECT reminded_1 FROM plan_grants WHERE id=?').get(g.id).reminded_1 === 1) continue;
      try { await mail(g.guardian_id, kind); sent++; } catch { continue; }   // not marked: tried again at the next tick
      db.prepare(`UPDATE plan_grants SET ${column}=1 WHERE id=?`).run(g.id);
      if (column === 'reminded_1') db.prepare('UPDATE plan_grants SET reminded_7=1 WHERE id=?').run(g.id);
    }
  }
  return sent;
}
