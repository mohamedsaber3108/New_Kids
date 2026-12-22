// VP-3: Mastercard Payment Gateway Services (MPGS) through Bank of Alexandria, Hosted Checkout.
// The parent pays on the bank's own page (3-D Secure), so no card data touches this server. The server
//   1. creates a checkout session for an order (INITIATE_CHECKOUT),
//   2. asks the gateway server to server for the result of that order (never trusts the browser redirect),
//   3. refunds by order when the owner asks (admin only).
// The credentials come only from the server environment (MPGS_GATEWAY_HOST, MPGS_MERCHANT_ID, MPGS_API_PASSWORD, MPGS_API_VERSION).
// They are never logged, never returned, never put in an error message.
import {minorToDecimal} from '../billing/plans.mjs';

const HOST = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;
const MERCHANT = /^[A-Za-z0-9_.-]{1,40}$/;
const VERSION = /^\d{2,3}$/;

export class GatewayError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status || null; }
}

/** The settings from the environment, or null when MPGS is not set up. Returns {error} when something is set but wrong (the server then refuses to start payments). */
export function readMpgsConfig(env) {
  if ((env.PAYMENTS_PROVIDER || '') !== 'mpgs') return null;
  const host = String(env.MPGS_GATEWAY_HOST || '').trim().toLowerCase();
  const merchantId = String(env.MPGS_MERCHANT_ID || '').trim();
  const password = String(env.MPGS_API_PASSWORD || '');
  const version = String(env.MPGS_API_VERSION || '').trim();
  const errors = [];
  if (!HOST.test(host)) errors.push('MPGS_GATEWAY_HOST must be a host name such as test-gateway.example.com (no https://, no path)');
  if (!MERCHANT.test(merchantId)) errors.push('MPGS_MERCHANT_ID is missing or has odd characters');
  if (password.length < 8) errors.push('MPGS_API_PASSWORD is missing');
  if (!VERSION.test(version)) errors.push('MPGS_API_VERSION must be a number such as 100');
  if (errors.length) return {error: errors.join('; ')};
  return {host, merchantId, password, version};
}

/** `fetchImpl` is injected so tests talk to a mock gateway and never to the network. */
export function createMpgs(config, {fetchImpl = fetch, timeoutMs = 15000} = {}) {
  const base = `https://${config.host}/api/rest/version/${config.version}/merchant/${encodeURIComponent(config.merchantId)}`;
  const auth = 'Basic ' + Buffer.from(`merchant.${config.merchantId}:${config.password}`).toString('base64');
  async function call(method, path, body) {
    let res;
    try {
      res = await fetchImpl(base + path, {
        method, redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
        headers: {Authorization: auth, Accept: 'application/json', ...(body ? {'Content-Type': 'application/json'} : {})},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch { throw new GatewayError('gateway_unreachable'); }
    let data = null;
    try { data = await res.json(); } catch { /* the code below names the problem */ }
    if (!res.ok || !data) throw new GatewayError(res.status === 401 || res.status === 403 ? 'gateway_refused_credentials' : 'gateway_error', res.status);
    return data;
  }
  return {
    merchantId: config.merchantId,
    /** The bank's own payment page for a session. The parent is sent there by a plain navigation, so no script of the bank runs on our pages (our content security policy stays strict). */
    payUrl: sessionId => `https://${config.host}/checkout/pay/${encodeURIComponent(sessionId)}?checkoutVersion=1.0.0`,

    /** Hosted Checkout session for one order. `amountMinor` is in piasters. */
    async createCheckoutSession({orderId, amountMinor, currency, description, returnUrl, merchantName}) {
      const data = await call('POST', '/session', {
        apiOperation: 'INITIATE_CHECKOUT', checkoutMode: 'WEBSITE',
        interaction: {operation: 'PURCHASE', merchant: {name: merchantName || 'USAM Kids'}, returnUrl, displayControl: {billingAddress: 'HIDE', customerEmail: 'HIDE', orderSummary: 'SHOW'}},
        order: {id: orderId, amount: minorToDecimal(amountMinor), currency, description},
      });
      const id = data?.session?.id;
      if (data.result !== 'SUCCESS' || typeof id !== 'string' || !id) throw new GatewayError('gateway_no_session');
      return {sessionId: id};
    },

    /** The truth about an order, asked server to server. Paid means: result SUCCESS, status CAPTURED, a PAYMENT transaction that succeeded, and the same amount and currency as ours. */
    async retrieveOrder({orderId, amountMinor, currency}) {
      let data;
      try { data = await call('GET', '/order/' + encodeURIComponent(orderId)); } catch (e) {
        if (e instanceof GatewayError && e.status === 404) return {state: 'UNKNOWN'};
        throw e;
      }
      const txns = (Array.isArray(data.transaction) ? data.transaction : []).map(t => t?.transaction ? {...t.transaction, result: t.result ?? t.transaction.result} : t);
      const payment = txns.find(t => t && t.type === 'PAYMENT' && t.result === 'SUCCESS');
      const captured = data.status === 'CAPTURED' && data.result === 'SUCCESS';
      if (captured && payment && typeof payment.id === 'string') {
        const sameAmount = Number(data.totalCapturedAmount ?? data.amount) === Number(minorToDecimal(amountMinor)) && data.currency === currency;
        if (!sameAmount) return {state: 'MISMATCH'};
        return {state: 'PAID', transactionId: payment.id};
      }
      if (data.status === 'FAILED' || data.result === 'FAILURE') return {state: 'FAILED'};
      if (data.status === 'REFUNDED' || data.status === 'PARTIALLY_REFUNDED') return {state: 'REFUNDED'};
      return {state: 'PENDING'};
    },

    /** Full refund of a captured order. */
    async refund({orderId, transactionId, amountMinor, currency}) {
      const data = await call('PUT', `/order/${encodeURIComponent(orderId)}/transaction/${encodeURIComponent('refund-' + orderId)}`, {
        apiOperation: 'REFUND',
        transaction: {amount: minorToDecimal(amountMinor), currency, targetTransactionId: transactionId},
      });
      if (data.result !== 'SUCCESS') throw new GatewayError('gateway_refund_refused');
      return {refundTransactionId: 'refund-' + orderId};
    },
  };
}
