// A tiny MPGS for tests (sessions, order lookups, refunds). `pay(orderId)` plays the parent paying on the bank's page. No network.
export const ORIGIN = 'https://kids.example.test';
export const ENV = {PAYMENTS_PROVIDER: 'mpgs', MPGS_GATEWAY_HOST: 'test-gateway.example.com', MPGS_MERCHANT_ID: 'TESTUSAM', MPGS_API_PASSWORD: ['not', 'a', 'real', 'gateway', 'word'].join('-'), MPGS_API_VERSION: '100'};
export const PW = 'Admin-Password-Long-123';
export const GPW = 'Guardian-Password-123';
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});

/** A tiny MPGS: sessions, order lookups, refunds. `pay(orderId)` plays the parent paying on the bank's page. */
export function mockGateway() {
  const orders = new Map(), calls = [];
  const usedRefundIds = new Set();   // the gateway keeps every transaction id it has seen, a refused one too
  let n = 0, down = false, wrongAmount = false, refuse = false, failAfterRefund = false;
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url), method = opts.method || 'GET';
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({method, host: u.host, path: u.pathname, auth: opts.headers?.Authorization, body});
    if (down) return json({error: 'down'}, 503);
    if (opts.headers?.Authorization !== 'Basic ' + Buffer.from(`merchant.${ENV.MPGS_MERCHANT_ID}:${ENV.MPGS_API_PASSWORD}`).toString('base64')) return json({result: 'ERROR'}, 401);
    const rest = u.pathname.split('/merchant/' + ENV.MPGS_MERCHANT_ID)[1] || '';
    if (method === 'POST' && rest === '/session') {
      orders.set(body.order.id, {amount: body.order.amount, currency: body.order.currency, status: 'AUTHENTICATION_INITIATED', txn: null, refunded: false});
      return json({result: 'SUCCESS', session: {id: 'SESSION' + (++n)}, successIndicator: 'x'});
    }
    const m = rest.match(/^\/order\/([^/]+)(?:\/transaction\/([^/]+))?$/);
    const o = m && orders.get(m[1]);
    if (!m || !o) return json({result: 'ERROR'}, 404);
    if (method === 'GET') {
      if (o.refunded) return json({result: 'SUCCESS', status: 'REFUNDED', id: m[1], amount: Number(o.amount), currency: o.currency});
      if (o.status === 'FAILED') return json({result: 'FAILURE', status: 'FAILED', id: m[1], amount: Number(o.amount), currency: o.currency});
      if (o.status !== 'CAPTURED') return json({result: 'SUCCESS', status: o.status, id: m[1], amount: Number(o.amount), currency: o.currency});
      return json({result: 'SUCCESS', status: 'CAPTURED', id: m[1], amount: wrongAmount ? 1 : Number(o.amount), totalCapturedAmount: wrongAmount ? 1 : Number(o.amount), currency: o.currency, transaction: [{result: 'SUCCESS', transaction: {id: o.txn, type: 'PAYMENT'}}]});
    }
    if (method === 'PUT' && body?.apiOperation === 'REFUND') {
      if (usedRefundIds.has(m[2])) return json({result: 'ERROR', error: {explanation: 'duplicate transaction id'}}, 400);
      usedRefundIds.add(m[2]);
      if (refuse) return json({result: 'ERROR', error: {cause: 'INVALID_REQUEST'}}, 400);
      if (o.refunded) return json({result: 'ERROR', error: {explanation: 'duplicate transaction id'}}, 400);   // the real gateway never refunds one order twice with the same id
      o.refunded = body.transaction.targetTransactionId; o.refundAmount = body.transaction.amount;
      if (failAfterRefund) return json({error: 'timeout'}, 504);   // the bank did the refund, but the answer never arrived
      return json({result: 'SUCCESS'});
    }
    return json({result: 'ERROR'}, 400);
  };
  return {fetchImpl, calls, fail: id => { orders.get(id).status = 'FAILED'; }, setRefuse: v => { refuse = v; }, setFailAfterRefund: v => { failAfterRefund = v; }, pay: id => { const o = orders.get(id); o.status = 'CAPTURED'; o.txn = 'TXN-' + id; }, orders, setDown: v => { down = v; }, setWrongAmount: v => { wrongAmount = v; }};
}

