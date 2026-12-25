// Reference for VP-12. The one access decision, for one child, from data only. No plan name appears in this file.
const RANK = {choice: {NONE: 0, MONTHLY: 1, WEEKLY: 2, PERSONAL: 3}};

/** The better of two values for the child: used so that a new catalogue never takes away something already paid for. */
export function better(kind, a, b) {
  if (a === undefined) return b;
  if (b === undefined) return a;
  if (kind === 'bool') return a || b;
  if (kind === 'limit') return a === 'ALL' || b === 'ALL' ? 'ALL' : Math.max(a, b);
  return (RANK.choice[a] ?? 0) >= (RANK.choice[b] ?? 0) ? a : b;
}

/** published and bought: {features: [{key, kind, locked, values}]}. planId is the plan of the child now, freeId the plan without payment. */
export function valueOf(key, {published, bought, planId, freeId = 'FREE', paymentsEnabled}) {
  const find = c => c?.features.find(f => f.key === key);
  const now = find(published), then = find(bought);
  const def = now || then;
  if (!def) return null;                                                  // unknown feature: closed
  if (def.locked) return def.values[freeId];                              // safety and data rights: the same for everybody
  if (!paymentsEnabled) return def.kind === 'bool' ? true : def.kind === 'limit' ? 'ALL' : 'PERSONAL';
  return better(def.kind, now?.values[planId], then?.values[planId]) ?? def.values[freeId] ?? null;
}

/**
 * May this child open this mission? chosen: the worlds picked for the child. finished: the child already completed it.
 * start: {domain: level}, the level where this child starts in each world (step 04). The free levels are counted from there, so a free
 * child of 14 gets a level for their age. The first levels stay open too. The start level is stored by the server, never sent by a browser.
 * {ok:true} or {ok:false, reason, needs}: `needs` is the first plan sold in this market that opens it, or null.
 */
export function missionGate(mission, ctx) {
  if (!ctx.paymentsEnabled) return {ok: true, why: 'PAYMENTS_OFF'};
  if (ctx.finished) return {ok: true, why: 'FINISHED'};                   // finished work is never locked again
  if (!mission || !Number.isInteger(mission.level) || !mission.domain) return {ok: false, reason: 'BAD_MISSION', needs: null};
  const free = valueOf('free_levels', ctx), worlds = valueOf('worlds_open', ctx);
  const start = Number.isInteger(ctx.start?.[mission.domain]) ? ctx.start[mission.domain] : 1;
  if (free === 'ALL' || (Number.isInteger(free) && (mission.level <= free || (mission.level >= start && mission.level < start + free)))) return {ok: true, why: 'FREE_LEVEL'};
  if (worlds === 'ALL') return {ok: true, why: 'ALL_WORLDS'};
  if (Number.isInteger(worlds) && ctx.chosen.slice(0, worlds).includes(mission.domain)) return {ok: true, why: 'CHOSEN'};
  if (Number.isInteger(worlds) && ctx.chosen.length < worlds) return {ok: false, reason: 'CHOOSE_WORLD', needs: null};
  const count = p => ctx.published.features.find(f => f.key === 'worlds_open').values[p];
  const next = ctx.plansForSale.find(p => count(p) === 'ALL' || count(p) > (worlds || 0));
  return {ok: false, reason: 'PLAN', needs: next || null};
}

/** Problems that stop a draft catalogue from being published. An empty list means it may go live. */
export function publishProblems(draft) {
  const out = [];
  const ids = draft.plans.map(p => p.id);
  if (new Set(ids).size !== ids.length) out.push('plan_id_twice');
  for (const p of draft.plans) {
    if (!/^[A-Z][A-Z0-9_]{1,23}$/.test(p.id)) out.push('bad_plan_id:' + p.id);
    for (const c of ['egp', 'usd']) if (p[c] && !(Number.isSafeInteger(p[c].month) && p[c].month > 0 && Number.isSafeInteger(p[c].year) && p[c].year > 0)) out.push(`bad_price:${p.id}:${c}`);
    for (const c of ['egp', 'usd']) if (p[c] && p[c].year > p[c].month * 12) out.push(`year_dearer_than_months:${p.id}:${c}`);
    if (p.id !== 'FREE' && !p.egp && !p.usd) out.push('paid_plan_without_price:' + p.id);
  }
  for (const f of draft.features) {
    for (const id of ids) {
      const v = f.values[id];
      const ok = f.kind === 'bool' ? typeof v === 'boolean' : f.kind === 'limit' ? v === 'ALL' || (Number.isInteger(v) && v >= 0) : typeof v === 'string';
      if (!ok) out.push(`bad_value:${f.key}:${id}`);
    }
    if (f.locked && new Set(ids.map(id => JSON.stringify(f.values[id]))).size > 1) out.push('locked_feature_differs:' + f.key);
    // a dearer plan never gives less than a cheaper one
    for (let i = 1; i < ids.length; i++) if (better(f.kind, f.values[ids[i - 1]], f.values[ids[i]]) !== f.values[ids[i]]) out.push(`gives_less:${f.key}:${ids[i]}`);
  }
  return out;
}

/** The lines a public page may show: only what is LIVE. */
export const publicFeatures = c => c.features.filter(f => f.status === 'LIVE');
