// T016 break-glass, run by the owner on the server when the only OWNER lost the authenticator (or the VAULT_MASTER_KEY changed).
// Usage: DB_FILE=/data/kids.db node scripts/reset-staff-2fa.mjs owner@example.com
// It removes that person's second factor, step-up, wrong-code counter and sessions, and writes one audit row. Nothing else changes.
// Take a backup first (server/backup.mjs). The person signs in with the password and enrols again.
import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';

const file = resolve(process.env.DB_FILE || '/data/kids.db');
const email = String(process.argv[2] || '').trim().toLowerCase();
if (!email || !existsSync(file)) {
  console.error('Usage: DB_FILE=/data/kids.db node scripts/reset-staff-2fa.mjs <staff email> (the database file must exist)');
  process.exit(1);
}
const db = new DatabaseSync(file);
try {
  const user = db.prepare("SELECT id FROM users WHERE email=? AND role IN ('ADMIN','MODERATOR')").get(email);
  if (!user) { console.error('No staff account with that email.'); process.exit(2); }
  db.exec('BEGIN IMMEDIATE');
  db.prepare('DELETE FROM staff_totp WHERE user_id=?').run(user.id);
  db.prepare('DELETE FROM staff_stepup WHERE user_id=?').run(user.id);
  db.prepare('DELETE FROM staff_2fa_attempts WHERE user_id=?').run(user.id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
  const cols = db.prepare('PRAGMA table_info(audit)').all().map(c => c.name);
  if (cols.includes('id') && cols.includes('actor_id') && cols.includes('action')) {
    db.prepare('INSERT INTO audit(id,actor_id,action,target_type,target_id,created_at) VALUES(?,?,?,?,?,?)').run(randomUUID(), user.id, 'TWO_FACTOR_RESET_BREAK_GLASS', 'user', user.id, new Date().toISOString());
  }
  db.exec('COMMIT');
  console.log('Second factor removed for', email);
} catch (e) {
  try { db.exec('ROLLBACK'); } catch { /* no open transaction */ }
  console.error('Failed:', e.message);
  process.exit(3);
} finally { db.close(); }
