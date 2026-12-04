// Versioned, ordered, idempotent SQLite migration runner for USAM Kids.
//
// Design goals (see docs/execution/PROGRESS.md, directive §7):
//  - NEVER destructive. Migrations only add/extend; they must be safe to run on an
//    existing production database that already contains the full v20 schema.
//  - Ordered and recorded. Each migration has an integer `version` and runs exactly
//    once; applied versions are recorded in `schema_migrations`.
//  - Transactional per migration. A failing migration rolls back and aborts the run
//    so the database is never left half-migrated.
//
// The initial schema created by server/db.mjs (openDatabase) remains the source of
// truth for the baseline tables. This runner layers versioned changes on top and,
// going forward, is the ONLY place new schema changes should be added.

/**
 * Ordered list of migrations. To add a schema change, append a new object with the
 * next integer version. Keep `up` idempotent where practical (IF NOT EXISTS, guards)
 * so re-running against partially-migrated databases is safe.
 *
 * Each `up` receives the open DatabaseSync handle and runs inside a transaction.
 */
export const migrations = [
  {
    version: 1,
    name: 'baseline_marker',
    // The baseline schema is created by openDatabase() with CREATE TABLE IF NOT EXISTS.
    // This migration intentionally performs no schema change; it only marks that the
    // baseline has been accounted for by the versioned system, so fresh and existing
    // databases converge on the same migration state.
    up() { /* no-op: baseline is owned by server/db.mjs */ },
  },
  {
    version: 2,
    name: 'provider_delivery_and_usage_logs',
    // Additive only. email_deliveries stores a SHA-256 of the recipient, never the address,
    // and never the verification/reset link. ai_usage records provider calls for cost and
    // abuse control without storing the child's message text.
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS email_deliveries(
          id TEXT PRIMARY KEY, template TEXT NOT NULL, recipient_hash TEXT NOT NULL,
          provider TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('SENT','FAILED')),
          attempts INTEGER NOT NULL, error TEXT, provider_message_id TEXT, created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS email_deliveries_created ON email_deliveries(created_at);
        CREATE TABLE IF NOT EXISTS ai_usage(
          id TEXT PRIMARY KEY, learner_id TEXT REFERENCES learners(id) ON DELETE CASCADE,
          provider TEXT NOT NULL, model TEXT, status TEXT NOT NULL CHECK(status IN ('OK','BLOCKED_INPUT','BLOCKED_OUTPUT','ERROR','LIMITED')),
          input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0,
          latency_ms INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS ai_usage_learner_day ON ai_usage(learner_id,created_at);
      `);
      // Guardian opt-in for live AI, default OFF. Guarded so re-runs are safe.
      if (!db.prepare('PRAGMA table_info(learner_controls)').all().some(c => c.name === 'live_ai_allowed'))
        db.exec('ALTER TABLE learner_controls ADD COLUMN live_ai_allowed INTEGER NOT NULL DEFAULT 0 CHECK(live_ai_allowed IN (0,1))');
    },
  },
  {
    version: 3,
    name: 'subscriptions_and_payment_events',
    // Provider-neutral. No card data is ever stored; only the provider's subscription reference.
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS subscriptions(
          id TEXT PRIMARY KEY, guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          provider TEXT NOT NULL, provider_ref TEXT NOT NULL, plan TEXT NOT NULL CHECK(plan IN ('FAMILY_MONTHLY','FAMILY_YEARLY')),
          status TEXT NOT NULL CHECK(status IN ('ACTIVE','PAST_DUE','CANCELED','EXPIRED')),
          current_period_end TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
          UNIQUE(provider, provider_ref)
        );
        CREATE INDEX IF NOT EXISTS subscriptions_guardian ON subscriptions(guardian_id,updated_at);
        CREATE TABLE IF NOT EXISTS payment_events(
          id TEXT PRIMARY KEY, provider TEXT NOT NULL, type TEXT NOT NULL,
          outcome TEXT NOT NULL, received_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 4,
    name: 'hint_events',
    // Hint-usage tracking (metadata only: no hint text, answers, or messages).
    // dedupe_key makes recording idempotent per learner:
    //   MISSION:<sessionId>:<questionIndex>   one count per question per learning session
    //   AGE_CHALLENGE:<id>:<UTC day>          one count per challenge per day
    //   CODE_CHALLENGE:<id>:<UTC day>         one count per challenge per day
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS hint_events(
          id TEXT PRIMARY KEY,
          learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
          source TEXT NOT NULL CHECK(source IN ('MISSION','AGE_CHALLENGE','CODE_CHALLENGE')),
          world TEXT NOT NULL, item_id TEXT NOT NULL, step INTEGER,
          session_id TEXT, dedupe_key TEXT NOT NULL, created_at TEXT NOT NULL,
          UNIQUE(learner_id, dedupe_key)
        );
        CREATE INDEX IF NOT EXISTS hint_events_learner_time ON hint_events(learner_id, created_at);
      `);
    },
  },
  {
    version: 5,
    name: 'learner_grade',
    // Order 019 6.1: optional school grade per child (1-10, see src/grades.js). Additive and nullable:
    // existing children keep NULL until a guardian sets it. Guarded so re-runs are safe.
    up(db) {
      if (!db.prepare('PRAGMA table_info(learners)').all().some(c => c.name === 'grade'))
        db.exec('ALTER TABLE learners ADD COLUMN grade INTEGER CHECK(grade BETWEEN 1 AND 10)');
    },
    // Down: remove only the grade column; every other learner field and row is kept.
    // Needs SQLite 3.35+ (node:24-alpine ships 3.5x). Run only through rollbackMigration().
    down(db) {
      if (db.prepare('PRAGMA table_info(learners)').all().some(c => c.name === 'grade'))
        db.exec('ALTER TABLE learners DROP COLUMN grade');
    },
  },
  {
    version: 6,
    name: 'audit_read_index',
    // ADM-03: index for the 10-minute repeat check on staff reads (actor, action, target, time).
    // Additive only; no row changes.
    up(db) {
      db.exec('CREATE INDEX IF NOT EXISTS audit_read_dedupe ON audit(actor_id,action,target_type,target_id,created_at)');
    },
    // Down: drop only the index; every audit row is kept.
    down(db) {
      db.exec('DROP INDEX IF EXISTS audit_read_dedupe');
    },
  },
  {
    version: 7,
    name: 'users_staff_roles_check',
    // ADM-02 step 1: data step only, no feature code. Widens the users.role CHECK so the staff roles
    // SUPER_ADMIN, CONTENT_EDITOR, SAFETY_MODERATOR and SUPPORT can be stored later.
    // SQLite cannot change a CHECK with ALTER TABLE. Widening a CHECK does not change the on-disk
    // format, so the SQLite-documented way is used: edit only the stored CREATE TABLE text (writable
    // schema), bump schema_version, then run integrity_check. No row is copied or moved: every row,
    // column, rowid and foreign key stays exactly as it was. Runs in the runner's one transaction.
    // Idempotent: a table that already has the wide CHECK is left alone.
    up(db) {
      swapUsersRoleCheck(db, USERS_ROLE_CHECK_OLD, USERS_ROLE_CHECK_NEW);
    },
    // Down: back to the three-role CHECK. Refuses (and changes nothing) if any user already holds
    // one of the new roles, because that row would break the old CHECK.
    down(db) {
      const extra = db.prepare("SELECT count(*) AS n FROM users WHERE role NOT IN ('GUARDIAN','MODERATOR','ADMIN')").get().n;
      if (extra) throw new Error(`${extra} user(s) hold a role the old CHECK does not allow`);
      swapUsersRoleCheck(db, USERS_ROLE_CHECK_NEW, USERS_ROLE_CHECK_OLD);
    },
  },
];

export const USERS_ROLE_CHECK_OLD = "CHECK(role IN ('GUARDIAN','MODERATOR','ADMIN'))";
export const USERS_ROLE_CHECK_NEW = "CHECK(role IN ('GUARDIAN','MODERATOR','ADMIN','SUPER_ADMIN','CONTENT_EDITOR','SAFETY_MODERATOR','SUPPORT'))";

// Swap one role CHECK for another in the stored users definition. No-op when the target is already there.
function swapUsersRoleCheck(db, from, to) {
  const table = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (!table) throw new Error('users table missing');
  if (table.sql.includes(to)) return;
  if (table.sql.split(from).length !== 2) throw new Error('users table has an unexpected role CHECK');
  const version = db.prepare('PRAGMA schema_version').get().schema_version;
  db.exec('PRAGMA writable_schema=ON');
  try {
    db.prepare("UPDATE sqlite_master SET sql=? WHERE type='table' AND name='users'").run(table.sql.replace(from, to));
    db.exec(`PRAGMA schema_version=${version + 1}`);
  } finally {
    db.exec('PRAGMA writable_schema=OFF');
  }
  const check = db.prepare('PRAGMA integrity_check').all().map(r => r.integrity_check);
  if (check.length !== 1 || check[0] !== 'ok') throw new Error('integrity_check failed: ' + check.join('; '));
}

function ensureMigrationsTable(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations(
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );`);
}

function appliedVersions(db) {
  ensureMigrationsTable(db);
  return new Set(db.prepare('SELECT version FROM schema_migrations').all().map(r => r.version));
}

/**
 * Apply all pending migrations in order. Returns the list of versions applied in
 * this run. Safe to call on every boot; already-applied migrations are skipped.
 */
export function runMigrations(db, { log = () => {} } = {}) {
  ensureMigrationsTable(db);
  const done = appliedVersions(db);
  const ordered = [...migrations].sort((a, b) => a.version - b.version);
  const applied = [];
  for (const migration of ordered) {
    if (done.has(migration.version)) continue;
    db.exec('BEGIN');
    try {
      migration.up(db);
      db.prepare('INSERT INTO schema_migrations(version,name,applied_at) VALUES(?,?,?)')
        .run(migration.version, migration.name, new Date().toISOString());
      db.exec('COMMIT');
      applied.push(migration.version);
      log(`migration ${migration.version} (${migration.name}) applied`);
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`migration ${migration.version} (${migration.name}) failed: ${err.message}`);
    }
  }
  return applied;
}

/**
 * Roll back ONE applied migration that has a down step, in a transaction, and remove its
 * schema_migrations row so the next boot can apply it again. Never called on boot.
 */
export function rollbackMigration(db, version) {
  const migration = migrations.find(m => m.version === version);
  if (!migration || typeof migration.down !== 'function') throw new Error(`migration ${version} has no down step`);
  if (!appliedVersions(db).has(version)) return false;
  db.exec('BEGIN');
  try {
    migration.down(db);
    db.prepare('DELETE FROM schema_migrations WHERE version=?').run(version);
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw new Error(`rollback of migration ${version} (${migration.name}) failed: ${err.message}`);
  }
}

/** Report current migration state without changing anything. */
export function migrationStatus(db) {
  const done = appliedVersions(db);
  return migrations
    .slice()
    .sort((a, b) => a.version - b.version)
    .map(m => ({ version: m.version, name: m.name, applied: done.has(m.version) }));
}
