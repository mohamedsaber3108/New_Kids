// T016 (P-63): staff security routes. Two-factor, step-up and the secrets vault. Every response here is metadata only:
// a stored secret value is never returned. The second-factor secret is shown one time, at setup, to be added to an authenticator app.
// The permission matrix (server/engines/admin/permissions.mjs) already decided who may reach these paths; this module checks step-up and rate limits.

const STEP_UP_MS = 5 * 60 * 1000;
const VAULT_STATUS = {vault_not_configured: 503, two_factor_not_configured: 503, not_found: 404, exists: 409, no_active_secret: 409, not_pending: 409, test_required: 409, test_failed: 409, not_restorable: 409, already_enrolled: 409};

import {sectionsFor} from '../engines/admin/permissions.mjs';

export const stepUpActive = (db, userId, at = Date.now()) => (db.prepare('SELECT until_ms FROM staff_stepup WHERE user_id=?').get(userId)?.until_ms || 0) > at;

/** h: db, s, method, p, req, res, json, fail, body, limited, audit, now, vault, totp, passwordMatches, flagOn, staffRole */
export async function handleAdminSecurityRoutes(h) {
  const {db, s, method, p, req, res, json, fail, body, limited, audit, vault, totp, passwordMatches, flagOn} = h;
  const security = p.startsWith('/api/admin/security/');
  const secrets = p === '/api/admin/secrets' || p.startsWith('/api/admin/secrets/');
  const resetTotp = p.match(/^\/api\/admin\/staff\/([^/]+)\/totp\/reset$/);
  if (!security && !secrets && !resetTotp) return false;
  if (!s || s.learner_id) return fail(res, 401, 'sign_in_required'), true;
  if (!['ADMIN', 'MODERATOR'].includes(s.role)) return fail(res, 403, 'forbidden'), true;
  if (method !== 'GET' && limited('admin-security:' + s.user_id, 60)) return fail(res, 429, 'rate_limited'), true;
  const requireStepUp = () => { if (stepUpActive(db, s.user_id)) return true; fail(res, 403, 'step_up_required'); return false; };
  const fromError = e => { const status = VAULT_STATUS[e?.code]; if (status) return fail(res, status, e.code), true; if (e?.code) return fail(res, 400, e.code), true; throw e; };

  if (security) {
    if (method === 'GET' && p === '/api/admin/security/status') {
      const user = db.prepare('SELECT email FROM users WHERE id=?').get(s.user_id);
      const until = db.prepare('SELECT until_ms FROM staff_stepup WHERE user_id=?').get(s.user_id)?.until_ms || 0;
      return json(res, 200, {email: user?.email, staffRole: h.staffRole(s), twoFactor: {available: totp.available(), enrolled: totp.enrolled(s.user_id), required: flagOn('STAFF_2FA_REQUIRED')}, stepUp: {active: until > Date.now(), until: until > Date.now() ? new Date(until).toISOString() : null}, vault: {available: vault.available()}, sections: sectionsFor(h.staffRole(s))}), true;
    }
    if (method === 'POST' && p === '/api/admin/security/totp/setup') {
      try {
        const user = db.prepare('SELECT email FROM users WHERE id=?').get(s.user_id);
        const made = totp.setup(s.user_id, user.email);
        audit(s.user_id, 'TWO_FACTOR_SETUP_STARTED', 'user', s.user_id);
        return json(res, 200, made), true;
      } catch (e) { return fromError(e); }
    }
    if (method === 'POST' && p === '/api/admin/security/totp/confirm') {
      if (limited('totp:' + s.user_id, 10)) return fail(res, 429, 'rate_limited'), true;
      const b = await body(req);
      try {
        if (!(await totp.check(s.user_id, String(b?.code ?? ''), {confirm: true}))) return fail(res, 400, 'invalid_code'), true;
        audit(s.user_id, 'TWO_FACTOR_ENROLLED', 'user', s.user_id);
        return json(res, 200, {enrolled: true}), true;
      } catch (e) { return fromError(e); }
    }
    if (method === 'POST' && p === '/api/admin/security/totp/disable') {
      if (limited('totp:' + s.user_id, 10)) return fail(res, 429, 'rate_limited'), true;
      if (flagOn('STAFF_2FA_REQUIRED')) return fail(res, 409, 'two_factor_required'), true;
      const b = await body(req);
      const user = db.prepare('SELECT password_hash FROM users WHERE id=?').get(s.user_id);
      if (!(await passwordMatches(String(b?.password ?? ''), user.password_hash))) return fail(res, 401, 'invalid_credentials'), true;
      try { if (!(await totp.check(s.user_id, String(b?.code ?? '')))) return fail(res, 400, 'invalid_code'), true; } catch (e) { return fromError(e); }
      totp.reset(s.user_id);
      audit(s.user_id, 'TWO_FACTOR_DISABLED', 'user', s.user_id);
      return json(res, 200, {enrolled: false}), true;
    }
    if (method === 'POST' && p === '/api/admin/security/step-up') {
      if (limited('stepup:' + s.user_id, 6)) return fail(res, 429, 'rate_limited'), true;
      const b = await body(req);
      const user = db.prepare('SELECT password_hash FROM users WHERE id=?').get(s.user_id);
      if (!(await passwordMatches(String(b?.password ?? ''), user.password_hash))) return fail(res, 401, 'invalid_credentials'), true;
      try { if (totp.enrolled(s.user_id) && !(await totp.check(s.user_id, String(b?.code ?? '')))) return fail(res, 400, 'invalid_code'), true; } catch (e) { return fromError(e); }
      const until = Date.now() + STEP_UP_MS;
      db.prepare('INSERT INTO staff_stepup(user_id,until_ms) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET until_ms=excluded.until_ms').run(s.user_id, until);
      audit(s.user_id, 'STEP_UP', 'user', s.user_id);
      return json(res, 200, {until: new Date(until).toISOString()}), true;
    }
    return false;
  }

  if (resetTotp) {
    if (method !== 'POST') return false;
    if (!requireStepUp()) return true;
    const target = db.prepare("SELECT id FROM users WHERE id=? AND role IN ('ADMIN','MODERATOR')").get(resetTotp[1]);
    if (!target) return fail(res, 404, 'staff_not_found'), true;
    if (target.id === s.user_id) return fail(res, 409, 'use_disable'), true;
    totp.reset(target.id);
    audit(s.user_id, 'TWO_FACTOR_RESET', 'user', target.id);
    return json(res, 200, {reset: true}), true;
  }

  // ---- secrets (permission secrets.manage, top roles only) ----
  if (method === 'GET' && p === '/api/admin/secrets') return json(res, 200, {vaultAvailable: vault.available(), secrets: vault.list()}), true;
  const act = p.match(/^\/api\/admin\/secrets\/(secret-[a-f0-9-]+)\/(test|activate|restore|disable)$/);
  const rotate = p === '/api/admin/secrets/rotate';
  if (method === 'POST' && (p === '/api/admin/secrets' || rotate)) {
    if (!requireStepUp()) return true;
    const b = await body(req);
    try {
      const made = rotate ? vault.rotate({provider: b?.provider, name: b?.name, value: b?.value, actor: s.user_id}) : vault.create({provider: b?.provider, name: b?.name, value: b?.value, actor: s.user_id});
      audit(s.user_id, rotate ? 'SECRET_ROTATION_STARTED' : 'SECRET_CREATED', 'secret', made.id);
      return json(res, 201, {secret: made}), true;
    } catch (e) { return fromError(e); }
  }
  if (method === 'POST' && act) {
    const [, id, what] = act;
    if (what === 'test') {
      if (limited('secret-test:' + s.user_id, 10)) return fail(res, 429, 'rate_limited'), true;
      try { const out = await vault.test(id); audit(s.user_id, 'SECRET_TESTED', 'secret', id); return json(res, 200, out), true; } catch (e) { return fromError(e); }
    }
    if (!requireStepUp()) return true;
    const b = what === 'activate' ? await body(req) : {};
    try {
      const out = what === 'activate' ? vault.activate(id, {untested: b?.untested === true}) : what === 'restore' ? vault.restore(id) : vault.disable(id);
      audit(s.user_id, 'SECRET_' + (what === 'activate' ? 'ACTIVATED' : what === 'restore' ? 'RESTORED' : 'DISABLED'), 'secret', id);
      return json(res, 200, {secret: out}), true;
    } catch (e) { return fromError(e); }
  }
  return false;
}
