// T018 (P-69): the generator registry. A generator is the unit of the library: every mission is the output of a registered generator.
// Definitions are code (definitions.mjs, added by P-37 to P-39). The database keeps only the switch and the last property-test result of each,
// so a generator with no row is OFF and untested, and only counts for the coverage gate once it is tested for its current version and switched on.
import {readFileSync} from 'node:fs';
import {CATALOG_TYPES} from './catalog-types.mjs';
import {DOMAINS} from './mandatory-types.mjs';

const SKILLS = JSON.parse(readFileSync(new URL('../../../shared/data/skills.json', import.meta.url), 'utf8')).skills;
const CHECKS = new Set(JSON.parse(readFileSync(new URL('../../../shared/data/constitution.json', import.meta.url), 'utf8')).checks.map(c => c.id));
export const SKILL_BY_ID = new Map(SKILLS.map(s => [s.id, s]));
export const ALL_SKILLS = SKILLS;

export const GENERATOR_KINDS = Object.freeze(['CONSTRUCTIVE', 'TEMPLATE_FAMILY']);
/** G2 of the build order: a generator passes when 10,000 seeds give a correct answer, no harmful repeat and values inside the limits. */
export const REQUIRED_SEEDS = 10000;
export const MIN_FAMILY_CAPACITY = 3;
const ID = /^[a-z][a-z0-9_.-]{2,59}$/;
const OWNER = /^P-\d{2}$/;
// The code never names a model (kit rule): a definition field that looks like one is refused.
const MODEL_NAME = /gpt|claude|llama|gemini|qwen|mistral|deepseek|sonnet|haiku|opus|o1-|anthropic|openai/i;
const problem = (code, detail) => Object.assign(new Error(code + (detail ? ': ' + detail : '')), {code, detail});

/** Returns the clean definition or throws invalid_generator with the first problem named. */
export function validateDefinition(d) {
  const bad = why => { throw problem('invalid_generator', (d && d.id ? d.id + ' ' : '') + why); };
  if (!d || typeof d !== 'object' || Array.isArray(d)) bad('not an object');
  if (typeof d.id !== 'string' || !ID.test(d.id)) bad('id');
  const type = CATALOG_TYPES.get(d.activity_type);
  if (!type) bad('activity_type is not in the catalog');
  if (!Array.isArray(d.domains) || !d.domains.length || new Set(d.domains).size !== d.domains.length || !d.domains.every(x => DOMAINS.includes(x))) bad('domains');
  if (!Array.isArray(d.bands) || !d.bands.length || new Set(d.bands).size !== d.bands.length || !d.bands.every(b => type.bands.includes(b))) bad('bands (each must be allowed for ' + d.activity_type + ': ' + type.bands.join('') + ')');
  if (!Array.isArray(d.skills) || !d.skills.length || new Set(d.skills).size !== d.skills.length) bad('skills');
  for (const id of d.skills) {
    const skill = SKILL_BY_ID.get(id);
    if (!skill) bad('unknown skill ' + id);
    if (!d.domains.includes(skill.domain)) bad('skill ' + id + ' is outside the listed domains');
    if (!d.bands.includes(skill.band)) bad('skill ' + id + ' is outside the listed bands');
  }
  if (!GENERATOR_KINDS.includes(d.kind)) bad('kind');
  if (!Number.isInteger(d.version) || d.version < 1) bad('version');
  if (!Number.isInteger(d.capacity) || d.capacity < 1) bad('capacity');
  if (d.kind === 'TEMPLATE_FAMILY' && d.capacity < MIN_FAMILY_CAPACITY) bad('a template family needs capacity >= ' + MIN_FAMILY_CAPACITY);
  if (!Array.isArray(d.constitution_checks) || !d.constitution_checks.length || !d.constitution_checks.every(c => CHECKS.has(c))) bad('constitution_checks (every id must exist in the constitution, and the list is not empty)');
  if (typeof d.owner !== 'string' || !OWNER.test(d.owner)) bad('owner (a prompt id such as P-37)');
  for (const [field, value] of Object.entries(d)) for (const text of [].concat(value).filter(v => typeof v === 'string')) if (MODEL_NAME.test(text)) bad('a model name in ' + field);
  return Object.freeze({id: d.id, activity_type: d.activity_type, domains: [...d.domains], bands: [...d.bands], skills: [...d.skills], kind: d.kind, version: d.version, capacity: d.capacity, constitution_checks: [...d.constitution_checks], owner: d.owner});
}

/** Validates a list: every row, and no id twice. */
export function loadDefinitions(list) {
  const seen = new Set(), out = [];
  for (const d of list) {
    const clean = validateDefinition(d);
    if (seen.has(clean.id)) throw problem('invalid_generator', clean.id + ' appears twice');
    seen.add(clean.id); out.push(clean);
  }
  return Object.freeze(out);
}

/** True when the last property run is for the current version, passed, and used enough seeds. */
export const testsPassing = (def, state) => !!state && state.tests_passed === 1 && state.tested_version === def.version && state.tested_seeds >= REQUIRED_SEEDS;
/** True when the generator counts for the coverage gate: switched on FOR THIS VERSION by a person, and tested for it. A version change needs a new switch. */
export const isEligible = (def, state) => !!state && state.enabled === 1 && state.enabled_version === def.version && testsPassing(def, state);

export function createGeneratorRegistry({db, definitions, audit, now = () => new Date().toISOString()}) {
  // Whatever list is passed (a test, a future caller) goes through the same checks as the shipped one.
  const defs = new Map(loadDefinitions(definitions).map(d => [d.id, d]));
  const inTransaction = fn => { if (db.isTransaction) return fn(); db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { if (db.isTransaction) db.exec('ROLLBACK'); throw e; } };
  const state = id => db.prepare('SELECT * FROM generator_state WHERE generator_id=?').get(id) || null;
  const need = id => { const d = typeof id === 'string' ? defs.get(id) : null; if (!d) throw problem('not_found'); return d; };
  const cleanReason = r => { const t = typeof r === 'string' ? r.trim() : ''; if (t.length < 5 || t.length > 300) throw problem('reason_required'); return t; };
  const view = d => {
    const s = state(d.id);
    return {...d, enabled: !!s && s.enabled === 1, tests: {status: !s || !s.tested_at ? 'not_run' : s.tests_passed !== 1 ? 'failing' : s.tested_version !== d.version ? 'stale' : s.tested_seeds < REQUIRED_SEEDS ? 'too_few_seeds' : 'passing', seeds: s?.tested_seeds ?? 0, version: s?.tested_version ?? null, at: s?.tested_at ?? null}, eligible: isEligible(d, s)};
  };
  const api = {
    definitions: () => [...defs.values()],
    list: () => [...defs.values()].map(view),
    get: id => view(need(id)),
    /** Used by the coverage gate: the definitions that count today. */
    eligible: () => [...defs.values()].filter(d => isEligible(d, state(d.id))),

    /** The property-test runner (P-37 on) writes its result here. A run for an older version never counts for the current one. */
    recordPropertyRun(id, {version, seeds, passed}, actor = 'system') {
      const d = need(id);
      if (!Number.isInteger(version) || version < 1 || !Number.isInteger(seeds) || seeds < 0 || typeof passed !== 'boolean') throw problem('invalid_run');
      inTransaction(() => {
        const wasOn = state(d.id)?.enabled === 1;
        db.prepare('INSERT INTO generator_state(generator_id,enabled,tested_version,tested_seeds,tests_passed,tested_at,updated_by,updated_at) VALUES(?,0,?,?,?,?,?,?) ON CONFLICT(generator_id) DO UPDATE SET tested_version=excluded.tested_version,tested_seeds=excluded.tested_seeds,tests_passed=excluded.tests_passed,tested_at=excluded.tested_at,updated_by=excluded.updated_by,updated_at=excluded.updated_at')
          .run(d.id, version, seeds, passed ? 1 : 0, now(), actor, now());
        audit?.(actor, 'GENERATOR_TESTED:' + (passed ? 'pass' : 'fail') + ':v' + version, 'generator', d.id);
        // A new result that does not pass for the current version switches the generator off (and says so in the audit): it must not keep serving the gate on an old pass.
        if (!(passed && version === d.version && seeds >= REQUIRED_SEEDS)) {
          db.prepare('UPDATE generator_state SET enabled=0, enabled_version=NULL WHERE generator_id=?').run(d.id);
          if (wasOn) audit?.(actor, 'GENERATOR_DISABLED', 'generator', d.id);
        }
      });
      return api.get(d.id);
    },

    setEnabled(id, enabled, {actor, reason}) {
      const d = need(id), why = cleanReason(reason);
      if (typeof enabled !== 'boolean') throw problem('invalid_run');
      // The check and the write are one step, so a run that lands in between cannot slip past it. Repeating the same switch writes and audits nothing.
      return inTransaction(() => {
        if (enabled && !testsPassing(d, state(id))) throw problem('tests_required');
        const before = state(id);
        if ((before?.enabled === 1 && before.enabled_version === d.version) === enabled) return {...api.get(d.id), reason: why, changed: false};
        db.prepare('INSERT INTO generator_state(generator_id,enabled,enabled_version,updated_by,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(generator_id) DO UPDATE SET enabled=excluded.enabled,enabled_version=excluded.enabled_version,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(d.id, enabled ? 1 : 0, enabled ? d.version : null, actor, now());
        audit?.(actor, enabled ? 'GENERATOR_ENABLED:v' + d.version : 'GENERATOR_DISABLED', 'generator', d.id);
        return {...api.get(d.id), reason: why, changed: true};
      });
    },
  };
  return api;
}
