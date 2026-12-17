// T016 (P-63): the secrets vault. AES-256-GCM, the master key from the environment (never the database, never the code).
// A value is written once and never read back by any route: only last4 and metadata leave this module. The one function that
// returns a plaintext is resolve(), used inside the server by the providers.
import {createCipheriv, createDecipheriv, randomBytes, randomUUID} from 'node:crypto';

export const SECRET_PROVIDERS = Object.freeze(['ai', 'email', 'payments', 'voice', 'storage', 'other']);
export const OVERLAP_MS = 24 * 3600 * 1000;
/** A switched-off value keeps only its metadata row (no ciphertext) for this long, so the history stays readable; then the row goes. */
export const TOMBSTONE_MS = 30 * 24 * 3600 * 1000;
const NAME = /^[a-z0-9][a-z0-9_.-]{0,59}$/;
const MIN_LENGTH = 16, MAX_LENGTH = 4096;
const PUBLIC_COLUMNS = 'id,provider,name,last4,status,version,created_by,created_at,retire_at,last_test_at,last_test_ok,disabled_at';

/** Master key reader. One function, so AWS Secrets Manager or KMS can replace it later (decision D19). Returns a 32 byte Buffer or null. */
export function masterKey(env = process.env) {
  const raw = env.VAULT_MASTER_KEY;
  if (typeof raw !== 'string' || !raw) return null;
  // Strict: exactly 32 bytes in canonical base64 (43 characters and one '='). A key that only decodes to 32 bytes by accident is refused.
  if (!/^[A-Za-z0-9+/]{43}=$/.test(raw)) return null;
  return Buffer.from(raw, 'base64');
}

export function encrypt(key, plaintext, aad) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad));
  const ciphertext = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  return {ciphertext: ciphertext.toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64')};
}

export function decrypt(key, {ciphertext, iv, tag}, aad) {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]).toString('utf8');
}

const aadOf = row => row.provider + ':' + row.name + ':' + row.version;
const problem = code => Object.assign(new Error(code), {code});

/**
 * createVault({db, key, now, testers}).
 * testers: {provider: async ({name, value}) => ({ok, detail?})}. A provider without a tester can be activated only with an explicit "untested" confirmation.
 */
export function createVault({db, key, now = () => new Date().toISOString(), testers = {}, warn = (...a) => console.warn(...a)}) {
  // Values that could not be decrypted (wrong key, damaged row). Names only, never a value. The status route shows this as 'degraded'.
  const broken = new Set();
  const available = () => !!key;
  const need = () => { if (!key) throw problem('vault_not_configured'); };
  const get = id => db.prepare('SELECT * FROM secrets WHERE id=?').get(id);
  const meta = id => db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM secrets WHERE id=?`).get(id);
  const row = (provider, name, status) => db.prepare('SELECT * FROM secrets WHERE provider=? AND name=? AND status=? ORDER BY version DESC LIMIT 1').get(provider, name, status);

  function check(provider, name, value) {
    if (!SECRET_PROVIDERS.includes(provider)) throw problem('invalid_provider');
    if (typeof name !== 'string' || !NAME.test(name)) throw problem('invalid_name');
    if (typeof value !== 'string' || value.length < MIN_LENGTH || value.length > MAX_LENGTH || /[\r\n\0]/.test(value)) throw problem('invalid_value');
  }

  function insert(provider, name, value, status, actor) {
    const version = (db.prepare('SELECT max(version) AS v FROM secrets WHERE provider=? AND name=?').get(provider, name).v || 0) + 1;
    const id = 'secret-' + randomUUID();
    const sealed = encrypt(key, value, provider + ':' + name + ':' + version);
    db.prepare('INSERT INTO secrets(id,provider,name,ciphertext,iv,tag,last4,status,version,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, provider, name, sealed.ciphertext, sealed.iv, sealed.tag, value.slice(-4), status, version, actor, now());
    return id;
  }

  // Overwrites the ciphertext, so a switched-off value cannot be read again even from a copy of the database made later.
  const wipe = (where, ...args) => db.prepare(`UPDATE secrets SET status='DISABLED', ciphertext='', iv='', tag='', disabled_at=COALESCE(disabled_at, ?) WHERE ${where}`).run(now(), ...args);

  const inTransaction = fn => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { if (db.isTransaction) db.exec('ROLLBACK'); throw e; } };

  return {
    available,
    degraded: () => [...broken],
    list: () => db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM secrets ORDER BY provider,name,version DESC`).all(),
    get: meta,

    /** First value for a provider and name. A second value goes through rotate(). */
    create({provider, name, value, actor}) {
      need(); check(provider, name, value);
      return inTransaction(() => {
        if (row(provider, name, 'ACTIVE') || row(provider, name, 'PENDING')) throw problem('exists');
        return meta(insert(provider, name, value, 'ACTIVE', actor));
      });
    },

    /** A new value waits as PENDING. The active one keeps serving until activate(). */
    rotate({provider, name, value, actor}) {
      need(); check(provider, name, value);
      return inTransaction(() => {
        if (!row(provider, name, 'ACTIVE')) throw problem('no_active_secret');
        wipe("provider=? AND name=? AND status='PENDING'", provider, name);
        return meta(insert(provider, name, value, 'PENDING', actor));
      });
    },

    async test(id) {
      need();
      const r = get(id);
      if (!r) throw problem('not_found');
      const tester = testers[r.provider];
      if (!tester) return {id, ok: null, reason: 'no_tester'};
      let ok = false;
      try { const out = await tester({provider: r.provider, name: r.name, value: decrypt(key, r, aadOf(r))}); ok = out?.ok === true; } catch { ok = false; }
      db.prepare('UPDATE secrets SET last_test_at=?, last_test_ok=? WHERE id=?').run(now(), ok ? 1 : 0, id);
      return {id, ok};
    },

    /** PENDING becomes ACTIVE after a passed test (or an explicit untested confirmation); the old value is kept 24 hours, switched off. */
    activate(id, {untested = false} = {}) {
      need();
      return inTransaction(() => {
        const r = get(id);
        if (!r) throw problem('not_found');
        if (r.status !== 'PENDING') throw problem('not_pending');
        if (r.last_test_ok !== 1 && !(untested === true && r.last_test_ok === null)) throw problem(r.last_test_ok === 0 ? 'test_failed' : 'test_required');
        const at = now();
        db.prepare("UPDATE secrets SET status='RETIRING', retire_at=? WHERE provider=? AND name=? AND status='ACTIVE'").run(new Date(Date.parse(at) + OVERLAP_MS).toISOString(), r.provider, r.name);
        db.prepare("UPDATE secrets SET status='ACTIVE' WHERE id=?").run(id);
        return meta(id);
      });
    },

    /** Within the 24 hours the previous value can be brought back. */
    restore(id) {
      need();
      return inTransaction(() => {
        const r = get(id);
        if (!r) throw problem('not_found');
        if (r.status !== 'RETIRING' || !r.retire_at || Date.parse(r.retire_at) <= Date.parse(now())) throw problem('not_restorable');
        db.prepare("UPDATE secrets SET status='RETIRING', retire_at=? WHERE provider=? AND name=? AND status='ACTIVE'").run(new Date(Date.parse(now()) + OVERLAP_MS).toISOString(), r.provider, r.name);
        db.prepare("UPDATE secrets SET status='ACTIVE', retire_at=NULL WHERE id=?").run(id);
        return meta(id);
      });
    },

    /** Switching off the ACTIVE value stops the provider, so it needs confirm:true. The value is wiped; the metadata row stays for the retention time. */
    disable(id, {confirm = false} = {}) {
      need();
      const r = get(id);
      if (!r) throw problem('not_found');
      if (r.status === 'ACTIVE' && confirm !== true) throw problem('confirm_required');
      wipe('id=?', id);
      broken.delete(r.provider + ':' + r.name);
      return meta(id);
    },

    /** A value whose overlap window ended is wiped; a switched-off row is deleted only after the retention time. Returns how many rows went. */
    sweep() {
      const at = now();
      const wiped = wipe("status='RETIRING' AND retire_at<=?", at).changes;
      return wiped + db.prepare("DELETE FROM secrets WHERE status='DISABLED' AND disabled_at<=?").run(new Date(Date.parse(at) - TOMBSTONE_MS).toISOString()).changes;
    },

    /** The plaintext of the active value, for the providers inside the server. Never sent to a client. Null when there is none or the vault is off. */
    resolve(provider, name) {
      if (!key) return null;
      const r = row(provider, name, 'ACTIVE');
      if (!r) return null;
      try { return decrypt(key, r, aadOf(r)); } catch {
        if (!broken.has(provider + ':' + name)) { broken.add(provider + ':' + name); warn('vault_decrypt_failed', provider + ':' + name + ' v' + r.version); }
        return null;
      }
    },
  };
}
