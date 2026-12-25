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
import {readFileSync} from 'node:fs';
import {rebuildMastery} from './engines/mastery-store.mjs';
import {backfillSkillCards} from './engines/review-store.mjs';

const PLAN_SEED = JSON.parse(readFileSync(new URL('./data/plans.seed.json', import.meta.url), 'utf8'));

// Frozen copy of the band rules as of migration 8 (T001). Later rule changes must not change what this
// migration backfills, so it does not import src/presentation.js. Needs SQLite 3.35+ for the down step.
const BANDS_AT_8 = ['explorer', 'maker', 'inventor', 'pioneer'];
function bandAt8({ ageYear, ageBand, override }) {
  const exact = Number.isInteger(ageYear) && ageYear >= 7 && ageYear <= 15
    ? (ageYear <= 8 ? 'explorer' : ageYear <= 10 ? 'maker' : ageYear <= 12 ? 'inventor' : 'pioneer') : null;
  const legacy = ageBand === '7-9' ? 'explorer' : ageBand === '10-12' ? 'maker' : ageBand === '13-15' ? 'pioneer' : null;
  const base = exact || legacy;
  if (!base) return null;
  const step = override === -1 || override === 1 ? override : 0;
  return BANDS_AT_8[Math.min(3, Math.max(0, BANDS_AT_8.indexOf(base) + step))];
}

/**
 * Ordered list of migrations. To add a schema change, append a new object with the
 * next integer version. Keep `up` idempotent where practical (IF NOT EXISTS, guards)
 * so re-running against partially-migrated databases is safe.
 *
 * Each `up` receives the open DatabaseSync handle and runs inside a transaction.
 */
// GAP-T015 (migration 27): the content table with the `pillar` kind and the three "who" columns, and its guards. Kept as constants so the migration reads clearly.
const CONTENT_TABLE_27 = `CREATE TABLE content_items(
  id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version >= 1),
  parent_id TEXT,
  kind TEXT NOT NULL CHECK(kind IN ('pillar','world','skill','mission','activity')),
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('DRAFT','PEDAGOGY_REVIEW','SAFETY_REVIEW','PUBLISHED','RETIRED')),
  source TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT '',
  attribution TEXT NOT NULL DEFAULT '',
  ai_generated INTEGER NOT NULL DEFAULT 0 CHECK(ai_generated IN (0,1)),
  reviewed_by TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  edited_by TEXT,
  pedagogy_by TEXT,
  safety_by TEXT,
  editors_json TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY(id, version)
)`;
const CONTENT_GUARDS_27 = `
  CREATE INDEX IF NOT EXISTS content_items_parent ON content_items(parent_id, kind, status);
  CREATE INDEX IF NOT EXISTS content_items_kind ON content_items(kind, id, version DESC);
  CREATE TRIGGER IF NOT EXISTS content_items_frozen_update BEFORE UPDATE ON content_items
    WHEN OLD.status IN ('PUBLISHED','RETIRED')
     AND NOT (OLD.status = 'PUBLISHED' AND NEW.status = 'RETIRED' AND NEW.id IS OLD.id AND NEW.version IS OLD.version
       AND NEW.parent_id IS OLD.parent_id AND NEW.kind IS OLD.kind AND NEW.title_ar IS OLD.title_ar AND NEW.title_en IS OLD.title_en
       AND NEW.payload_json IS OLD.payload_json AND NEW.source IS OLD.source AND NEW.license IS OLD.license
       AND NEW.attribution IS OLD.attribution AND NEW.ai_generated IS OLD.ai_generated AND NEW.reviewed_by IS OLD.reviewed_by
       AND NEW.created_by IS OLD.created_by AND NEW.created_at IS OLD.created_at
       AND NEW.edited_by IS OLD.edited_by AND NEW.pedagogy_by IS OLD.pedagogy_by AND NEW.safety_by IS OLD.safety_by AND NEW.editors_json IS OLD.editors_json)
    BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;
  CREATE TRIGGER IF NOT EXISTS content_items_key_frozen BEFORE UPDATE ON content_items
    WHEN NEW.id IS NOT OLD.id OR NEW.version IS NOT OLD.version
    BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;
  CREATE TRIGGER IF NOT EXISTS content_items_review_path BEFORE UPDATE ON content_items
    WHEN NEW.status IS NOT OLD.status AND (
      (NEW.status = 'PEDAGOGY_REVIEW' AND OLD.status <> 'DRAFT')
      OR (NEW.status = 'SAFETY_REVIEW' AND (OLD.status <> 'PEDAGOGY_REVIEW' OR NEW.pedagogy_by IS NULL))
      OR (NEW.status = 'PUBLISHED' AND (OLD.status <> 'SAFETY_REVIEW' OR NEW.safety_by IS NULL)))
    BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;
  CREATE TRIGGER IF NOT EXISTS content_items_frozen_delete BEFORE DELETE ON content_items
    WHEN OLD.status IN ('PUBLISHED','RETIRED')
    BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;
  CREATE TRIGGER IF NOT EXISTS content_items_insert_draft_only BEFORE INSERT ON content_items
    WHEN NEW.status <> 'DRAFT'
    BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;
  CREATE TRIGGER IF NOT EXISTS content_items_version_order BEFORE INSERT ON content_items
    WHEN NEW.version <> COALESCE((SELECT max(version) FROM content_items WHERE id = NEW.id), 0) + 1
    BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;`;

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
    name: 'staff_roles',
    // ADM-02 part A: staff roles live in their own additive table, so no existing users row changes
    // (users.role keeps GUARDIAN, MODERATOR, ADMIN). One row per staff user; a user without a row gets
    // the default for their users.role (ADMIN -> ADMIN, MODERATOR -> SAFETY_MODERATOR) in server/app.mjs.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS staff_roles(
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN','ADMIN','CONTENT_EDITOR','SAFETY_MODERATOR','SUPPORT')),
        granted_by TEXT,
        granted_at TEXT NOT NULL
      )`);
    },
    // Down: removes every staff role row, so every staff user falls back to the default for users.role.
    // The empty table itself stays (it is never read once the code is rolled back); no users row changes.
    down(db) {
      db.exec('DELETE FROM staff_roles');
    },
  },
  {
    version: 8,
    name: 'learner_experience_band',
    // T001 (P-01): four experience bands. experience_band is the band the child sees (derived from the exact
    // age, or the legacy age_band when no exact age is stored, then moved by the guardian's band_override).
    // learners.age_band and its CHECK stay untouched. Both columns are additive.
    up(db) {
      const cols = db.prepare('PRAGMA table_info(learners)').all().map(c => c.name);
      if (!cols.includes('experience_band')) db.exec("ALTER TABLE learners ADD COLUMN experience_band TEXT CHECK(experience_band IS NULL OR experience_band IN ('explorer','maker','inventor','pioneer'))");
      if (!cols.includes('band_override')) db.exec('ALTER TABLE learners ADD COLUMN band_override INTEGER NOT NULL DEFAULT 0 CHECK(band_override IN (-1,0,1))');
      const rows = db.prepare('SELECT id,age_year,age_band,band_override FROM learners').all();
      const set = db.prepare('UPDATE learners SET experience_band=? WHERE id=?');
      for (const row of rows) set.run(bandAt8({ ageYear: row.age_year, ageBand: row.age_band, override: row.band_override }), row.id);
    },
    // Down: removes both columns. Older code never reads them.
    down(db) {
      const cols = db.prepare('PRAGMA table_info(learners)').all().map(c => c.name);
      if (cols.includes('experience_band')) db.exec('ALTER TABLE learners DROP COLUMN experience_band');
      if (cols.includes('band_override')) db.exec('ALTER TABLE learners DROP COLUMN band_override');
    },
  },
  {
    version: 9,
    name: 'learning_events',
    // T002 (P-02): the unified learning event store (blueprint 10.2, 14.2). Written next to the existing
    // evidence tables; nothing existing is changed. Reference fields only, never free text. A child's
    // events go with the child (ON DELETE CASCADE). One event per action: UNIQUE(learner_id, dedupe_key).
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS learning_events(
        id TEXT PRIMARY KEY,
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        at TEXT NOT NULL,
        verb TEXT NOT NULL CHECK(verb IN ('started','answered','hinted','completed','reviewed','created','reflected','abandoned','asked_companion','unlocked')),
        object_type TEXT NOT NULL,
        object_id TEXT NOT NULL,
        skill_ids TEXT,
        score REAL, total REAL,
        success INTEGER CHECK(success IS NULL OR success IN (0,1)),
        hints_used INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER, attempt_no INTEGER, step INTEGER,
        independent INTEGER NOT NULL DEFAULT 0 CHECK(independent IN (0,1)),
        band TEXT, content_version TEXT, session_id TEXT, source TEXT,
        dedupe_key TEXT NOT NULL,
        UNIQUE(learner_id, dedupe_key)
      );
      CREATE INDEX IF NOT EXISTS idx_le_learner_at ON learning_events(learner_id, at);`);
    },
    // The object type list is kept in server/engines/events.mjs, not here, so a new type needs no table rebuild.
    // Down: drops the table. The existing evidence tables are untouched, but the events also hold facts they do not
    // (the band at that time, hint counts per step), so those are lost; the snapshot is the full rollback.
    down(db) {
      db.exec('DROP TABLE IF EXISTS learning_events');
    },
  },
  {
    version: 10,
    name: 'skills_and_prerequisites',
    // T003 (P-03): the skill map (blueprint 14.2). skills holds one row per skill; skill_prerequisites is the graph.
    // The rows are written at boot by server/content/skills.seed.mjs (idempotent). `level` is added to the blueprint
    // columns because the kit's skills carry a level (T004 reuses it). No existing table changes.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS skills(
        id TEXT PRIMARY KEY,
        pillar TEXT NOT NULL,
        world TEXT NOT NULL,
        name_ar TEXT NOT NULL,
        name_en TEXT NOT NULL,
        bands TEXT NOT NULL,
        level INTEGER,
        framework_ref TEXT,
        bkt_params TEXT,
        version INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE IF NOT EXISTS skill_prerequisites(
        skill_id TEXT NOT NULL REFERENCES skills(id),
        requires_id TEXT NOT NULL REFERENCES skills(id),
        PRIMARY KEY(skill_id, requires_id),
        CHECK(skill_id <> requires_id)
      );
      CREATE INDEX IF NOT EXISTS idx_skills_world ON skills(world, level);`);
    },
    // Down: drops both tables. Nothing else reads them yet (events keep skill ids as plain text).
    down(db) {
      db.exec('DROP TABLE IF EXISTS skill_prerequisites');
      db.exec('DROP TABLE IF EXISTS skills');
    },
  },
  {
    version: 11,
    name: 'curriculum_levels',
    // T004 (P-32): the levels table (7 domains x 24 levels) and a retired_at mark on skills. Rows are written at boot from
    // server/content/curriculum/generated/ (idempotent). A row the file no longer has is marked retired, never deleted.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS levels(
        id TEXT PRIMARY KEY,
        domain TEXT NOT NULL,
        level INTEGER NOT NULL,
        band TEXT NOT NULL CHECK(band IN ('A','B','C','D')),
        title_ar TEXT NOT NULL,
        title_en TEXT NOT NULL,
        core_missions INTEGER NOT NULL DEFAULT 0,
        projects INTEGER NOT NULL DEFAULT 0,
        situations INTEGER NOT NULL DEFAULT 0,
        simulations INTEGER NOT NULL DEFAULT 0,
        world_id TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        retired_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_levels_domain ON levels(domain, level);`);
      const cols = db.prepare('PRAGMA table_info(skills)').all().map(c => c.name);
      if (!cols.includes('retired_at')) db.exec('ALTER TABLE skills ADD COLUMN retired_at TEXT');
    },
    // Down: drops the levels table and the retired_at mark. Skills stay.
    down(db) {
      db.exec('DROP TABLE IF EXISTS levels');
      const cols = db.prepare('PRAGMA table_info(skills)').all().map(c => c.name);
      if (cols.includes('retired_at')) db.exec('ALTER TABLE skills DROP COLUMN retired_at');
    },
  },
  {
    version: 12,
    name: 'skill_mastery',
    // T006 (P-04): one row per child and skill, updated in the same transaction that writes the learning event.
    // p_known never leaves the server for a child; learners see the state word only.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS skill_mastery(
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        skill_id TEXT NOT NULL,
        p_known REAL NOT NULL CHECK(p_known >= 0 AND p_known <= 1),
        evidence_count INTEGER NOT NULL DEFAULT 0,
        evidence_weight REAL NOT NULL DEFAULT 0,
        independent_days TEXT NOT NULL DEFAULT '[]',
        kinds TEXT NOT NULL DEFAULT '[]',
        success_kinds TEXT NOT NULL DEFAULT '[]',
        state TEXT NOT NULL CHECK(state IN ('NOT_STARTED','LEARNING','PRACTISING','STRENGTHENING','NEARLY_MASTERED','MASTERED','NEEDS_REVIEW')),
        ever_mastered INTEGER NOT NULL DEFAULT 0 CHECK(ever_mastered IN (0,1)),
        last_at TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY(learner_id, skill_id)
      );`);
      // Children who already have learning events get their mastery now, by replaying the events in order.
      rebuildMastery(db);
    },
    // Down: removes the table. Nothing else reads it; the learning events it was built from stay, so it can be rebuilt.
    down(db) {
      db.exec('DROP TABLE IF EXISTS skill_mastery');
    },
  },
  {
    version: 13,
    name: 'evidence_observations',
    // T007 (P-57): stealth-assessment observables, computed by the server from learning events. One attempt row per
    // attempt of an item with an evidence model, and one row per observable that fired. References and names only.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS evidence_attempts(
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        attempt_ref TEXT NOT NULL,
        item_id TEXT NOT NULL,
        attempt_no INTEGER NOT NULL CHECK(attempt_no >= 1),
        at TEXT NOT NULL,
        PRIMARY KEY(learner_id, attempt_ref)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_ev_attempts_item ON evidence_attempts(learner_id, item_id, attempt_no);
      CREATE TABLE IF NOT EXISTS evidence_observations(
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        attempt_ref TEXT NOT NULL,
        item_id TEXT NOT NULL,
        observable TEXT NOT NULL,
        skill_id TEXT NOT NULL,
        direction TEXT NOT NULL CHECK(direction IN ('+','-')),
        weight REAL NOT NULL CHECK(weight > 0 AND weight < 1),
        p_guess REAL NOT NULL CHECK(p_guess > 0 AND p_guess < 1),
        attempt_no INTEGER NOT NULL,
        at TEXT NOT NULL,
        UNIQUE(learner_id, attempt_ref, observable)
      );
      CREATE INDEX IF NOT EXISTS idx_ev_obs_learner ON evidence_observations(learner_id, at);`);
    },
    // Down: removes both tables. Mastery rows keep the observable weight they already received; rebuildMastery()
    // without the tables recomputes mastery from graded events only.
    down(db) {
      db.exec('DROP TABLE IF EXISTS evidence_observations');
      db.exec('DROP TABLE IF EXISTS evidence_attempts');
    },
  },
  {
    version: 14,
    name: 'review_items',
    // T008 (P-05): FSRS review cards (ts-fsrs). One card per child and item: a skill that reached NEARLY_MASTERED, or
    // an English word met in a vocabulary activity. The old fixed intervals of attempts (attempts.next_review_at) stay.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS review_items(
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        item_type TEXT NOT NULL CHECK(item_type IN ('skill','word')),
        item_id TEXT NOT NULL,
        due TEXT NOT NULL,
        stability REAL NOT NULL,
        difficulty REAL NOT NULL,
        elapsed_days REAL NOT NULL DEFAULT 0,
        scheduled_days REAL NOT NULL DEFAULT 0,
        reps INTEGER NOT NULL DEFAULT 0,
        lapses INTEGER NOT NULL DEFAULT 0,
        learning_steps INTEGER NOT NULL DEFAULT 0,
        state INTEGER NOT NULL CHECK(state BETWEEN 0 AND 3),
        last_review TEXT,
        created_at TEXT NOT NULL,
        PRIMARY KEY(learner_id, item_type, item_id)
      );
      CREATE INDEX IF NOT EXISTS idx_review_due ON review_items(learner_id, due);
      CREATE TABLE IF NOT EXISTS review_log(
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        item_type TEXT NOT NULL CHECK(item_type IN ('skill','word')),
        item_id TEXT NOT NULL,
        rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 4),
        at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_review_log_day ON review_log(learner_id, at);`);
      // Children whose skills were already NEARLY_MASTERED or MASTERED (migration 12 replay) get their cards now.
      backfillSkillCards(db);
    },
    // Down: removes the cards and the log. Mastery and events stay; NEEDS_REVIEW is then never shown.
    down(db) {
      db.exec('DROP TABLE IF EXISTS review_log');
      db.exec('DROP TABLE IF EXISTS review_items');
    },
  },
  {
    version: 15,
    name: 'learning_event_flags',
    // 15 changes the table that 9 creates: rolling back 9 also forgets 15, so both run again (see rollbackMigration).
    dependsOn: [9],
    // T010 (P-07): anti-gaming flags on learning events, a JSON list of codes (too_fast, tried_every_option,
    // repeat_same_day). Null when there is none. No text.
    up(db) {
      const cols = db.prepare('PRAGMA table_info(learning_events)').all().map(c => c.name);
      if (!cols.includes('flags')) db.exec('ALTER TABLE learning_events ADD COLUMN flags TEXT');
    },
    // Down: removes the column. The events stay.
    down(db) {
      const cols = db.prepare('PRAGMA table_info(learning_events)').all().map(c => c.name);
      if (cols.includes('flags')) db.exec('ALTER TABLE learning_events DROP COLUMN flags');
    },
  },
  {
    version: 16,
    name: 'elo_ratings',
    // T011 (P-41): Elo ratings (E07). A rating per learner and skill, and per item (an authored mission step today).
    // Numbers stay on the server; a child never sees them.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS elo_learner_skills(
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        skill_id TEXT NOT NULL,
        rating REAL NOT NULL,
        n INTEGER NOT NULL DEFAULT 0 CHECK(n >= 0),
        PRIMARY KEY(learner_id, skill_id)
      );
      CREATE TABLE IF NOT EXISTS elo_items(
        item_id TEXT PRIMARY KEY,
        rating REAL NOT NULL,
        n INTEGER NOT NULL DEFAULT 0 CHECK(n >= 0)
      );`);
    },
    // Down: removes both tables. Item ratings hold no child data; learner ratings can be rebuilt from the events.
    down(db) {
      db.exec('DROP TABLE IF EXISTS elo_learner_skills');
      db.exec('DROP TABLE IF EXISTS elo_items');
    },
  },
  {
    version: 17,
    name: 'learner_level_position',
    // T013 (P-33): where a child is placed on each domain's 24-level path. One row per child and domain.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS learner_level_position(
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        domain TEXT NOT NULL,
        current_level INTEGER NOT NULL CHECK(current_level BETWEEN 1 AND 24),
        placed_at TEXT NOT NULL,
        PRIMARY KEY(learner_id, domain)
      );`);
    },
    down(db) {
      db.exec('DROP TABLE IF EXISTS learner_level_position');
    },
  },
  {
    version: 18,
    name: 'mission_step_progress',
    // T014 (P-34): one row per learner, mission and step. Response text stays server side; children resume by step.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS mission_step_progress(
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        mission_id TEXT NOT NULL,
        step INTEGER NOT NULL CHECK(step >= 1),
        response_json TEXT NOT NULL,
        correct INTEGER NOT NULL DEFAULT 0 CHECK(correct IN (0,1)),
        hints_used INTEGER NOT NULL DEFAULT 0 CHECK(hints_used >= 0),
        attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
        updated_at TEXT NOT NULL,
        PRIMARY KEY(learner_id, mission_id, step)
      );`);
    },
    down(db) {
      db.exec('DROP TABLE IF EXISTS mission_step_progress');
    },
  },
  {
    version: 19,
    name: 'content_items',
    // T015 (P-22): versioned CMS content and version-pinned learner sessions.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS content_items(
        id TEXT NOT NULL,
        version INTEGER NOT NULL CHECK(version >= 1),
        parent_id TEXT,
        kind TEXT NOT NULL CHECK(kind IN ('world','skill','mission','activity')),
        title_ar TEXT NOT NULL,
        title_en TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('DRAFT','PEDAGOGY_REVIEW','SAFETY_REVIEW','PUBLISHED','RETIRED')),
        source TEXT NOT NULL DEFAULT '',
        license TEXT NOT NULL DEFAULT '',
        attribution TEXT NOT NULL DEFAULT '',
        ai_generated INTEGER NOT NULL DEFAULT 0 CHECK(ai_generated IN (0,1)),
        reviewed_by TEXT NOT NULL DEFAULT '',
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY(id, version)
      );
      CREATE INDEX IF NOT EXISTS content_items_parent ON content_items(parent_id, kind, status);
      CREATE INDEX IF NOT EXISTS content_items_kind ON content_items(kind, id, version DESC);
      CREATE TRIGGER IF NOT EXISTS content_items_frozen_update BEFORE UPDATE ON content_items
        WHEN OLD.status IN ('PUBLISHED','RETIRED')
         AND NOT (OLD.status = 'PUBLISHED' AND NEW.status = 'RETIRED' AND NEW.id IS OLD.id AND NEW.version IS OLD.version
           AND NEW.parent_id IS OLD.parent_id AND NEW.kind IS OLD.kind AND NEW.title_ar IS OLD.title_ar AND NEW.title_en IS OLD.title_en
           AND NEW.payload_json IS OLD.payload_json AND NEW.source IS OLD.source AND NEW.license IS OLD.license
           AND NEW.attribution IS OLD.attribution AND NEW.ai_generated IS OLD.ai_generated AND NEW.reviewed_by IS OLD.reviewed_by
           AND NEW.created_by IS OLD.created_by AND NEW.created_at IS OLD.created_at)
        BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;
      CREATE TRIGGER IF NOT EXISTS content_items_publish_path BEFORE UPDATE ON content_items
        WHEN NEW.status = 'PUBLISHED' AND OLD.status <> 'SAFETY_REVIEW' AND OLD.status <> 'PUBLISHED'
        BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;
      CREATE TRIGGER IF NOT EXISTS content_items_frozen_delete BEFORE DELETE ON content_items
        WHEN OLD.status IN ('PUBLISHED','RETIRED')
        BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;`);
      const cols = db.prepare('PRAGMA table_info(learning_sessions)').all().map(c => c.name);
      if (!cols.includes('content_version')) db.exec('ALTER TABLE learning_sessions ADD COLUMN content_version INTEGER');
      if (!cols.includes('content_snapshot')) db.exec('ALTER TABLE learning_sessions ADD COLUMN content_snapshot TEXT');
    },
    // Note: down() drops content_items, so any authored CMS content is lost. Take a backup first.
    down(db) {
      db.exec('ALTER TABLE learning_sessions DROP COLUMN content_snapshot');
      db.exec('ALTER TABLE learning_sessions DROP COLUMN content_version');
      db.exec('DROP TABLE IF EXISTS content_items');
    },
  },
  {
    version: 20,
    name: 'admin_security',
    // T016 (P-63): three more staff roles (OWNER, CONTENT_LEAD, FINANCE), staff two-factor and the step-up window.
    // SQLite cannot change a CHECK, so staff_roles is rebuilt with the wider list and every row is copied.
    up(db) {
      db.exec(`CREATE TABLE staff_roles_new(
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('OWNER','SUPER_ADMIN','ADMIN','CONTENT_LEAD','CONTENT_EDITOR','SUPPORT','FINANCE','SAFETY_MODERATOR')),
        granted_by TEXT,
        granted_at TEXT NOT NULL
      )`);
      db.exec('INSERT INTO staff_roles_new(user_id,role,granted_by,granted_at) SELECT user_id,role,granted_by,granted_at FROM staff_roles');
      db.exec('DROP TABLE staff_roles');
      db.exec('ALTER TABLE staff_roles_new RENAME TO staff_roles');
      db.exec(`CREATE TABLE IF NOT EXISTS staff_totp(
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        secret_enc TEXT NOT NULL, iv TEXT NOT NULL, tag TEXT NOT NULL,
        confirmed_at TEXT, last_step INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
      )`);
      // The step-up belongs to one session (a stolen session in another place does not inherit it).
      db.exec(`CREATE TABLE IF NOT EXISTS staff_stepup(
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        session_hash TEXT NOT NULL,
        until_ms INTEGER NOT NULL
      )`);
      // One shared counter of wrong codes per person (login, step-up, confirm, disable) with a lock that grows.
      db.exec(`CREATE TABLE IF NOT EXISTS staff_2fa_attempts(
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        failures INTEGER NOT NULL DEFAULT 0,
        locked_until_ms INTEGER NOT NULL DEFAULT 0,
        last_failure_ms INTEGER NOT NULL DEFAULT 0
      )`);
    },
    // Down: staff with a new role move to ADMIN (the closest role they could safely hold), the old CHECK returns, and the two-factor
    // tables are removed. A staff user then signs in with the password only.
    down(db) {
      // OWNER becomes SUPER_ADMIN (the old name with the same rights) so a roll back never leaves nobody able to change roles.
      db.exec("UPDATE staff_roles SET role='SUPER_ADMIN' WHERE role='OWNER'");
      db.exec("UPDATE staff_roles SET role='ADMIN' WHERE role IN ('CONTENT_LEAD','FINANCE')");
      db.exec(`CREATE TABLE staff_roles_old(
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN','ADMIN','CONTENT_EDITOR','SAFETY_MODERATOR','SUPPORT')),
        granted_by TEXT,
        granted_at TEXT NOT NULL
      )`);
      db.exec('INSERT INTO staff_roles_old(user_id,role,granted_by,granted_at) SELECT user_id,role,granted_by,granted_at FROM staff_roles');
      db.exec('DROP TABLE staff_roles');
      db.exec('ALTER TABLE staff_roles_old RENAME TO staff_roles');
      db.exec('DROP TABLE IF EXISTS staff_2fa_attempts');
      db.exec('DROP TABLE IF EXISTS staff_stepup');
      db.exec('DROP TABLE IF EXISTS staff_totp');
    },
  },
  {
    version: 21,
    name: 'secrets_vault',
    // T016 (P-63): the secrets vault. Only ciphertext is stored (AES-256-GCM). The master key is never in the database.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS secrets(
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL CHECK(provider IN ('ai','email','payments','voice','storage','other')),
        name TEXT NOT NULL,
        ciphertext TEXT NOT NULL, iv TEXT NOT NULL, tag TEXT NOT NULL,
        last4 TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('PENDING','ACTIVE','RETIRING','DISABLED')),
        version INTEGER NOT NULL CHECK(version >= 1),
        created_by TEXT, created_at TEXT NOT NULL,
        retire_at TEXT, last_test_at TEXT, last_test_ok INTEGER CHECK(last_test_ok IS NULL OR last_test_ok IN (0,1)),
        disabled_at TEXT
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS secrets_lookup ON secrets(provider, name, status)');
    },
    // Down: removes the table. Every stored secret is lost; the provider environment variables keep working, so enter the values again after a roll forward.
    down(db) {
      db.exec('DROP TABLE IF EXISTS secrets');
    },
  },
  {
    version: 22,
    name: 'engine_room',
    // T017 (P-67): engine room. No row in engine_state means the engine is active, so the app behaves as before until staff pause one.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS engine_state(
        engine_id TEXT PRIMARY KEY CHECK(engine_id GLOB 'E[0-9][0-9]'),
        enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
        reason TEXT, updated_by TEXT, updated_at TEXT NOT NULL
      )`);
      db.exec(`CREATE TABLE IF NOT EXISTS engine_config_versions(
        engine_id TEXT NOT NULL, version INTEGER NOT NULL CHECK(version >= 1),
        config_json TEXT NOT NULL, reason TEXT NOT NULL, created_by TEXT, created_at TEXT NOT NULL,
        PRIMARY KEY(engine_id, version)
      )`);
      // detail is a fixed short code, never child text.
      db.exec(`CREATE TABLE IF NOT EXISTS engine_events(
        id TEXT PRIMARY KEY, engine_id TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('run','error','pause','resume','config')),
        detail TEXT, at TEXT NOT NULL
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS engine_events_lookup ON engine_events(engine_id, kind, at)');
      db.exec(`CREATE TABLE IF NOT EXISTS cost_ledger(
        id TEXT PRIMARY KEY, engine_id TEXT NOT NULL, role TEXT NOT NULL, tuple TEXT NOT NULL,
        cost_usd REAL NOT NULL CHECK(cost_usd >= 0), batch_id TEXT, at TEXT NOT NULL
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS cost_ledger_lookup ON cost_ledger(engine_id, role, at)');
    },
    // Down: removes the four tables. Engines then run as before (no pause rows), config history and the cost ledger are lost.
    down(db) {
      db.exec('DROP TABLE IF EXISTS cost_ledger');
      db.exec('DROP TABLE IF EXISTS engine_events');
      db.exec('DROP TABLE IF EXISTS engine_config_versions');
      db.exec('DROP TABLE IF EXISTS engine_state');
    },
  },
  {
    version: 23,
    name: 'automation_alerts',
    // T017 (P-67): automation rules (safe templates only), their runs, alerts and the editable thresholds.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS automation_rules(
        id TEXT PRIMARY KEY, template TEXT NOT NULL, name TEXT NOT NULL, params_json TEXT NOT NULL,
        interval_min INTEGER NOT NULL CHECK(interval_min BETWEEN 5 AND 1440),
        enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
        updated_at TEXT NOT NULL, last_dry_run_at TEXT, last_dry_run_ok INTEGER CHECK(last_dry_run_ok IS NULL OR last_dry_run_ok IN (0,1)),
        last_run_at TEXT, created_by TEXT
      )`);
      db.exec(`CREATE TABLE IF NOT EXISTS automation_runs(
        id TEXT PRIMARY KEY, rule_id TEXT NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
        dry INTEGER NOT NULL CHECK(dry IN (0,1)), matched INTEGER NOT NULL, actions_json TEXT NOT NULL,
        ok INTEGER NOT NULL CHECK(ok IN (0,1)), at TEXT NOT NULL
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS automation_runs_rule ON automation_runs(rule_id, at)');
      // params_json holds fixed codes and ids only (an engine id, an item id, a number), never child text.
      db.exec(`CREATE TABLE IF NOT EXISTS alerts(
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, severity TEXT NOT NULL CHECK(severity IN ('info','warning','critical')),
        engine_id TEXT, params_json TEXT NOT NULL, dedupe_key TEXT NOT NULL,
        created_at TEXT NOT NULL, acked_at TEXT, acked_by TEXT, email_status TEXT
      )`);
      db.exec('CREATE UNIQUE INDEX IF NOT EXISTS alerts_dedupe_open ON alerts(dedupe_key) WHERE acked_at IS NULL');
      db.exec(`CREATE TABLE IF NOT EXISTS alert_thresholds(
        key TEXT PRIMARY KEY, value REAL NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL
      )`);
    },
    down(db) {
      db.exec('DROP TABLE IF EXISTS alert_thresholds');
      db.exec('DROP TABLE IF EXISTS alerts');
      db.exec('DROP TABLE IF EXISTS automation_runs');
      db.exec('DROP TABLE IF EXISTS automation_rules');
    },
  },
  {
    version: 24,
    name: 'generator_state',
    // T018 (P-69): the switch and the last property-test result of each registered generator. The definitions themselves are code.
    // No row means OFF and untested, so a generator counts for the coverage gate only after a passing run and an admin switch.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS generator_state(
        generator_id TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
        enabled_version INTEGER CHECK(enabled_version IS NULL OR enabled_version >= 1),
        tested_version INTEGER CHECK(tested_version IS NULL OR tested_version >= 1),
        tested_seeds INTEGER NOT NULL DEFAULT 0 CHECK(tested_seeds >= 0),
        tests_passed INTEGER NOT NULL DEFAULT 0 CHECK(tests_passed IN (0,1)),
        tested_at TEXT, updated_by TEXT, updated_at TEXT NOT NULL
      )`);
    },
    // Down: removes the table. Every generator is then OFF and untested, which is the starting state.
    down(db) {
      db.exec('DROP TABLE IF EXISTS generator_state');
    },
  },
  {
    version: 25,
    name: 'practice_items',
    // T019 (P-37): one row per generated practice item given to a child. The seed is stored so the item can be made again; the key itself is never stored.
    // The seed plus the generator code can make the key again, so the seed is never exported or shown to anyone (the guardian export leaves it out). Deleting a learner deletes the rows.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS practice_items(
        token TEXT PRIMARY KEY CHECK(length(token) = 32),
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        skill_id TEXT NOT NULL, generator_id TEXT NOT NULL, generator_version INTEGER NOT NULL CHECK(generator_version >= 1),
        seed TEXT NOT NULL, target REAL, difficulty INTEGER NOT NULL,
        day_index INTEGER NOT NULL CHECK(day_index >= 0), counter INTEGER NOT NULL CHECK(counter >= 0),
        public_hash TEXT NOT NULL, layout_hash TEXT NOT NULL, created_at TEXT NOT NULL,
        answered_at TEXT, correct INTEGER CHECK(correct IS NULL OR correct IN (0,1)), misconception_id TEXT
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS practice_items_day ON practice_items(learner_id, skill_id, day_index)');
      db.exec('CREATE INDEX IF NOT EXISTS practice_items_recent ON practice_items(learner_id, generator_id, created_at)');
    },
    // Down: removes the table. The learning events that practice answers wrote stay (they are the evidence); the items themselves are lost.
    down(db) {
      db.exec('DROP TABLE IF EXISTS practice_items');
    },
  },
  {
    version: 26,
    name: 'distress_screen',
    // GAP-T014 (O10): the distress screen for a child's free text. A report can be marked urgent (it keeps the child's text, staff only, like every report), and a guardian
    // gets a NOTICE that holds only its type, never the text. Both are written only when the flag DISTRESS_SCREEN is ON (OFF by default). A notice goes with its child.
    up(db) {
      const cols = db.prepare('PRAGMA table_info(reports)').all().map(c => c.name);
      if (!cols.includes('urgent')) db.exec('ALTER TABLE reports ADD COLUMN urgent INTEGER NOT NULL DEFAULT 0 CHECK(urgent IN (0,1))');
      if (!cols.includes('source')) db.exec('ALTER TABLE reports ADD COLUMN source TEXT');
      if (!cols.includes('category')) db.exec('ALTER TABLE reports ADD COLUMN category TEXT');
      db.exec('CREATE INDEX IF NOT EXISTS reports_queue ON reports(status, urgent DESC, created_at)');
      db.exec(`CREATE TABLE IF NOT EXISTS guardian_notices(
        id TEXT PRIMARY KEY,
        guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK(kind IN ('CHILD_NEEDS_SUPPORT')),
        created_at TEXT NOT NULL, seen_at TEXT
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS guardian_notices_by_child ON guardian_notices(learner_id, created_at)');
      // The text of an urgent report is the child's own writing: it goes with the child, by whatever way the child is deleted (the guardian, the account, a cascade).
      // The audit keeps one line for each, so a moderator can see that an open case went with the child.
      db.exec("CREATE TRIGGER IF NOT EXISTS reports_urgent_with_child BEFORE DELETE ON learners BEGIN INSERT INTO audit SELECT lower(hex(randomblob(16))), 'system', 'URGENT_REPORT_DELETED_WITH_CHILD:' || status, 'report', id, strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM reports WHERE learner_id = OLD.id AND urgent = 1; DELETE FROM reports WHERE learner_id = OLD.id AND urgent = 1; END");
    },
    // Down: the notices are lost; the two report columns are removed (urgent reports stay as ordinary reports).
    down(db) {
      db.exec('DROP TRIGGER IF EXISTS reports_urgent_with_child');
      db.exec('DROP TABLE IF EXISTS guardian_notices');
      db.exec('DROP INDEX IF EXISTS reports_queue');
      db.exec('ALTER TABLE reports DROP COLUMN category');
      db.exec('ALTER TABLE reports DROP COLUMN source');
      db.exec('ALTER TABLE reports DROP COLUMN urgent');
    },
  },
  {
    version: 27,
    name: 'content_pillar_four_eyes',
    // GAP-T015 (G8, G9, G15): the CMS tree gets a `pillar` level above the worlds; every stage of the review records WHO did it (edited_by, pedagogy_by, safety_by),
    // so the four-eyes rule can be checked; and the table refuses a row that is inserted already past the draft stage and an insert that replaces an existing
    // (id, version) row. Content then reaches PUBLISHED only by the workflow (DRAFT, review, review, PUBLISHED), also for the import and a rollback.
    // SQLite cannot change a CHECK, so the table is rebuilt and every row is copied. Nothing references content_items by a foreign key.
    dependsOn: [19],
    up(db) {
      db.exec('ALTER TABLE content_items RENAME TO content_items_before_27');
      db.exec('DROP INDEX IF EXISTS content_items_parent');
      db.exec('DROP INDEX IF EXISTS content_items_kind');
      db.exec(CONTENT_TABLE_27);
      // Rows made before this migration: the names of who reviewed them were not kept. A published or retired row gets its creator as the name (the import row, 'import'),
      // so the guard "PUBLISHED needs a name" holds for them too; a draft in review gets none and its next move writes the name.
      db.exec(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at,edited_by,pedagogy_by,safety_by,editors_json)
        SELECT id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at,created_by,
          CASE WHEN status IN ('PUBLISHED','RETIRED') OR status = 'SAFETY_REVIEW' THEN COALESCE(created_by,'system') END,
          CASE WHEN status IN ('PUBLISHED','RETIRED') THEN COALESCE(created_by,'system') END,
          CASE WHEN created_by IS NULL THEN '[]' ELSE json_array(created_by) END FROM content_items_before_27`);
      db.exec('DROP TABLE content_items_before_27');
      db.exec(CONTENT_GUARDS_27);
    },
    // Down: back to the shape of migration 19. Pillar rows are lost (their children keep working with no parent); the three who-columns are lost.
    // Back up first. The guards are removed with the table; the older triggers are made again.
    down(db) {
      db.exec('ALTER TABLE content_items RENAME TO content_items_after_27');
      db.exec('DROP INDEX IF EXISTS content_items_parent');
      db.exec('DROP INDEX IF EXISTS content_items_kind');
      db.exec(`CREATE TABLE content_items(
        id TEXT NOT NULL,
        version INTEGER NOT NULL CHECK(version >= 1),
        parent_id TEXT,
        kind TEXT NOT NULL CHECK(kind IN ('world','skill','mission','activity')),
        title_ar TEXT NOT NULL,
        title_en TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('DRAFT','PEDAGOGY_REVIEW','SAFETY_REVIEW','PUBLISHED','RETIRED')),
        source TEXT NOT NULL DEFAULT '',
        license TEXT NOT NULL DEFAULT '',
        attribution TEXT NOT NULL DEFAULT '',
        ai_generated INTEGER NOT NULL DEFAULT 0 CHECK(ai_generated IN (0,1)),
        reviewed_by TEXT NOT NULL DEFAULT '',
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY(id, version)
      )`);
      db.exec(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at)
        SELECT id,version,CASE WHEN parent_id IN (SELECT id FROM content_items_after_27 WHERE kind='pillar') THEN NULL ELSE parent_id END,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at
        FROM content_items_after_27 WHERE kind<>'pillar'`);
      db.exec('DROP TABLE content_items_after_27');
      db.exec(`CREATE INDEX IF NOT EXISTS content_items_parent ON content_items(parent_id, kind, status);
      CREATE INDEX IF NOT EXISTS content_items_kind ON content_items(kind, id, version DESC);
      CREATE TRIGGER IF NOT EXISTS content_items_frozen_update BEFORE UPDATE ON content_items
        WHEN OLD.status IN ('PUBLISHED','RETIRED')
         AND NOT (OLD.status = 'PUBLISHED' AND NEW.status = 'RETIRED' AND NEW.id IS OLD.id AND NEW.version IS OLD.version
           AND NEW.parent_id IS OLD.parent_id AND NEW.kind IS OLD.kind AND NEW.title_ar IS OLD.title_ar AND NEW.title_en IS OLD.title_en
           AND NEW.payload_json IS OLD.payload_json AND NEW.source IS OLD.source AND NEW.license IS OLD.license
           AND NEW.attribution IS OLD.attribution AND NEW.ai_generated IS OLD.ai_generated AND NEW.reviewed_by IS OLD.reviewed_by
           AND NEW.created_by IS OLD.created_by AND NEW.created_at IS OLD.created_at)
        BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;
      CREATE TRIGGER IF NOT EXISTS content_items_publish_path BEFORE UPDATE ON content_items
        WHEN NEW.status = 'PUBLISHED' AND OLD.status <> 'SAFETY_REVIEW' AND OLD.status <> 'PUBLISHED'
        BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;
      CREATE TRIGGER IF NOT EXISTS content_items_frozen_delete BEFORE DELETE ON content_items
        WHEN OLD.status IN ('PUBLISHED','RETIRED')
        BEGIN SELECT RAISE(ABORT, 'content_frozen'); END;`);
    },
  },
  {
    version: 28,
    name: 'catalog_missions',
    // VP-10 step 1: the 2,688 mission briefs of the kit (168 levels x 16) as rows, so every level shows all of its missions. A row is `planned` until a mission is built
    // for it; then it points at the CMS mission (`content_id`) and goes draft, reviewed, published. Only `published` is playable. The rows hold titles and the objective only.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS catalog_missions(
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK(kind IN ('core_mission','level_project','situation','simulation')),
        slot TEXT NOT NULL CHECK(slot IN ('learn','practice','apply','challenge','level_project','situation','simulation')),
        domain TEXT NOT NULL CHECK(domain IN ('ai','code','eng','ent','ct','math','life')),
        world TEXT NOT NULL,
        level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 24),
        band TEXT NOT NULL CHECK(band IN ('A','B','C','D')),
        seq INTEGER NOT NULL CHECK(seq >= 1),
        skills_json TEXT NOT NULL,
        title_ar TEXT NOT NULL,
        title_en TEXT NOT NULL,
        objective_ar TEXT,
        objective_en TEXT,
        activity TEXT,
        status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','draft','reviewed','published')),
        content_id TEXT,
        source TEXT NOT NULL DEFAULT 'kit-brief',
        updated_at TEXT NOT NULL,
        CHECK(status <> 'published' OR content_id IS NOT NULL),
        CHECK(json_valid(skills_json))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS catalog_missions_level ON catalog_missions(domain, level, seq);
      CREATE INDEX IF NOT EXISTS catalog_missions_status ON catalog_missions(status, domain);`);
    },
    // Down: the rows are lost; they are made again from the file server/content/curriculum/catalog.json at the next boot after the migration runs again.
    down(db) {
      // statuses and links cannot be rebuilt from the file, so a table with progress is not removed by accident
      if (db.prepare("SELECT 1 FROM catalog_missions WHERE status <> 'planned' OR content_id IS NOT NULL LIMIT 1").get()) throw new Error('catalog_has_progress: back up and reset the statuses first');
      db.exec('DROP TABLE IF EXISTS catalog_missions');
    },
  },
  {
    version: 29,
    name: 'family_device',
    // VP-1: sign-in for a child on the family device. `family_devices` holds one row per phone or tablet a parent set up (a random token in a cookie; only its hash is
    // stored). `learner_codes` holds the code a parent set for one child (a salted hash, never the code) with a wrong-try counter and a lock. A device can list the
    // children of its family and let a child in only with the right code; it never gives the parent area.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS family_devices(
        token_hash TEXT PRIMARY KEY,
        guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked_at TEXT
      );
      CREATE INDEX IF NOT EXISTS family_devices_guardian ON family_devices(guardian_id);
      CREATE TABLE IF NOT EXISTS learner_codes(
        learner_id TEXT PRIMARY KEY REFERENCES learners(id) ON DELETE CASCADE,
        code_hash TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('digits','pictures')),
        failed INTEGER NOT NULL DEFAULT 0 CHECK(failed >= 0),
        locked_until INTEGER NOT NULL DEFAULT 0,
        lock_level INTEGER NOT NULL DEFAULT 0 CHECK(lock_level >= 0),
        set_at TEXT NOT NULL
      );`);
    },
    // Down: every family device and every child code is lost; parents set them again.
    down(db) {
      db.exec('DROP TABLE IF EXISTS learner_codes');
      db.exec('DROP TABLE IF EXISTS family_devices');
    },
  },
  {
    version: 30,
    name: 'plans_orders_grants',
    // VP-3: plans and prepaid periods. `plans` holds the prices (in piasters, VAT included) and limits; they are edited by the owner in the admin plans table, never in code.
    // `orders` is one payment attempt of one parent (idempotent by its id; no card data is ever stored, only the gateway's own references). `plan_grants` is the period a paid
    // order opens. Nothing here changes what a family can do until the flag PAYMENTS_ENABLED is turned on.
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS plans(
        id TEXT PRIMARY KEY CHECK(id IN ('FREE','CHILD','FAMILY')),
        name_ar TEXT NOT NULL, name_en TEXT NOT NULL,
        price_month_minor INTEGER NOT NULL CHECK(price_month_minor >= 0),
        price_year_minor INTEGER NOT NULL CHECK(price_year_minor >= 0),
        max_children INTEGER NOT NULL CHECK(max_children >= 1),
        levels_open INTEGER CHECK(levels_open IS NULL OR levels_open >= 1),
        practice_per_day INTEGER CHECK(practice_per_day IS NULL OR practice_per_day >= 0),
        active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
        sort INTEGER NOT NULL,
        updated_at TEXT NOT NULL, updated_by TEXT
      );
      CREATE TABLE IF NOT EXISTS orders(
        id TEXT PRIMARY KEY,
        guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        plan_id TEXT NOT NULL REFERENCES plans(id),
        period TEXT NOT NULL CHECK(period IN ('MONTH','YEAR')),
        amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
        currency TEXT NOT NULL CHECK(currency = 'EGP'),
        status TEXT NOT NULL CHECK(status IN ('CREATED','PAID','FAILED','CANCELED','REVIEW','REFUND_PENDING','REFUNDED')),
        provider TEXT NOT NULL,
        gateway_session_id TEXT,
        gateway_txn_id TEXT,
        captured_minor INTEGER CHECK(captured_minor IS NULL OR captured_minor >= 0),
        refund_txn_id TEXT,
        receipt_sent INTEGER NOT NULL DEFAULT 0 CHECK(receipt_sent IN (0,1)),
        refund_reason TEXT,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL, paid_at TEXT, refunded_at TEXT
      );
      CREATE INDEX IF NOT EXISTS orders_guardian ON orders(guardian_id, created_at);
      CREATE TABLE IF NOT EXISTS plan_grants(
        id TEXT PRIMARY KEY,
        guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        plan_id TEXT NOT NULL REFERENCES plans(id),
        order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
        starts_at TEXT NOT NULL, ends_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','REFUNDED')),
        reminded_7 INTEGER NOT NULL DEFAULT 0 CHECK(reminded_7 IN (0,1)),
        reminded_1 INTEGER NOT NULL DEFAULT 0 CHECK(reminded_1 IN (0,1)),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS plan_grants_guardian ON plan_grants(guardian_id, ends_at);`);
      // Prices decided by the owner on 2026-12-22 (EGP, VAT included). They are rows, so the admin changes them without a release.
      const at = new Date().toISOString();
      const put = db.prepare('INSERT OR IGNORE INTO plans(id,name_ar,name_en,price_month_minor,price_year_minor,max_children,levels_open,practice_per_day,active,sort,updated_at,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
      put.run('FREE', 'مجاني', 'Free', 0, 0, 4, 1, 10, 1, 1, at, 'migration');   // the owner set no child limit for the free level, so it is the widest one
      put.run('CHILD', 'طفل', 'Child', 19900, 199000, 1, null, null, 1, 2, at, 'migration');
      put.run('FAMILY', 'عائلة', 'Family', 29900, 299000, 4, null, null, 1, 3, at, 'migration');
    },
    // Down: every plan, order and paid period is lost. Back up first. Families keep full access while PAYMENTS_ENABLED is off.
    down(db) {
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='orders'").get() && db.prepare('SELECT COUNT(*) AS n FROM orders').get().n > 0) throw new Error('orders_exist_rollback_refused');
      db.exec('DROP TABLE IF EXISTS plan_grants');
      db.exec('DROP TABLE IF EXISTS orders');
      db.exec('DROP TABLE IF EXISTS plans');
    },
  },
  {
    version: 31,
    name: 'mission_content_versions',
    // VP-23 (step 14): the version of each mission that the progress of the children belongs to. A mission that is not listed is version 1.
    up(db) {
      db.exec('CREATE TABLE IF NOT EXISTS mission_content_versions(mission_id TEXT PRIMARY KEY, version INTEGER NOT NULL CHECK(version >= 1), updated_at TEXT NOT NULL)');
    },
    down(db) {
      db.exec('DROP TABLE IF EXISTS mission_content_versions');
    },
  },
  {
    version: 32,
    name: 'mistake_cards',
    // VP-16 (step 17): the mistakes a child chose to keep, and the wrong option Azouz picked in a practice item (null: an ordinary item).
    up(db) {
      db.exec(`CREATE TABLE IF NOT EXISTS mistake_cards(
        id TEXT PRIMARY KEY,
        learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        mission_id TEXT NOT NULL,
        step INTEGER NOT NULL,
        given_json TEXT,
        card_json TEXT NOT NULL,
        due TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(learner_id, mission_id, step))`);
      db.exec('CREATE INDEX IF NOT EXISTS mistake_cards_due ON mistake_cards(learner_id, due)');
      if (!db.prepare("SELECT 1 FROM pragma_table_info('practice_items') WHERE name='azouz'").get()) db.exec('ALTER TABLE practice_items ADD COLUMN azouz TEXT');
    },
    down(db) {
      db.exec('DROP TABLE IF EXISTS mistake_cards');
      if (db.prepare("SELECT 1 FROM pragma_table_info('practice_items') WHERE name='azouz'").get()) db.exec('ALTER TABLE practice_items DROP COLUMN azouz');
    },
  },
  {
    version: 33,
    name: 'data_driven_plans',
    dependsOn: [30],
    // VP-12: rebuild the billing tables into the published-catalogue model.
    // runMigrations({foreignKeysOff:true}) disables FK actions outside the transaction.
    up(db) {
      db.exec(`
        CREATE TABLE catalog_versions(id INTEGER PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('DRAFT','PUBLISHED','ARCHIVED')),
          body_json TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL, created_by TEXT, published_at TEXT, published_by TEXT);
        CREATE UNIQUE INDEX one_published ON catalog_versions(status) WHERE status='PUBLISHED';
        CREATE TABLE plans_new(id TEXT PRIMARY KEY CHECK(id GLOB '[A-Z]*' AND length(id) BETWEEN 2 AND 24),
          name_ar TEXT NOT NULL, name_en TEXT NOT NULL, legacy INTEGER NOT NULL DEFAULT 0 CHECK(legacy IN (0,1)),
          max_children INTEGER, sort INTEGER NOT NULL, price_month_minor INTEGER NOT NULL DEFAULT 0,
          price_year_minor INTEGER NOT NULL DEFAULT 0, levels_open INTEGER, practice_per_day INTEGER,
          active INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT '', updated_by TEXT);
        INSERT INTO plans_new(id,name_ar,name_en,legacy,max_children,sort,price_month_minor,price_year_minor,levels_open,practice_per_day,active,updated_at,updated_by)
          SELECT id,name_ar,name_en,CASE id WHEN 'FREE' THEN 0 ELSE 1 END,max_children,sort,price_month_minor,price_year_minor,levels_open,practice_per_day,active,updated_at,updated_by FROM plans;
        CREATE TABLE orders_new(id TEXT PRIMARY KEY, guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          plan_id TEXT REFERENCES plans(id), period TEXT NOT NULL CHECK(period IN ('MONTH','YEAR')),
          amount_minor INTEGER NOT NULL CHECK(amount_minor > 0), currency TEXT NOT NULL CHECK(length(currency)=3),
          exponent INTEGER NOT NULL DEFAULT 2 CHECK(exponent BETWEEN 0 AND 3), country TEXT NOT NULL DEFAULT 'EG',
          catalog_version INTEGER REFERENCES catalog_versions(id), quote_json TEXT,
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
          learner_id TEXT, plan_id TEXT NOT NULL REFERENCES plans(id), order_id TEXT REFERENCES orders(id), catalog_version INTEGER REFERENCES catalog_versions(id),
          starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','REFUNDED')),
          reminded_7 INTEGER NOT NULL DEFAULT 0 CHECK(reminded_7 IN (0,1)), reminded_1 INTEGER NOT NULL DEFAULT 0 CHECK(reminded_1 IN (0,1)), created_at TEXT NOT NULL);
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
      const at = new Date().toISOString();
      const put = db.prepare('INSERT INTO plans(id,name_ar,name_en,legacy,max_children,sort,price_month_minor,price_year_minor,levels_open,practice_per_day,active,updated_at,updated_by) VALUES(?,?,?,0,?,?,?,?,?,?,1,?,?) ON CONFLICT(id) DO UPDATE SET name_ar=excluded.name_ar,name_en=excluded.name_en,max_children=excluded.max_children,sort=excluded.sort');
      for (const p of PLAN_SEED.plans) {
        const egp = p.egp || {};
        put.run(p.id, p.name_ar, p.name_en, p.id === 'MAX' ? PLAN_SEED.family.max_children : null, p.sort, egp.month || 0, egp.year || 0, p.id === 'FREE' ? 1 : null, p.id === 'FREE' ? 10 : null, at, 'migration');
        db.prepare('UPDATE plans SET price_month_minor=?,price_year_minor=?,levels_open=?,practice_per_day=?,active=1,updated_at=?,updated_by=? WHERE id=?')
          .run(egp.month || 0, egp.year || 0, p.id === 'FREE' ? 1 : null, p.id === 'FREE' ? 10 : null, at, 'migration', p.id);
      }
      db.prepare("INSERT INTO catalog_versions(status,body_json,note,created_at,created_by,published_at,published_by) VALUES('PUBLISHED',?,?,?,'migration',?,'migration')")
        .run(JSON.stringify(PLAN_SEED), 'first catalogue', at, at);
      const broken = db.prepare('PRAGMA foreign_key_check').all();
      if (broken.length) throw new Error('foreign_key_check:' + JSON.stringify(broken.slice(0, 3)));
    },
    down(db) {
      if (db.prepare('SELECT COUNT(*) AS n FROM orders').get().n > 0) throw new Error('orders_exist_rollback_refused');
      db.exec('DROP TABLE IF EXISTS learner_worlds; DROP TABLE IF EXISTS fx_rates; DROP TABLE IF EXISTS order_items; DROP TABLE IF EXISTS catalog_versions; DROP TABLE IF EXISTS plan_grants; DROP TABLE IF EXISTS orders; DROP TABLE IF EXISTS plans;');
    },
  },
];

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
export function runMigrations(db, { log = () => {}, foreignKeysOff = false } = {}) {
  ensureMigrationsTable(db);
  const done = appliedVersions(db);
  const ordered = [...migrations].sort((a, b) => a.version - b.version);
  const applied = [];
  for (const migration of ordered) {
    if (done.has(migration.version)) continue;
    if (foreignKeysOff) db.exec('PRAGMA foreign_keys=OFF');
    db.exec('BEGIN');
    try {
      migration.up(db);
      if (foreignKeysOff) {
        const broken = db.prepare('PRAGMA foreign_key_check').all();
        if (broken.length) throw new Error('foreign_key_check:' + JSON.stringify(broken.slice(0, 3)));
      }
      db.prepare('INSERT INTO schema_migrations(version,name,applied_at) VALUES(?,?,?)')
        .run(migration.version, migration.name, new Date().toISOString());
      db.exec('COMMIT');
      applied.push(migration.version);
      log(`migration ${migration.version} (${migration.name}) applied`);
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`migration ${migration.version} (${migration.name}) failed: ${err.message}`);
    } finally {
      if (foreignKeysOff) db.exec('PRAGMA foreign_keys=ON');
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
    const done = appliedVersions(db);
    const dependents = migrations.filter(m => (m.dependsOn || []).includes(version) && done.has(m.version)).sort((a,b) => b.version - a.version);
    for (const dependent of dependents) {
      if (typeof dependent.down === 'function') dependent.down(db);
      db.prepare('DELETE FROM schema_migrations WHERE version=?').run(dependent.version);
    }
    migration.down(db);
    db.prepare('DELETE FROM schema_migrations WHERE version=?').run(version);
    // A later migration that changes this one's table is gone with the table: forget it too, so it runs again.
    for (const m of migrations) if ((m.dependsOn || []).includes(version)) db.prepare('DELETE FROM schema_migrations WHERE version=?').run(m.version);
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
