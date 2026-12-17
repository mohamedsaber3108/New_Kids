// T017 (P-67): engine room routes. The permission matrix (server/engines/admin/permissions.mjs) already decided who may reach these paths
// (engines.read for GET, engines.manage for writes: ADMIN and the top roles). Every write needs a written reason and is audited by the engine room.
import {completeness} from '../engines/admin/engine-room.mjs';

const KNOWN = {not_found: 404, reason_required: 400, invalid_config: 400, invalid_error_code: 400};

/** h: s, method, p, req, res, json, fail, body, limited, room */
export async function handleAdminEngineRoutes(h) {
  const {s, method, p, req, res, json, fail, body, limited, room} = h;
  const match = p.match(/^\/api\/admin\/engines(?:\/(E\d\d))?(?:\/(pause|resume|config|config\/rollback))?$/);
  if (!match) return false;
  if (!s || s.learner_id) return fail(res, 401, 'sign_in_required'), true;
  if (!['ADMIN', 'MODERATOR'].includes(s.role)) return fail(res, 403, 'forbidden'), true;
  res.setHeader('Cache-Control', 'no-store');
  const [, id, action] = match;
  const fromError = e => { const status = Object.hasOwn(KNOWN, e?.code) ? KNOWN[e.code] : 0; if (status) return fail(res, status, e.code), true; throw e; };

  if (!id) {
    if (method !== 'GET') return false;
    return json(res, 200, {engines: room.cards(), completeness: completeness()}), true;
  }
  if (method === 'GET' && !action) {
    try { room.config(id); return json(res, 200, {engine: room.card(id), configHistory: room.configHistory(id)}), true; } catch (e) { return fromError(e); }
  }
  if (method !== 'POST' && !(method === 'PUT' && action === 'config')) return false;
  if (limited('engine-write:' + s.user_id, 120)) return fail(res, 429, 'rate_limited'), true;
  const b = (await body(req)) || {};
  try {
    if (action === 'pause') return json(res, 200, {engine: room.pause(id, {actor: s.user_id, reason: b.reason})}), true;
    if (action === 'resume') return json(res, 200, {engine: room.resume(id, {actor: s.user_id, reason: b.reason})}), true;
    if (action === 'config' && method === 'PUT') return json(res, 200, {config: room.setConfig(id, b.values, {actor: s.user_id, reason: b.reason}), engine: room.card(id)}), true;
    if (action === 'config/rollback') return json(res, 200, {config: room.rollbackConfig(id, b.version, {actor: s.user_id, reason: b.reason}), engine: room.card(id)}), true;
  } catch (e) { return fromError(e); }
  return false;
}
