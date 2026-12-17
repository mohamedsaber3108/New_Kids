// T016 (P-63): staff security routes. Two-factor, step-up and the secrets vault. Every response here is metadata only:
// a stored secret value is never returned. The second-factor secret is shown one time, at setup, to be added to an authenticator app.
// The permission matrix (server/engines/admin/permissions.mjs) already decided who may reach these paths; this module checks step-up and rate limits.
// A step-up belongs to one session: it is stored with the hash of that session's token and is checked against it.

import {sectionsFor} from '../engines/admin/permissions.mjs';

const STEP_UP_MS = 5 * 60 * 1000;
// The only error codes this module turns into an answer. Anything else is a bug and goes up as a generic 500 (no detail leaves the server).
const KNOWN = {
  vault_not_configured: 503, two_factor_not_configured: 503, two_factor_locked: 429,
  not_found: 404, exists: 409, no_active_secret: 409, not_pending: 409, test_required: 409, test_failed: 409, not_restorable: 409, already_enrolled: 409,
  confirm_required: 400, invalid_provider: 400, invalid_name: 400, invalid_value: 400, invalid_code: 400,
};

export const stepUpActive = (db, userId, sessionHash, at = Date.now()) => !!sessionHash && (db.prepare('SELECT until_ms FROM staff_stepup WHERE user_id=? AND session_hash=?').get(userId, sessionHash)?.until_ms || 0) > at;
export const clearStepUp = (db, userId) => db.prepare('DELETE FROM staff_stepup WHERE user_id=?').run(userId).changes;

/** h: db, s, method, p, req, res, json, fail, body, limited, audit, vault, totp, passwordMatches, flagOn, staffRole */
export async function handleAdminSecurityRoutes(h) {
  const {db, s, method, p, req, res, json, fail, body, limited, audit, vault, totp, passwordMatches, flagOn} = h;
  const security = p.startsWith('/api/admin/security/');
  const secrets = p === '/api/admin/secrets' || p.startsWith('/api/admin/secrets/');
  const resetTotp = p.match(/^\/api\/admin\/staff\/([^/]+)\/totp\/reset$/);
  const flagsRoute = p.match(/^\/api\/admin\/control-flags(?:\/([A-Z0-9_]+))?$/);
  if (!security && !secrets && !resetTotp && !flagsRoute) return false;
  if (!s || s.learner_id) return fail(res, 401, 'sign_in_required'), true;
  if (!['ADMIN', 'MODERATOR'].includes(s.role)) return fail(res, 403, 'forbidden'), true;
  res.setHeader('Cache-Control', 'no-store');
  if (method !== 'GET' && limited('admin-security:' + s.user_id, 60)) return fail(res, 429, 'rate_limited'), true;
  const requireStepUp = () => { if (stepUpActive(db, s.user_id, s.session_hash)) return true; fail(res, 403, 'step_up_required'); return false; };
  const fromError = e => { const status = Object.hasOwn(KNOWN, e?.code) ? KNOWN[e.code] : 0; if (status) return fail(res, status, e.code), true; throw e; };
  const locked = () => { if (totp.lockedFor(s.user_id) > 0) { fail(res, 429, 'two_factor_locked'); return true; } return false; };
  // A wrong password or a wrong code: one shared counter, one audit row (no value is stored).
  const wrongPassword = action => { totp.recordFailure(s.user_id); audit(s.user_id, action, 'user', s.user_id); return fail(res, 401, 'invalid_credentials'), true; };
  const wrongCode = action => { audit(s.user_id, action, 'user', s.user_id); return fail(res, 400, 'invalid_code'), true; };
  const passwordOk = async password => {
    const user = db.prepare('SELECT password_hash FROM users WHERE id=?').get(s.user_id);
    return !!user && await passwordMatches(String(password ?? ''), user.password_hash);
  };

  if (security) {
    if (method === 'GET' && p === '/api/admin/security/status') {
      const user = db.prepare('SELECT email FROM users WHERE id=?').get(s.user_id);
      const active = stepUpActive(db, s.user_id, s.session_hash);
      const until = active ? db.prepare('SELECT until_ms FROM staff_stepup WHERE user_id=?').get(s.user_id).until_ms : 0;
      return json(res, 200, {email: user?.email, staffRole: h.staffRole(s), twoFactor: {available: totp.available(), enrolled: totp.enrolled(s.user_id), required: flagOn('STAFF_2FA_REQUIRED')}, stepUp: {active, until: active ? new Date(until).toISOString() : null}, vault: {available: vault.available(), degraded: vault.degraded()}, sections: sectionsFor(h.staffRole(s))}), true;
    }
    if (method === 'POST' && p === '/api/admin/security/totp/setup') {
      if (limited('totp-setup:' + s.user_id, 5)) return fail(res, 429, 'rate_limited'), true;
      if (locked()) return true;
      const b = await body(req);
      try {
        if (!totp.available()) return fail(res, 503, 'two_factor_not_configured'), true;
        if (!(await passwordOk(b?.password))) return wrongPassword('STEP_UP_FAILED');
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
        if (!(await totp.check(s.user_id, String(b?.code ?? ''), {confirm: true}))) return wrongCode('TWO_FACTOR_FAILED');
        audit(s.user_id, 'TWO_FACTOR_ENROLLED', 'user', s.user_id);
        return json(res, 200, {enrolled: true}), true;
      } catch (e) { return fromError(e); }
    }
    if (method === 'POST' && p === '/api/admin/security/totp/disable') {
      if (limited('totp:' + s.user_id, 10)) return fail(res, 429, 'rate_limited'), true;
      if (flagOn('STAFF_2FA_REQUIRED')) return fail(res, 409, 'two_factor_required'), true;
      if (locked()) return true;
      const b = await body(req);
      if (!(await passwordOk(b?.password))) return wrongPassword('STEP_UP_FAILED');
      try { if (!(await totp.check(s.user_id, String(b?.code ?? '')))) return wrongCode('TWO_FACTOR_FAILED'); } catch (e) { return fromError(e); }
      totp.reset(s.user_id);
      clearStepUp(db, s.user_id);
      audit(s.user_id, 'TWO_FACTOR_DISABLED', 'user', s.user_id);
      return json(res, 200, {enrolled: false}), true;
    }
    if (method === 'POST' && p === '/api/admin/security/step-up') {
      if (limited('stepup:' + s.user_id, 6)) return fail(res, 429, 'rate_limited'), true;
      if (locked()) return true;
      const b = await body(req);
      if (!(await passwordOk(b?.password))) return wrongPassword('STEP_UP_FAILED');
      try { if (totp.enrolled(s.user_id) && !(await totp.check(s.user_id, String(b?.code ?? '')))) return wrongCode('STEP_UP_FAILED'); } catch (e) { return fromError(e); }
      if (!s.session_hash) return fail(res, 401, 'sign_in_required'), true;
      const until = Date.now() + STEP_UP_MS;
      db.prepare('INSERT INTO staff_stepup(user_id,session_hash,until_ms) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET session_hash=excluded.session_hash,until_ms=excluded.until_ms').run(s.user_id, s.session_hash, until);
      audit(s.user_id, 'STEP_UP', 'user', s.user_id);
      return json(res, 200, {until: new Date(until).toISOString()}), true;
    }
    return false;
  }

  if (resetTotp) {
    if (method !== 'POST') return false;
    // Always needs a fresh step-up, whatever the flags say: this removes a person's second factor.
    if (!requireStepUp()) return true;
    const target = db.prepare("SELECT id FROM users WHERE id=? AND role IN ('ADMIN','MODERATOR')").get(resetTotp[1]);
    if (!target) return fail(res, 404, 'staff_not_found'), true;
    if (target.id === s.user_id) return fail(res, 409, 'use_disable'), true;
    totp.reset(target.id);
    // The person must sign in again, and any step-up they held ends.
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(target.id);
    clearStepUp(db, target.id);
    audit(s.user_id, 'TWO_FACTOR_RESET', 'user', target.id);
    return json(res, 200, {reset: true}), true;
  }

  // ---- control center flags (permission flags.manage, top roles only, step-up for a change) ----
  if (flagsRoute) {
    const keys = h.controlFlags || [];
    if (method === 'GET' && !flagsRoute[1]) return json(res, 200, {flags: keys.map(key => ({key, enabled: flagOn(key), updatedAt: db.prepare('SELECT updated_at FROM feature_flags WHERE key=?').get(key)?.updated_at || null}))}), true;
    if (method === 'PATCH' && flagsRoute[1]) {
      if (!keys.includes(flagsRoute[1])) return fail(res, 404, 'not_found'), true;
      if (!requireStepUp()) return true;
      const b = await body(req);
      if (typeof b?.enabled !== 'boolean') return fail(res, 400, 'invalid_flag'), true;
      if (db.prepare('UPDATE feature_flags SET enabled=?, updated_at=? WHERE key=?').run(b.enabled ? 1 : 0, h.now(), flagsRoute[1]).changes !== 1) return fail(res, 404, 'not_found'), true;
      // Turning short staff sessions ON also shortens the sessions staff already hold: none outlives two hours from now (the flag is for safety, so it must not wait for old cookies to expire).
      if (flagsRoute[1] === 'ADMIN_SHORT_SESSIONS' && b.enabled) db.prepare("UPDATE sessions SET expires_at=MIN(expires_at,?) WHERE learner_id IS NULL AND user_id IN (SELECT id FROM users WHERE role IN ('ADMIN','MODERATOR'))").run(Date.now() + 2 * 3600 * 1000);
      audit(s.user_id, 'FLAG_SET:' + flagsRoute[1] + ':' + (b.enabled ? 'on' : 'off'), 'feature_flag', flagsRoute[1]);
      return json(res, 200, {key: flagsRoute[1], enabled: b.enabled}), true;
    }
    return false;
  }

  // ---- secrets (permission secrets.manage, top roles only) ----
  if (method === 'GET' && p === '/api/admin/secrets') return json(res, 200, {vaultAvailable: vault.available(), degraded: vault.degraded(), secrets: vault.list()}), true;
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
    const b = what === 'activate' || what === 'disable' ? await body(req) : {};
    try {
      const out = what === 'activate' ? vault.activate(id, {untested: b?.untested === true}) : what === 'restore' ? vault.restore(id) : vault.disable(id, {confirm: b?.confirm === true});
      audit(s.user_id, 'SECRET_' + (what === 'activate' ? 'ACTIVATED' : what === 'restore' ? 'RESTORED' : 'DISABLED'), 'secret', id);
      return json(res, 200, {secret: out}), true;
    } catch (e) { return fromError(e); }
  }
  return false;
}
