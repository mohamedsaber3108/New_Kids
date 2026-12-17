// T017 (P-67): automation. "If this happens, do that", from SAFE templates only. A template is code in this file: a rule is a template name
// plus checked numbers and engine ids, never a script or a free expression. A rule must pass a dry-run (it reports what it would do and
// changes nothing) after its last edit before it can be switched on. Every execution, dry or real, is audited.
// No action here changes what a child sees on its own: actions are "raise an alert" and "pause an engine" (which is reversible and audited).
import {randomUUID} from 'node:crypto';
import {MODULES, dayStart} from './engine-room.mjs';

const problem = code => Object.assign(new Error(code), {code});
export const MAX_RULES = 50, MAX_ACTIONS_PER_RUN = 20;
const NAME = /^[\p{L}\p{N} _.-]{2,60}$/u;
const round = x => Math.round(x * 10) / 10;

/** Param field types. 'engine' is one id of the registry; 'engine_or_all' also accepts '*'. */
function checkField(f, v) {
  if (f.type === 'integer') return Number.isInteger(v) && v >= f.min && v <= f.max;
  if (f.type === 'number') return typeof v === 'number' && Number.isFinite(v) && v >= f.min && v <= f.max;
  if (f.type === 'engine') return typeof v === 'string' && Object.hasOwn(MODULES, v);
  if (f.type === 'engine_or_all') return v === '*' || (typeof v === 'string' && Object.hasOwn(MODULES, v));
  return false;
}

export const TEMPLATES = Object.freeze({
  // Below the success threshold: ask staff to review the item. It never retires or edits content by itself.
  withdraw_below_threshold: {
    params: {threshold_pct: {type: 'integer', min: 5, max: 90, default: 40}, min_attempts: {type: 'integer', min: 20, max: 100000, default: 50}},
    evaluate: (facts, p) => facts.itemSuccess({minAttempts: p.min_attempts}).filter(x => x.rate * 100 < p.threshold_pct).map(x => ({item_id: x.item_id, rate_pct: round(x.rate * 100)})),
    actionFor: m => ({type: 'raise_alert', kind: 'item_needs_review', params: {item_id: m.item_id, rate_pct: m.rate_pct}, dedupeKey: 'item_review:' + m.item_id}),
  },
  // Today's cost of one engine reached the cap: pause that engine (its documented fallback applies) and tell staff.
  pause_over_cost: {
    params: {engine_id: {type: 'engine', default: 'E14'}, cap_usd: {type: 'number', min: 0.01, max: 10000, default: 10}},
    evaluate: (facts, p) => { if (facts.resumedByStaffToday(p.engine_id)) return []; const spent = facts.spentToday(p.engine_id); return spent >= p.cap_usd ? [{engine_id: p.engine_id, spent_usd: round(spent)}] : []; },
    actionFor: m => ({type: 'pause_engine', engine_id: m.engine_id, reason: 'automation: daily cost cap reached'}),
  },
  alert_on_error_spike: {
    params: {engine_id: {type: 'engine_or_all', default: '*'}, count: {type: 'integer', min: 1, max: 1000, default: 5}, window_min: {type: 'integer', min: 5, max: 1440, default: 60}},
    evaluate: (facts, p) => facts.engineIds().filter(id => p.engine_id === '*' || id === p.engine_id).map(id => ({engine_id: id, errors: facts.errorsSince(id, p.window_min)})).filter(x => x.errors >= p.count),
    actionFor: m => ({type: 'raise_alert', kind: 'error_spike', engineId: m.engine_id, params: {errors: m.errors}, dedupeKey: 'error_spike:' + m.engine_id}),
  },
  // Needs the voice bank (P-59). Until then the facts source returns nothing and this rule matches nothing.
  rerender_voice_on_text_change: {
    params: {max_lines: {type: 'integer', min: 1, max: 200, default: 50}},
    evaluate: (facts, p) => facts.voiceTextChanges().slice(0, p.max_lines).map(x => ({line_id: x.line_id})),
    actionFor: m => ({type: 'raise_alert', kind: 'voice_rerender', params: {line_id: m.line_id}, dedupeKey: 'voice:' + m.line_id}),
  },
});

/** Clean params for a template: defaults filled in, unknown keys and bad values refused. */
export function cleanRuleParams(template, input) {
  if (typeof template !== 'string' || !Object.hasOwn(TEMPLATES, template)) throw problem('unknown_template');
  const fields = TEMPLATES[template].params, out = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.default]));
  if (input !== undefined && input !== null && (typeof input !== 'object' || Array.isArray(input))) throw problem('invalid_params');
  for (const [k, v] of Object.entries(input || {})) {
    if (!Object.hasOwn(fields, k) || !checkField(fields[k], v)) throw problem('invalid_params');
    out[k] = v;
  }
  return out;
}

/** The real data the templates read. Counts and rates only: no learner id leaves this function. */
export function createFacts({db, room, now = () => new Date().toISOString(), voiceTextChanges = () => []}) {
  return {
    itemSuccess({minAttempts}) {
      const since = new Date(Date.parse(now()) - 30 * 86400000).toISOString();
      return db.prepare('SELECT mission_id AS item_id, count(*) AS n, SUM(score) AS s, SUM(total) AS t FROM attempts WHERE created_at>=? AND total>0 GROUP BY mission_id HAVING count(*)>=?').all(since, minAttempts)
        .map(r => ({item_id: r.item_id, n: r.n, rate: r.s / r.t}));
    },
    spentToday: engineId => room.ledger.spentToday(engineId),
    // A person resumed this engine today: the cost rule leaves it alone until tomorrow (the staff decision wins over the rule).
    resumedByStaffToday: engineId => !!db.prepare("SELECT 1 FROM engine_state WHERE engine_id=? AND enabled=1 AND updated_by<>'system' AND updated_at>=?").get(engineId, dayStart(now())),
    engineIds: () => room.list(),
    errorsSince: (id, windowMin) => room.errorsSince(id, Date.parse(now()) - windowMin * 60000),
    voiceTextChanges,
  };
}

/** createAutomations({db, audit, now, room, alerts, flagOn, facts}) */
export function createAutomations({db, audit, now = () => new Date().toISOString(), room, alerts, flagOn = () => false, facts = createFacts({db, room, now})}) {
  const get = id => db.prepare('SELECT * FROM automation_rules WHERE id=?').get(id);
  const view = r => r && {id: r.id, template: r.template, name: r.name, params: JSON.parse(r.params_json), intervalMin: r.interval_min, enabled: r.enabled === 1,
    updatedAt: r.updated_at, lastDryRunAt: r.last_dry_run_at, lastDryRunOk: r.last_dry_run_ok === null ? null : r.last_dry_run_ok === 1, lastRunAt: r.last_run_at,
    dryRunCurrent: r.last_dry_run_ok === 1 && !!r.last_dry_run_at && r.last_dry_run_at >= r.updated_at};
  const need = id => { const r = typeof id === 'string' ? get(id) : null; if (!r) throw problem('not_found'); return r; };
  const cleanName = name => { if (typeof name !== 'string' || !NAME.test(name.trim())) throw problem('invalid_name'); return name.trim(); };
  const cleanInterval = v => { if (!Number.isInteger(v) || v < 5 || v > 1440) throw problem('invalid_interval'); return v; };

  const compute = rule => {
    const t = TEMPLATES[rule.template], params = JSON.parse(rule.params_json);
    const matches = t.evaluate(facts, params);
    return {matched: matches.length, actions: matches.slice(0, MAX_ACTIONS_PER_RUN).map(t.actionFor), truncated: matches.length > MAX_ACTIONS_PER_RUN};
  };

  function execute(action, ruleId) {
    if (action.type === 'raise_alert') return alerts.raise({kind: action.kind, engineId: action.engineId || null, params: action.params, dedupeKey: action.dedupeKey}).created;
    if (action.type === 'pause_engine') {
      if (!room.isActive(action.engine_id)) return false;
      room.pause(action.engine_id, {actor: 'system', reason: action.reason + ' (rule ' + ruleId.slice(-8) + ')'});
      alerts.raise({kind: 'engine_paused_auto', engineId: action.engine_id, params: {}, dedupeKey: 'paused_auto:' + action.engine_id});
      return true;
    }
    return false;
  }

  const record = (rule, dry, out, ok) => db.prepare('INSERT INTO automation_runs(id,rule_id,dry,matched,actions_json,ok,at) VALUES(?,?,?,?,?,?,?)').run('run-' + randomUUID(), rule.id, dry ? 1 : 0, out.matched, JSON.stringify(out.actions), ok ? 1 : 0, now());

  const api = {
    templates: () => Object.entries(TEMPLATES).map(([id, t]) => ({id, params: t.params})),
    list: () => db.prepare('SELECT * FROM automation_rules ORDER BY name').all().map(view),
    get: id => view(need(id)),

    create({template, name, params, intervalMin = 15, actor}) {
      const clean = cleanRuleParams(template, params), title = cleanName(name), interval = cleanInterval(intervalMin);
      if (db.prepare('SELECT count(*) AS n FROM automation_rules').get().n >= MAX_RULES) throw problem('too_many_rules');
      const id = 'rule-' + randomUUID();
      db.prepare('INSERT INTO automation_rules(id,template,name,params_json,interval_min,enabled,updated_at,created_by) VALUES(?,?,?,?,?,0,?,?)').run(id, template, title, JSON.stringify(clean), interval, now(), actor);
      audit(actor, 'AUTOMATION_RULE_CREATED:' + template, 'automation_rule', id);
      return view(get(id));
    },

    /** An edit switches the rule off and clears its dry-run: it must be tried again before it can be enabled. */
    update(id, {name, params, intervalMin}, actor) {
      const r = need(id);
      const title = name === undefined ? r.name : cleanName(name), interval = intervalMin === undefined ? r.interval_min : cleanInterval(intervalMin);
      const clean = params === undefined ? JSON.parse(r.params_json) : cleanRuleParams(r.template, params);
      db.prepare('UPDATE automation_rules SET name=?, params_json=?, interval_min=?, enabled=0, updated_at=?, last_dry_run_at=NULL, last_dry_run_ok=NULL WHERE id=?').run(title, JSON.stringify(clean), interval, now(), id);
      audit(actor, 'AUTOMATION_RULE_UPDATED', 'automation_rule', id);
      return view(get(id));
    },

    remove(id, actor) { need(id); db.prepare('DELETE FROM automation_rules WHERE id=?').run(id); audit(actor, 'AUTOMATION_RULE_REMOVED', 'automation_rule', id); return {id}; },

    /** Reports what the rule would do. Changes nothing, and is recorded and audited like a real run. */
    dryRun(id, actor) {
      const r = need(id);
      let out, ok = true;
      try { out = compute(r); } catch { out = {matched: 0, actions: [], truncated: false}; ok = false; }
      record(r, true, out, ok);
      db.prepare('UPDATE automation_rules SET last_dry_run_at=?, last_dry_run_ok=? WHERE id=?').run(now(), ok ? 1 : 0, id);
      audit(actor, 'AUTOMATION_DRY_RUN', 'automation_rule', id);
      if (!ok) throw problem('dry_run_failed');
      return {...out, dry: true};
    },

    enable(id, actor) {
      const r = need(id), v = view(r);
      if (!v.dryRunCurrent) throw problem('dry_run_required');
      db.prepare('UPDATE automation_rules SET enabled=1 WHERE id=?').run(id);
      audit(actor, 'AUTOMATION_RULE_ENABLED', 'automation_rule', id);
      return view(get(id));
    },
    disable(id, actor) { need(id); db.prepare('UPDATE automation_rules SET enabled=0 WHERE id=?').run(id); audit(actor, 'AUTOMATION_RULE_DISABLED', 'automation_rule', id); return view(get(id)); },

    /** A real run of one enabled rule. Used by the scheduler and by "run now". */
    runRule(id, actor = 'system') {
      const r = need(id);
      if (r.enabled !== 1) throw problem('not_enabled');
      // Nothing here acts by itself or by hand until the owner turned AUTOMATION_ENABLED on (a dry-run always works).
      if (!flagOn('AUTOMATION_ENABLED')) throw problem('automation_disabled');
      let out, done = 0, ok = true;
      try {
        out = compute(r);
        for (const action of out.actions) if (execute(action, r.id)) done++;
      } catch {
        ok = false; out = out || {matched: 0, actions: [], truncated: false};
        try { alerts.raise({kind: 'automation_failed', params: {rule: r.id.slice(-8)}, dedupeKey: 'automation_failed:' + r.id}); } catch { /* the failure is still recorded below */ }
      }
      record(r, false, out, ok);
      db.prepare('UPDATE automation_rules SET last_run_at=? WHERE id=?').run(now(), id);
      audit(actor, 'AUTOMATION_RUN', 'automation_rule', id);
      return {matched: out.matched, executed: done, ok};
    },

    runs: id => { need(id); return db.prepare('SELECT id, dry, matched, actions_json, ok, at FROM automation_runs WHERE rule_id=? ORDER BY at DESC LIMIT 20').all(id).map(r => ({id: r.id, dry: r.dry === 1, matched: r.matched, actions: JSON.parse(r.actions_json), ok: r.ok === 1, at: r.at})); },

    /** The scheduler step. Does nothing unless AUTOMATION_ENABLED is ON. Returns how many rules ran. */
    tick() {
      if (!flagOn('AUTOMATION_ENABLED')) return 0;
      const at = Date.parse(now());
      let ran = 0;
      for (const r of db.prepare('SELECT * FROM automation_rules WHERE enabled=1').all()) {
        if (r.last_run_at && at - Date.parse(r.last_run_at) < r.interval_min * 60000) continue;
        try { api.runRule(r.id, 'system'); ran++; } catch { /* a rule that fails is recorded by runRule; never stop the others */ }
      }
      if (ran) room.recordRun('E35');
      return ran;
    },
  };
  return api;
}
