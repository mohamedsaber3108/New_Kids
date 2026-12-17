// T016 (P-63): staff two-factor (TOTP, RFC 6238) with otplib. The shared secret is stored encrypted with a key derived from the vault master key.
// A code is accepted one time only (the time step is remembered), within one step either side.
// Wrong codes and wrong passwords share one counter per person (staff_2fa_attempts): 5 free tries, then a growing lock.
import {hkdfSync} from 'node:crypto';
import {generateSecret, generateURI, verify} from 'otplib';
import {encrypt, decrypt} from './vault.mjs';

export const ISSUER = 'USAM Kids';
export const FREE_TRIES = 5, LOCK_BASE_MS = 30000, LOCK_MAX_MS = 3600000, DECAY_MS = 24 * 3600 * 1000;
const CODE = /^\d{6}$/;
const aad = userId => 'totp:' + userId;
const problem = code => Object.assign(new Error(code), {code});
/** 30 s after the sixth failure, doubling with each further one, up to one hour. */
const lockFor = failures => Math.min(LOCK_MAX_MS, LOCK_BASE_MS * 2 ** Math.min(failures - FREE_TRIES - 1, 20));

export function createTotp({db, key: masterKey, now = () => new Date().toISOString(), clock = Date.now}) {
  // A separate key for the second factor, derived from the master key, so the vault and TOTP never use the same key bytes.
  const key = masterKey ? Buffer.from(hkdfSync('sha256', masterKey, Buffer.alloc(0), 'usam-kids:totp:v1', 32)) : null;
  const row = userId => db.prepare('SELECT * FROM staff_totp WHERE user_id=?').get(userId);
  const need = () => { if (!key) throw problem('two_factor_not_configured'); };

  const api = {
    available: () => !!key,
    enrolled: userId => !!row(userId)?.confirmed_at,
    /** Milliseconds this person must still wait (0 when not locked). */
    lockedFor(userId) {
      const until = db.prepare('SELECT locked_until_ms FROM staff_2fa_attempts WHERE user_id=?').get(userId)?.locked_until_ms || 0;
      return Math.max(0, until - clock());
    },
    /** Counts one wrong password or code. Returns the new number of failures. */
    recordFailure(userId) {
      const prev = db.prepare('SELECT failures, last_failure_ms FROM staff_2fa_attempts WHERE user_id=?').get(userId);
      // Old failures fade: nothing counted in the last 24 hours means a fresh start.
      const stale = prev && prev.last_failure_ms < clock() - DECAY_MS;
      const failures = (prev && !stale ? prev.failures : 0) + 1;
      const until = failures > FREE_TRIES ? clock() + lockFor(failures) : 0;
      db.prepare('INSERT INTO staff_2fa_attempts(user_id,failures,locked_until_ms,last_failure_ms) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET failures=excluded.failures,locked_until_ms=excluded.locked_until_ms,last_failure_ms=excluded.last_failure_ms').run(userId, failures, until, clock());
      return failures;
    },
    clearFailures: userId => db.prepare('DELETE FROM staff_2fa_attempts WHERE user_id=?').run(userId).changes,
    /** Starts (or restarts) enrolment. The secret and the link are returned this one time so the person can add them to an authenticator app. */
    setup(userId, email) {
      need();
      if (row(userId)?.confirmed_at) throw problem('already_enrolled');
      const secret = generateSecret();
      const sealed = encrypt(key, secret, aad(userId));
      db.prepare('INSERT INTO staff_totp(user_id,secret_enc,iv,tag,confirmed_at,last_step,created_at) VALUES(?,?,?,?,NULL,0,?) ON CONFLICT(user_id) DO UPDATE SET secret_enc=excluded.secret_enc,iv=excluded.iv,tag=excluded.tag,confirmed_at=NULL,last_step=0,created_at=excluded.created_at')
        .run(userId, sealed.ciphertext, sealed.iv, sealed.tag, now());
      return {secret, otpauthUri: generateURI({issuer: ISSUER, label: email, secret})};
    },
    /** True for a good, unused code. A used or old code is false and counts as a failure. During a lock it throws two_factor_locked. */
    async check(userId, code, {confirm = false} = {}) {
      need();
      if (api.lockedFor(userId) > 0) throw problem('two_factor_locked');
      const ok = await verifyOnce(userId, code, confirm);
      if (ok) api.clearFailures(userId); else api.recordFailure(userId);
      return ok;
    },
    /** Removes the second factor and the failure counter of one person. */
    reset(userId) { api.clearFailures(userId); return db.prepare('DELETE FROM staff_totp WHERE user_id=?').run(userId).changes; },
  };

  async function verifyOnce(userId, code, confirm) {
    const r = row(userId);
    if (!r || (!confirm && !r.confirmed_at) || (confirm && r.confirmed_at)) return false;
    if (typeof code !== 'string' || !CODE.test(code)) return false;
    let secret;
    try { secret = decrypt(key, {ciphertext: r.secret_enc, iv: r.iv, tag: r.tag}, aad(userId)); } catch { return false; }
    const result = await verify({secret, token: code, epochTolerance: 30});
    if (!result?.valid || !(result.timeStep > r.last_step)) return false;
    // The step is recorded first and only moves forward, so two requests with the same code cannot both pass.
    const moved = db.prepare('UPDATE staff_totp SET last_step=?' + (confirm ? ', confirmed_at=?' : '') + ' WHERE user_id=? AND last_step<?').run(...[result.timeStep, ...(confirm ? [now()] : []), userId, result.timeStep]);
    return moved.changes === 1;
  }
  return api;
}
