// T016 (P-63): staff two-factor (TOTP, RFC 6238) with otplib. The shared secret is stored encrypted with the vault master key.
// A code is accepted one time only (the time step is remembered), within one step either side.
import {generateSecret, generateURI, verify} from 'otplib';
import {encrypt, decrypt} from './vault.mjs';

export const ISSUER = 'USAM Kids';
const CODE = /^\d{6}$/;
const aad = userId => 'totp:' + userId;
const problem = code => Object.assign(new Error(code), {code});

export function createTotp({db, key, now = () => new Date().toISOString()}) {
  const row = userId => db.prepare('SELECT * FROM staff_totp WHERE user_id=?').get(userId);
  const need = () => { if (!key) throw problem('two_factor_not_configured'); };
  return {
    available: () => !!key,
    enrolled: userId => !!row(userId)?.confirmed_at,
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
    /** True for a good, unused code. A used or old code is false. */
    async check(userId, code, {confirm = false} = {}) {
      need();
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
    },
    reset: userId => db.prepare('DELETE FROM staff_totp WHERE user_id=?').run(userId).changes,
  };
}
