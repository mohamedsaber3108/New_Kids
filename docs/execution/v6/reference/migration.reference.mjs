// Reference for VP-12: from the tables of migration 30 to the data-driven catalogue. Use the next free migration number.
// SQLite cannot change a CHECK, so `plans`, `orders` and `plan_grants` are rebuilt with their rows. Foreign keys are off
// during the rebuild (the PRAGMA has no effect inside a transaction) and checked before the commit.
export function up(db, seed, at = new Date().toISOString()) {
  db.exec('PRAGMA foreign_keys=OFF');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(`
    CREATE TABLE catalog_versions(id INTEGER PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('DRAFT','PUBLISHED','ARCHIVED')),
      body_json TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL, created_by TEXT, published_at TEXT, published_by TEXT);
    CREATE UNIQUE INDEX one_published ON catalog_versions(status) WHERE status='PUBLISHED';

    CREATE TABLE plans_new(id TEXT PRIMARY KEY CHECK(id GLOB '[A-Z]*' AND length(id) BETWEEN 2 AND 24),
      name_ar TEXT NOT NULL, name_en TEXT NOT NULL, legacy INTEGER NOT NULL DEFAULT 0 CHECK(legacy IN (0,1)),
      max_children INTEGER, sort INTEGER NOT NULL);
    INSERT INTO plans_new SELECT id,name_ar,name_en,CASE id WHEN 'FREE' THEN 0 ELSE 1 END,max_children,sort FROM plans;

    CREATE TABLE orders_new(id TEXT PRIMARY KEY, guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_id TEXT REFERENCES plans(id), period TEXT NOT NULL CHECK(period IN ('MONTH','YEAR')),
      amount_minor INTEGER NOT NULL CHECK(amount_minor > 0), currency TEXT NOT NULL CHECK(length(currency)=3),
      exponent INTEGER NOT NULL DEFAULT 2 CHECK(exponent BETWEEN 0 AND 3),
      country TEXT NOT NULL DEFAULT 'EG', catalog_version INTEGER REFERENCES catalog_versions(id), quote_json TEXT,
      status TEXT NOT NULL CHECK(status IN ('CREATED','PAID','FAILED','CANCELED','REVIEW','REFUND_PENDING','REFUNDED')),
      provider TEXT NOT NULL, gateway_session_id TEXT, gateway_txn_id TEXT,
      captured_minor INTEGER CHECK(captured_minor IS NULL OR captured_minor >= 0), refund_txn_id TEXT,
      receipt_sent INTEGER NOT NULL DEFAULT 0 CHECK(receipt_sent IN (0,1)), refund_reason TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, paid_at TEXT, refunded_at TEXT);
    INSERT INTO orders_new(id,guardian_id,plan_id,period,amount_minor,currency,status,provider,gateway_session_id,gateway_txn_id,captured_minor,refund_txn_id,receipt_sent,refund_reason,created_at,updated_at,paid_at,refunded_at)
      SELECT id,guardian_id,plan_id,period,amount_minor,currency,status,provider,gateway_session_id,gateway_txn_id,captured_minor,refund_txn_id,receipt_sent,refund_reason,created_at,updated_at,paid_at,refunded_at FROM orders;

    CREATE TABLE order_items(order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, learner_id TEXT NOT NULL,
      plan_id TEXT NOT NULL REFERENCES plans(id), full_minor INTEGER NOT NULL, discount_minor INTEGER NOT NULL DEFAULT 0,
      amount_minor INTEGER NOT NULL CHECK(amount_minor = full_minor - discount_minor AND amount_minor >= 0), PRIMARY KEY(order_id, learner_id));

    CREATE TABLE plan_grants_new(id TEXT PRIMARY KEY, guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      learner_id TEXT, plan_id TEXT NOT NULL REFERENCES plans(id), order_id TEXT REFERENCES orders(id),
      catalog_version INTEGER REFERENCES catalog_versions(id),
      starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','REFUNDED')),
      reminded_7 INTEGER NOT NULL DEFAULT 0 CHECK(reminded_7 IN (0,1)), reminded_1 INTEGER NOT NULL DEFAULT 0 CHECK(reminded_1 IN (0,1)),
      created_at TEXT NOT NULL);
    -- learner_id NULL is an old grant for the whole family. It keeps every world open until it ends.
    INSERT INTO plan_grants_new SELECT id,guardian_id,NULL,plan_id,order_id,NULL,starts_at,ends_at,status,reminded_7,reminded_1,created_at FROM plan_grants;

    DROP TABLE plan_grants; DROP TABLE orders; DROP TABLE plans;
    ALTER TABLE plans_new RENAME TO plans; ALTER TABLE orders_new RENAME TO orders; ALTER TABLE plan_grants_new RENAME TO plan_grants;
    CREATE INDEX orders_guardian ON orders(guardian_id, created_at);
    CREATE INDEX plan_grants_guardian ON plan_grants(guardian_id, ends_at);
    CREATE UNIQUE INDEX plan_grants_order_child ON plan_grants(order_id, ifnull(learner_id,''));

    CREATE TABLE learner_worlds(learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE, domain TEXT NOT NULL,
      slot INTEGER NOT NULL CHECK(slot >= 1), chosen_at TEXT NOT NULL, PRIMARY KEY(learner_id, domain), UNIQUE(learner_id, slot));
    CREATE TABLE fx_rates(id INTEGER PRIMARY KEY, currency TEXT NOT NULL, per_usd REAL NOT NULL CHECK(per_usd > 0), source TEXT NOT NULL,
      fetched_at TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('ACTIVE','REVIEW','OLD')), decided_by TEXT);
    CREATE UNIQUE INDEX fx_one_active ON fx_rates(currency) WHERE status='ACTIVE';
    `);
    const put = db.prepare('INSERT INTO plans(id,name_ar,name_en,legacy,max_children,sort) VALUES(?,?,?,0,NULL,?) ON CONFLICT(id) DO UPDATE SET sort=excluded.sort');
    for (const p of seed.plans) put.run(p.id, p.name_ar, p.name_en, p.sort);
    db.prepare("INSERT INTO catalog_versions(status,body_json,note,created_at,created_by,published_at,published_by) VALUES('PUBLISHED',?,?,?,'migration',?,'migration')").run(JSON.stringify(seed), 'first catalogue', at, at);
    const broken = db.prepare('PRAGMA foreign_key_check').all();
    if (broken.length) throw new Error('foreign_key_check:' + JSON.stringify(broken.slice(0, 3)));
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; } finally { db.exec('PRAGMA foreign_keys=ON'); }
}
