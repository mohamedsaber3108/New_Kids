// Reference for VP-13. Pure functions: no database, no clock, no network. Copy the behaviour, keep the tests.
// Every amount is a whole number of minor units (piasters, cents, yen, fils). The exponent comes from the market row.

/** Minor units to the decimal string a gateway expects: 29900 with exponent 2 is "299.00", 1500 with exponent 0 is "1500". */
export function minorToDecimal(minor, exponent = 2) {
  if (!Number.isSafeInteger(minor) || minor < 0) throw new Error('bad_amount');
  const s = String(minor).padStart(exponent + 1, '0');
  return exponent === 0 ? s : s.slice(0, -exponent) + '.' + s.slice(-exponent);
}

/** The USD price (cents) in the currency of a market. `rate` is units of that currency for 1 USD. Returns minor units. */
export function convertFromUsd(usdMinor, market, rate) {
  if (!Number.isSafeInteger(usdMinor) || usdMinor <= 0) throw new Error('bad_amount');
  if (market.currency === 'EGP') throw new Error('egypt_has_its_own_price');
  if (market.currency === 'USD') return usdMinor;
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('bad_rate');
  const unit = 10 ** market.exponent;
  const raw = (usdMinor / 100) * rate;                                    // major units, not rounded
  const step = market.round_step || 1 / unit, ending = market.round_ending || 0;
  const nice = Math.max(1, Math.round((raw - ending) / step)) * step + ending;   // the nearest price with that ending
  return Math.round(nice * unit);
}

/** The price of a plan in a market: {currency, exponent, month, year, source}. null when the plan is not sold there. */
export function priceFor(plan, market, rate) {
  if (plan.markets !== 'ALL' && !plan.markets.includes(market.code)) return null;
  if (market.code === 'EG') return plan.egp ? {currency: 'EGP', exponent: 2, ...plan.egp, source: 'EGYPT'} : null;
  if (!plan.usd) return null;
  if (market.currency === 'USD' || rate == null) return {currency: 'USD', exponent: 2, ...plan.usd, source: 'USD'};
  const month = convertFromUsd(plan.usd.month, market, rate);
  return {currency: market.currency, exponent: market.exponent, month, year: month * 10, source: 'CONVERTED'};
}

/** The total of a family. Prices are the full price of each child. The most expensive child pays all, the others get the discount. */
export function familyTotal(prices, discountPercent, unit = 1) {
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 100) throw new Error('bad_discount');
  const order = prices.map((full, i) => ({full, i})).sort((a, b) => b.full - a.full || a.i - b.i);
  const lines = order.map((x, n) => {
    const amount = n === 0 ? x.full : Math.floor((x.full * (100 - discountPercent)) / 100 / unit) * unit;   // rounded down, for the family
    return {index: x.i, full: x.full, discount: x.full - amount, amount};
  }).sort((a, b) => a.index - b.index);
  return {lines, total: lines.reduce((s, l) => s + l.amount, 0)};
}

/** May a new rate be used by itself? A jump beyond the limit waits for a person. */
export function rateDecision(current, next, {applyDrift, maxJump}) {
  if (!Number.isFinite(next) || next <= 0) return 'REJECT';
  if (!current) return 'REVIEW';
  const drift = Math.abs(next / current - 1) * 100;
  if (drift > maxJump) return 'REVIEW';
  return drift >= applyDrift ? 'APPLY' : 'KEEP';
}
