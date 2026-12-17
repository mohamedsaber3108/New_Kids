// T017 (P-67): the engine room. One card per engine of shared/data/engine_registry.json (E01 to E35): status, versioned config,
// last run, errors, cost, and a pause switch that falls back to the engine's documented safe behaviour.
// No row in engine_state means the engine is active, so nothing changes until staff pause one.
import {readFileSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {moduleFor} from './engine-modules.mjs';

const REGISTRY_URL = new URL('../../../shared/data/engine_registry.json', import.meta.url);
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const REGISTRY = JSON.parse(readFileSync(REGISTRY_URL, 'utf8'));
export const MODULES = Object.freeze(Object.fromEntries(REGISTRY.engines.map(e => [e.id, moduleFor(e)]).filter(([, m]) => m)));

const problem = code => Object.assign(new Error(code), {code});
const REASON_MIN = 5, REASON_MAX = 300;
const ERROR_CODE = /^[a-z][a-z0-9_]{0,39}$/;
const ENGINE_ID = /^E\d\d$/;
const LEDGER_ROLE = /^[a-z][a-z0-9_]{0,29}$/, LEDGER_TUPLE = /^[A-Za-z0-9_.:/-]{1,80}$/, LEDGER_BATCH = /^[A-Za-z0-9_.:-]{1,60}$/;
export const ERROR_WINDOW_MS = 60 * 60 * 1000;

/** Every engine of the registry has a module and every module is in the registry. Boot checks this (the kit's registerEngine rule). */
export function completeness() {
  const ids = new Set(REGISTRY.engines.map(e => e.id));
  return {
    missing: [...ids].filter(id => !MODULES[id]),
    extra: Object.keys(MODULES).filter(id => !ids.has(id)),
    total: ids.size,
  };
}

/** The config schema of one engine, from what the registry says it can do. */
export function configSchema(mod) {
  const schema = {error_pause_threshold: {type: 'integer', min: 0, max: 100, default: 0}};
  if (mod.controls.includes('schedule')) schema.schedule = {type: 'enum', values: ['off', 'hourly', 'daily', 'weekly'], default: 'off'};
  if (mod.externalService) schema.budget_cap_usd = {type: 'number', min: 0, max: 1000, default: 0};
  return schema;
}

export const defaultsOf = schema => Object.fromEntries(Object.entries(schema).map(([k, f]) => [k, f.default]));

/** Returns the clean config (defaults filled in) or throws invalid_config. Unknown keys are refused. */
export function validateConfig(schema, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw problem('invalid_config');
  const out = defaultsOf(schema);
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(schema, key)) throw problem('invalid_config');
    const f = schema[key];
    if (f.type === 'enum') { if (!f.values.includes(value)) throw problem('invalid_config'); }
    else if (f.type === 'integer') { if (!Number.isInteger(value) || value < f.min || value > f.max) throw problem('invalid_config'); }
    else if (typeof value !== 'number' || !Number.isFinite(value) || value < f.min || value > f.max) throw problem('invalid_config');
    out[key] = value;
  }
  return out;
}

const cleanReason = reason => {
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (text.length < REASON_MIN || text.length > REASON_MAX) throw problem('reason_required');
  return text;
};

/** The start of the current UTC day. The daily numbers and caps use this boundary. */
export const dayStart = at => new Date(at).toISOString().slice(0, 10) + 'T00:00:00.000Z';

/** CostLedger of the kit contract: every paid call is written here; getBinding reads spentToday for the cap. */
export function createCostLedger({db, now = () => new Date().toISOString()}) {
  return {
    record({engine_id, role, tuple, cost_usd, batch_id = null}) {
      // Fixed short words and ids only (a key or a sentence is refused), so nothing secret can land in this table.
      if (!ENGINE_ID.test(String(engine_id)) || !LEDGER_ROLE.test(String(role)) || !LEDGER_TUPLE.test(String(tuple)) || (batch_id !== null && !LEDGER_BATCH.test(String(batch_id))) || !(cost_usd >= 0) || !Number.isFinite(cost_usd)) throw problem('invalid_cost');
      db.prepare('INSERT INTO cost_ledger(id,engine_id,role,tuple,cost_usd,batch_id,at) VALUES(?,?,?,?,?,?,?)').run(randomUUID(), engine_id, role, tuple, cost_usd, batch_id, now());
    },
    spentToday: (engineId, role = null) => db.prepare(`SELECT COALESCE(SUM(cost_usd),0) AS s FROM cost_ledger WHERE engine_id=? AND at>=?${role ? ' AND role=?' : ''}`).get(...[engineId, dayStart(now()), ...(role ? [role] : [])]).s,
    spentBatch: batchId => db.prepare('SELECT COALESCE(SUM(cost_usd),0) AS s FROM cost_ledger WHERE batch_id=?').get(batchId).s,
    spentAllToday: () => db.prepare('SELECT COALESCE(SUM(cost_usd),0) AS s FROM cost_ledger WHERE at>=?').get(dayStart(now())).s,
  };
}

/** createEngineRoom({db, audit, now}). audit(actor, action, targetType, targetId) writes one audit row. */
export function createEngineRoom({db, audit, now = () => new Date().toISOString()}) {
  const ledger = createCostLedger({db, now});
  const state = id => db.prepare('SELECT * FROM engine_state WHERE engine_id=?').get(id);
  const need = id => { if (typeof id !== 'string' || !Object.hasOwn(MODULES, id)) throw problem('not_found'); return MODULES[id]; };
  const event = (engineId, kind, detail = null) => db.prepare('INSERT INTO engine_events(id,engine_id,kind,detail,at) VALUES(?,?,?,?,?)').run(randomUUID(), engineId, kind, detail, now());
  const errorsSince = (id, sinceMs) => db.prepare("SELECT count(*) AS n FROM engine_events WHERE engine_id=? AND kind='error' AND at>=?").get(id, new Date(sinceMs).toISOString()).n;
  /** Runs fn in one transaction, or inside the caller's when one is open (so a pause called from a larger step stays atomic). */
  const inTransaction = fn => { if (db.isTransaction) return fn(); db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { if (db.isTransaction) db.exec('ROLLBACK'); throw e; } };
  const built = mod => mod.paths.length + mod.tables.length > 0 && mod.paths.every(p => existsSync(ROOT + p)) && mod.tables.every(t => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t));

  const room = {
    ledger,
    /** True unless staff paused the engine. Unknown ids are reported as active so a typo never switches something off by accident. */
    isActive(id) { const row = state(id); return !row || row.enabled === 1; },
    list: () => Object.keys(MODULES),

    config(id) {
      const mod = need(id), schema = configSchema(mod);
      const row = db.prepare('SELECT version, config_json FROM engine_config_versions WHERE engine_id=? ORDER BY version DESC LIMIT 1').get(id);
      return {version: row ? row.version : 0, values: row ? JSON.parse(row.config_json) : defaultsOf(schema), schema};
    },

    configHistory(id) {
      need(id);
      return db.prepare('SELECT version, config_json, reason, created_by, created_at FROM engine_config_versions WHERE engine_id=? ORDER BY version DESC LIMIT 20').all(id)
        .map(r => ({version: r.version, values: JSON.parse(r.config_json), reason: r.reason, createdBy: r.created_by, createdAt: r.created_at}));
    },

    setConfig(id, values, {actor, reason}) {
      const mod = need(id), clean = validateConfig(configSchema(mod), values), why = cleanReason(reason);
      return inTransaction(() => {
        const version = (db.prepare('SELECT max(version) AS v FROM engine_config_versions WHERE engine_id=?').get(id).v || 0) + 1;
        db.prepare('INSERT INTO engine_config_versions(engine_id,version,config_json,reason,created_by,created_at) VALUES(?,?,?,?,?,?)').run(id, version, JSON.stringify(clean), why, actor, now());
        event(id, 'config', 'v' + version);
        audit(actor, 'ENGINE_CONFIG_SET:v' + version, 'engine', id);
        return {version, values: clean};
      });
    },

    /** Rolling back never rewrites history: it writes the old values as a new version. */
    rollbackConfig(id, version, {actor, reason}) {
      need(id);
      if (!Number.isInteger(version) || version < 1) throw problem('not_found');
      const old = db.prepare('SELECT config_json FROM engine_config_versions WHERE engine_id=? AND version=?').get(id, version);
      if (!old) throw problem('not_found');
      return room.setConfig(id, JSON.parse(old.config_json), {actor, reason: cleanReason(reason)});
    },

    pause(id, {actor, reason}) {
      need(id);
      const why = cleanReason(reason);
      inTransaction(() => {
        db.prepare('INSERT INTO engine_state(engine_id,enabled,reason,updated_by,updated_at) VALUES(?,0,?,?,?) ON CONFLICT(engine_id) DO UPDATE SET enabled=0,reason=excluded.reason,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(id, why, actor, now());
        event(id, 'pause', null);
        audit(actor, 'ENGINE_PAUSED', 'engine', id);
      });
      return room.card(id);
    },

    resume(id, {actor, reason}) {
      need(id);
      const why = cleanReason(reason);
      inTransaction(() => {
        db.prepare('INSERT INTO engine_state(engine_id,enabled,reason,updated_by,updated_at) VALUES(?,1,?,?,?) ON CONFLICT(engine_id) DO UPDATE SET enabled=1,reason=excluded.reason,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(id, why, actor, now());
        event(id, 'resume', null);
        audit(actor, 'ENGINE_RESUMED', 'engine', id);
      });
      return room.card(id);
    },

    recordRun(id) { need(id); event(id, 'run'); },

    /** code is a short fixed word such as "timeout". Never pass child text. When the engine has an error threshold, passing it pauses the engine. */
    recordError(id, code) {
      need(id);
      if (typeof code !== 'string' || !ERROR_CODE.test(code)) throw problem('invalid_error_code');
      return inTransaction(() => {
        event(id, 'error', code);
        const limit = room.config(id).values.error_pause_threshold;
        if (limit > 0 && room.isActive(id) && errorsSince(id, Date.parse(now()) - ERROR_WINDOW_MS) >= limit) {
          room.pause(id, {actor: 'system', reason: 'automatic: ' + limit + ' errors in one hour'});
          return {paused: true};
        }
        return {paused: false};
      });
    },

    errorsSince,

    health(id) {
      const mod = need(id), ok = built(mod);
      return {ok, detail: ok ? 'built' : 'not_built', builtBy: mod.ownerPrompt};
    },

    card(id) {
      const mod = need(id), row = state(id), cfg = room.config(id), health = room.health(id);
      const lastRun = db.prepare("SELECT at FROM engine_events WHERE engine_id=? AND kind='run' ORDER BY at DESC LIMIT 1").get(id)?.at || null;
      const at = Date.parse(now());
      return {
        id, name: mod.name, ownerPrompt: mod.ownerPrompt, controls: mod.controls, externalService: mod.externalService,
        status: !row || row.enabled === 1 ? 'active' : 'paused',
        pausedReason: row && row.enabled === 0 ? row.reason : null,
        built: health.ok, health,
        pauseEnforced: mod.enforced,
        fallback: mod.fallback,
        config: {version: cfg.version, values: cfg.values, schema: cfg.schema},
        lastRun,
        errors: {lastHour: errorsSince(id, at - ERROR_WINDOW_MS), lastDay: errorsSince(id, at - 24 * ERROR_WINDOW_MS)},
        costTodayUsd: ledger.spentToday(id),
      };
    },

    cards: () => Object.keys(MODULES).map(room.card),
  };
  return room;
}
