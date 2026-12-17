// T017 (P-67): automation, alerts and live overview routes. The permission matrix decided who may reach these paths:
// GET alerts and the live overview need overview.read; rules, acknowledging and thresholds need automation.manage or alerts.manage (ADMIN and the top roles).
import {liveOverview} from '../engines/admin/live-overview.mjs';

const KNOWN = {
  not_found: 404, unknown_template: 400, invalid_params: 400, invalid_name: 400, invalid_interval: 400, invalid_threshold: 400, invalid_alert: 400,
  too_many_rules: 409, dry_run_required: 409, dry_run_failed: 409, not_enabled: 409, automation_disabled: 409,
};

/** h: db, s, method, p, req, res, json, fail, body, limited, room, alerts, automations, now */
export async function handleAdminAutomationRoutes(h) {
  const {db, s, method, p, req, res, json, fail, body, limited, room, alerts, automations, now} = h;
  const rule = p.match(/^\/api\/admin\/automation\/rules\/(rule-[a-f0-9-]+)(?:\/(dry-run|enable|disable|run|runs))?$/);
  const rules = p === '/api/admin/automation/rules';
  const templates = p === '/api/admin/automation/templates';
  const ack = p.match(/^\/api\/admin\/alerts\/(alert-[a-f0-9-]+)\/ack$/);
  const alertList = p === '/api/admin/alerts';
  const thresholds = p === '/api/admin/alerts/thresholds';
  const live = p === '/api/admin/live';
  if (!rule && !rules && !templates && !ack && !alertList && !thresholds && !live) return false;
  if (!s || s.learner_id) return fail(res, 401, 'sign_in_required'), true;
  if (!['ADMIN', 'MODERATOR'].includes(s.role)) return fail(res, 403, 'forbidden'), true;
  res.setHeader('Cache-Control', 'no-store');
  const fromError = e => { const status = Object.hasOwn(KNOWN, e?.code) ? KNOWN[e.code] : 0; if (status) return fail(res, status, e.code), true; throw e; };

  if (method === 'GET') {
    if (live) return json(res, 200, {overview: liveOverview({db, room, alerts, now}), alerts: alerts.list({open: true}).slice(0, 20)}), true;
    if (alertList) return json(res, 200, {alerts: alerts.list({open: true})}), true;
    if (thresholds) return json(res, 200, {thresholds: alerts.thresholds()}), true;
    if (templates) return json(res, 200, {templates: automations.templates()}), true;
    if (rules) return json(res, 200, {rules: automations.list()}), true;
    if (rule) {
      try { return json(res, 200, rule[2] === 'runs' ? {runs: automations.runs(rule[1])} : {rule: automations.get(rule[1])}), true; } catch (e) { return fromError(e); }
    }
    return false;
  }
  if (limited('automation-write:' + s.user_id, 60)) return fail(res, 429, 'rate_limited'), true;
  const b = method === 'DELETE' ? {} : (await body(req)) || {};
  try {
    if (ack && method === 'POST') return json(res, 200, alerts.ack(ack[1], s.user_id)), true;
    if (thresholds && method === 'PUT') return json(res, 200, {threshold: alerts.setThreshold(b.key, b.value, s.user_id)}), true;
    if (rules && method === 'POST') return json(res, 201, {rule: automations.create({template: b.template, name: b.name, params: b.params, intervalMin: b.intervalMin, actor: s.user_id})}), true;
    if (rule && method === 'PATCH' && !rule[2]) return json(res, 200, {rule: automations.update(rule[1], {name: b.name, params: b.params, intervalMin: b.intervalMin}, s.user_id)}), true;
    if (rule && method === 'DELETE' && !rule[2]) return json(res, 200, automations.remove(rule[1], s.user_id)), true;
    if (rule && method === 'POST' && rule[2] === 'dry-run') return json(res, 200, {result: automations.dryRun(rule[1], s.user_id)}), true;
    if (rule && method === 'POST' && rule[2] === 'enable') return json(res, 200, {rule: automations.enable(rule[1], s.user_id)}), true;
    if (rule && method === 'POST' && rule[2] === 'disable') return json(res, 200, {rule: automations.disable(rule[1], s.user_id)}), true;
    if (rule && method === 'POST' && rule[2] === 'run') return json(res, 200, {result: automations.runRule(rule[1], s.user_id)}), true;
  } catch (e) { return fromError(e); }
  return false;
}
