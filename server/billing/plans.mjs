// VP-3: plans, prepaid periods and the one access decision. Prices are rows of the `plans` table (piasters, VAT included), never numbers in code.
// While the flag PAYMENTS_ENABLED is OFF every family keeps full access (the FREE_ACCESS mode that has always been the default).

export const PLAN_ORDER = Object.freeze(['FREE', 'CHILD', 'FAMILY']);
export const PERIODS = Object.freeze(['MONTH', 'YEAR']);

const PLAN_COLUMNS = 'id,name_ar,name_en,price_month_minor,price_year_minor,max_children,levels_open,practice_per_day,active,sort';

const shape = r => r && ({
  id: r.id, nameAr: r.name_ar, nameEn: r.name_en,
  priceMonthMinor: r.price_month_minor, priceYearMinor: r.price_year_minor,
  maxChildren: r.max_children, levelsOpen: r.levels_open, practicePerDay: r.practice_per_day,
  active: !!r.active, sort: r.sort,
});

export function listPlans(db, {onlyActive = true, legacyOnly = true} = {}) {
  const where = [onlyActive ? 'active=1' : null, legacyOnly ? "(legacy=1 OR id='FREE')" : null].filter(Boolean).join(' AND ');
  return db.prepare(`SELECT ${PLAN_COLUMNS} FROM plans ${where ? 'WHERE ' + where : ''} ORDER BY sort`).all().map(shape);
}

export function getPlan(db, id) {
  if (typeof id !== 'string' || !PLAN_ORDER.includes(id)) return null;
  return shape(db.prepare(`SELECT ${PLAN_COLUMNS} FROM plans WHERE id=?`).get(id));
}

export const priceFor = (plan, period) => (period === 'YEAR' ? plan.priceYearMinor : plan.priceMonthMinor);

/** Piasters to a decimal string with two places ("199.00"): the amount format of the gateway. */
export const minorToDecimal = minor => (Math.trunc(minor) / 100).toFixed(2);

/** The end of a prepaid period: one month or one year after `from` (calendar months, so 31 Jan + 1 month = 28 or 29 Feb). */
export function periodEnd(from, period) {
  const months = period === 'YEAR' ? 12 : 1;
  const total = from.getUTCFullYear() * 12 + from.getUTCMonth() + months;
  const year = Math.floor(total / 12), month = total % 12;
  const day = Math.min(from.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  return new Date(Date.UTC(year, month, day, from.getUTCHours(), from.getUTCMinutes(), from.getUTCSeconds(), from.getUTCMilliseconds()));
}

/**
 * The plan a parent has now. The highest active, unrefunded, unexpired grant wins; no grant means FREE.
 * `ends` is the end of the latest period of that plan, so a parent who pays again before the end stacks the new period after it (see grantPeriod).
 */
export function currentPlan(db, guardianId, now = new Date()) {
  const rows = guardianId ? db.prepare("SELECT plan_id,MAX(ends_at) AS ends FROM plan_grants WHERE guardian_id=? AND status='ACTIVE' AND starts_at<=? AND ends_at>? GROUP BY plan_id").all(guardianId, now.toISOString(), now.toISOString()) : [];
  let best = null;
  for (const r of rows) if (!best || PLAN_ORDER.indexOf(r.plan_id) > PLAN_ORDER.indexOf(best.plan_id)) best = r;
  return best ? {planId: best.plan_id, endsAt: best.ends} : {planId: 'FREE', endsAt: null};
}

/** A paid order opens a period of its plan. A second order of the same plan starts where the first one ends (nothing paid is lost). */
export function grantPeriod(db, order, {id, now = new Date()}) {
  const last = db.prepare("SELECT MAX(ends_at) AS ends FROM plan_grants WHERE guardian_id=? AND plan_id=? AND status='ACTIVE' AND ends_at>?").get(order.guardian_id, order.plan_id, now.toISOString())?.ends;
  const start = last && new Date(last) > now ? new Date(last) : now;
  const end = periodEnd(start, order.period);
  db.prepare('INSERT INTO plan_grants(id,guardian_id,plan_id,order_id,starts_at,ends_at,status,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(id, order.guardian_id, order.plan_id, order.id, start.toISOString(), end.toISOString(), 'ACTIVE', now.toISOString());
  return {startsAt: start.toISOString(), endsAt: end.toISOString()};
}

/** The demo family of the owner (VP-9): a reserved address that cannot receive mail. It sees every level, so every screen can be tried with payments open. */
export const DEMO_EMAIL = 'demo-family@usam-kids.invalid';
export function isDemoFamily(db, guardianId) {
  return !!guardianId && db.prepare('SELECT email FROM users WHERE id=?').get(guardianId)?.email === DEMO_EMAIL;
}

/** What a parent's family may do. With payments OFF nothing is limited. */
export function entitlementOf(db, guardianId, {paymentsEnabled, now = new Date()}) {
  if (isDemoFamily(db, guardianId)) return {paymentsEnabled: !!paymentsEnabled, mode: 'DEMO', planId: 'FAMILY', endsAt: null, levelsOpen: null, practicePerDay: null, maxChildren: null};
  const cur = currentPlan(db, guardianId, now);
  const plan = getPlan(db, cur.planId) || getPlan(db, 'FREE');
  if (!paymentsEnabled) return {paymentsEnabled: false, mode: 'FREE_ACCESS', planId: cur.planId, endsAt: cur.endsAt, levelsOpen: null, practicePerDay: null, maxChildren: null};
  return {paymentsEnabled: true, mode: 'PAID_PLANS', planId: cur.planId, endsAt: cur.endsAt, levelsOpen: plan.levelsOpen, practicePerDay: plan.practicePerDay, maxChildren: plan.maxChildren};
}

/** The guardian of a child (the owner of the family). Null when the learner has no guardian row. */
export function guardianOfLearner(db, learnerId) {
  return db.prepare('SELECT guardian_id FROM learners WHERE id=?').get(learnerId)?.guardian_id || null;
}

/** The one check used by every route that serves a mission: may this child open a mission of this level? Returns {ok:true} or {ok:false, needs:'CHILD'}. */
export function missionGate(db, learnerId, level, {paymentsEnabled, now = new Date()}) {
  if (!paymentsEnabled) return {ok: true};
  const ent = entitlementOf(db, guardianOfLearner(db, learnerId), {paymentsEnabled, now});
  if (ent.levelsOpen == null) return {ok: true};                       // a paid family: every level
  if (Number.isInteger(level) && level <= ent.levelsOpen) return {ok: true};
  return {ok: false, needs: 'CHILD'};                                    // beyond the free level, or a level that is missing: locked (fail closed)
}
