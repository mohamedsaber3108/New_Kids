// T015 (P-22): versioned CMS content. Published DB content wins over the JS files; published versions are immutable.
// The newest row of an id that is PUBLISHED or RETIRED decides what learners see. Drafts and review rows never do.
import {createHash} from 'node:crypto';

export const CONTENT_KINDS = ['world', 'skill', 'mission', 'activity'];
export const CONTENT_STATUSES = ['DRAFT', 'PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED', 'RETIRED'];
export const TRANSITIONS = {
  DRAFT: ['PEDAGOGY_REVIEW'],
  PEDAGOGY_REVIEW: ['SAFETY_REVIEW', 'DRAFT'],
  SAFETY_REVIEW: ['PUBLISHED', 'DRAFT'],
  PUBLISHED: ['RETIRED'],
  RETIRED: [],
};
export const LIMITS = {title: 200, source: 2000, license: 200, attribution: 500, reviewedBy: 200, payloadBytes: 256 * 1024};
export const BANDS = ['A', 'B', 'C', 'D'];

const row = r => r ? ({...r, ai_generated: !!r.ai_generated, payload: JSON.parse(r.payload_json)}) : null;
const isText = (v, max) => typeof v === 'string' && v.length <= max;

/** BEGIN IMMEDIATE around one read-check-write unit, so two writers cannot both pass the same check. */
export function inTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { try { db.exec('ROLLBACK'); } catch { /* already closed */ } throw e; }
}

export function latestVersion(db, id) {
  return db.prepare('SELECT * FROM content_items WHERE id=? ORDER BY version DESC LIMIT 1').get(id) || null;
}
export function contentVersion(db, id, version) {
  return db.prepare('SELECT * FROM content_items WHERE id=? AND version=?').get(id, version) || null;
}
export function getContent(db, id) {
  const found = latestVersion(db, id);
  return found ? row(found) : null;
}
export function listVersions(db, id) {
  return db.prepare('SELECT id,version,status,title_ar,title_en,source,license,attribution,ai_generated,reviewed_by,created_at,updated_at FROM content_items WHERE id=? ORDER BY version').all(id);
}
export function tree(db, limit = 500, offset = 0) {
  const int = (v, d) => { const n = v === null || v === undefined || v === '' ? NaN : Math.trunc(Number(v)); return Number.isFinite(n) ? n : d; };
  const l = Math.min(Math.max(int(limit, 500), 1), 1000), o = Math.min(Math.max(int(offset, 0), 0), 1e9);
  return db.prepare('SELECT id,version,parent_id,kind,title_ar,title_en,status,updated_at FROM content_items c WHERE version=(SELECT max(version) FROM content_items WHERE id=c.id) ORDER BY kind,title_en,id LIMIT ? OFFSET ?').all(l, o);
}

const MISSION_KEYS = new Set(['id', 'world', 'ar', 'en', 'objectiveAr', 'objectiveEn', 'duration', 'skillAr', 'skillEn', 'level', 'questions', 'lessonAr', 'lessonEn', 'exampleAr', 'exampleEn', 'challengeAr', 'challengeEn']);
const QUESTION_KEYS = new Set(['ar', 'en', 'optionsAr', 'optionsEn', 'answer', 'hintAr', 'hintEn', 'explainAr', 'explainEn']);
// Payloads of every kind must not carry personal data or secrets.
const SENSITIVE_KEY = /(e-?mail|passw|passcode|pwd|token|secret|apikey|accesskey|privatekey|credential|authoriz|bearer|learnerid|guardianid|session|phone)/i;
const EMAIL_VALUE = /[^\s@]+@[^\s@]+\.[A-Za-z]{2,}/;
function assertNoSensitiveKeys(v, depth = 0) {
  if (depth > 20) throw new Error('invalid_payload');
  if (typeof v === 'string') { if (EMAIL_VALUE.test(v)) throw new Error('invalid_payload'); return; }
  if (Array.isArray(v)) return v.forEach(x => assertNoSensitiveKeys(x, depth + 1));
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (SENSITIVE_KEY.test(k.toLowerCase().replace(/[^a-z0-9]/g, ''))) throw new Error('invalid_payload'); assertNoSensitiveKeys(x, depth + 1); }
}

/** One mission payload in the shape the learner runtime scores. Used on create, patch and publish. */
export function validateMissionPayload(id, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('invalid_payload');
  if (payload.id !== id) throw new Error('payload_id_mismatch');
  // Only the known mission fields are allowed, so an answer key under a new name can never be stored.
  if (Object.keys(payload).some(k => !MISSION_KEYS.has(k))) throw new Error('invalid_payload');
  for (const k of ['objectiveAr', 'objectiveEn', 'skillAr', 'lessonAr', 'lessonEn', 'exampleAr', 'exampleEn', 'challengeAr', 'challengeEn']) if (payload[k] !== undefined && typeof payload[k] !== 'string') throw new Error('invalid_payload');
  if (payload.level !== undefined && !Number.isFinite(payload.level)) throw new Error('invalid_payload');
  for (const k of ['ar', 'en', 'skillEn']) if (typeof payload[k] !== 'string' || !payload[k]) throw new Error('invalid_payload');
  if (typeof payload.world !== 'string' || !payload.world) throw new Error('invalid_payload');
  if (!Array.isArray(payload.questions) || payload.questions.length < 1 || payload.questions.length > 20) throw new Error('invalid_questions');
  for (const q of payload.questions) {
    if (!q || typeof q !== 'object') throw new Error('invalid_questions');
    if (Object.keys(q).some(k => !QUESTION_KEYS.has(k))) throw new Error('invalid_questions');
    const {optionsAr, optionsEn, answer} = q;
    if (!Array.isArray(optionsAr) || !Array.isArray(optionsEn) || optionsAr.length !== optionsEn.length || optionsEn.length < 2 || optionsEn.length > 6) throw new Error('invalid_questions');
    if (!Number.isInteger(answer) || answer < 0 || answer >= optionsEn.length) throw new Error('invalid_questions');
    if (typeof q.ar !== 'string' || typeof q.en !== 'string' || !q.ar || !q.en) throw new Error('invalid_questions');
    if (![...optionsAr, ...optionsEn].every(o => typeof o === 'string' && o)) throw new Error('invalid_questions');
    for (const h of ['hintAr', 'hintEn', 'explainAr', 'explainEn']) if (q[h] !== undefined && typeof q[h] !== 'string') throw new Error('invalid_questions');
  }
}

function checkFields(db, id, f) {
  if (f.titleAr !== undefined && (!isText(f.titleAr, LIMITS.title) || !f.titleAr.trim())) throw new Error('invalid_fields');
  if (f.titleEn !== undefined && (!isText(f.titleEn, LIMITS.title) || !f.titleEn.trim())) throw new Error('invalid_fields');
  if (f.source !== undefined && !isText(f.source, LIMITS.source)) throw new Error('invalid_fields');
  if (f.license !== undefined && !isText(f.license, LIMITS.license)) throw new Error('invalid_fields');
  if (f.attribution !== undefined && !isText(f.attribution, LIMITS.attribution)) throw new Error('invalid_fields');
  if (f.reviewedBy !== undefined && !isText(f.reviewedBy, LIMITS.reviewedBy)) throw new Error('invalid_fields');
  if (f.aiGenerated !== undefined && typeof f.aiGenerated !== 'boolean') throw new Error('invalid_fields');
  if (f.parentId !== undefined && f.parentId !== null) {
    if (typeof f.parentId !== 'string' || f.parentId === id || !latestVersion(db, f.parentId)) throw new Error('invalid_parent');
    // no cycles: walk up from the parent
    for (let cur = latestVersion(db, f.parentId), hops = 0; cur && hops < 50; cur = cur.parent_id ? latestVersion(db, cur.parent_id) : null, hops++) {
      if (cur.parent_id === id || cur.id === id) throw new Error('invalid_parent');
    }
  }
  if (f.payload !== undefined) assertNoSensitiveKeys(f.payload);
  if (f.payload !== undefined && Buffer.byteLength(JSON.stringify(f.payload ?? {})) > LIMITS.payloadBytes) throw new Error('payload_too_large');
}

export function createDraft(db, {id, parentId = null, kind, titleAr, titleEn, payload, source = '', license = '', attribution = '', aiGenerated = false, reviewedBy = '', actor = null, at}) {
  if (!CONTENT_KINDS.includes(kind)) throw new Error('invalid_kind');
  if (titleAr === undefined || titleEn === undefined) throw new Error('invalid_fields');
  return inTransaction(db, () => {
    checkFields(db, id, {titleAr, titleEn, source, license, attribution, reviewedBy, aiGenerated, parentId, payload});
    if (kind === 'mission') validateMissionPayload(id, payload);
    db.prepare(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at)
      VALUES(?,1,?,?,?,?,?,'DRAFT',?,?,?,?,?,?,?,?)`)
      .run(id, parentId, kind, titleAr.trim(), titleEn.trim(), JSON.stringify(payload ?? {}), source, license, attribution, aiGenerated ? 1 : 0, reviewedBy, actor, at, at);
    return getContent(db, id);
  });
}

export function updateDraft(db, id, patch, at) {
  return inTransaction(db, () => {
    const current = latestVersion(db, id);
    if (!current) throw new Error('not_found');
    if (current.status !== 'DRAFT') throw new Error('not_draft');
    checkFields(db, id, patch);
    const payload = patch.payload !== undefined ? patch.payload : JSON.parse(current.payload_json);
    if (current.kind === 'mission' && patch.payload !== undefined) validateMissionPayload(id, payload);
    const next = {
      title_ar: patch.titleAr !== undefined ? patch.titleAr.trim() : current.title_ar,
      title_en: patch.titleEn !== undefined ? patch.titleEn.trim() : current.title_en,
      payload_json: JSON.stringify(payload),
      source: patch.source ?? current.source,
      license: patch.license ?? current.license,
      attribution: patch.attribution ?? current.attribution,
      ai_generated: patch.aiGenerated === undefined ? current.ai_generated : (patch.aiGenerated ? 1 : 0),
      reviewed_by: patch.reviewedBy ?? current.reviewed_by,
      parent_id: patch.parentId === undefined ? current.parent_id : patch.parentId,
    };
    const r = db.prepare("UPDATE content_items SET title_ar=?,title_en=?,payload_json=?,source=?,license=?,attribution=?,ai_generated=?,reviewed_by=?,parent_id=?,updated_at=? WHERE id=? AND version=? AND status='DRAFT'")
      .run(next.title_ar, next.title_en, next.payload_json, next.source, next.license, next.attribution, next.ai_generated, next.reviewed_by, next.parent_id, at, id, current.version);
    if (r.changes !== 1) throw new Error('version_conflict');
    return getContent(db, id);
  });
}

function copyRow(db, id, version, status, src, at, actor) {
  db.prepare(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, version, src.parent_id, src.kind, src.title_ar, src.title_en, src.payload_json, status, src.source, src.license, src.attribution, src.ai_generated, src.reviewed_by, actor, at, at);
}

/** A new DRAFT copy of the newest version. Not allowed while a review is open, so no review row is orphaned. */
export function forkDraft(db, id, at, actor) {
  return inTransaction(db, () => {
    const current = latestVersion(db, id);
    if (!current) throw new Error('not_found');
    if (current.status === 'DRAFT') return {item: row(current), created: false};
    if (!['PUBLISHED', 'RETIRED'].includes(current.status)) throw new Error('open_draft');
    copyRow(db, id, current.version + 1, 'DRAFT', current, at, actor);
    return {item: getContent(db, id), created: true};
  });
}

function assertPublishable(current) {
  const payload = JSON.parse(current.payload_json);
  if (!current.source || !current.license || !current.attribution || !current.reviewed_by) throw new Error('metadata_required');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('metadata_required');
  if (current.kind === 'mission') validateMissionPayload(current.id, payload);
}

export function transition(db, id, to, at) {
  return inTransaction(db, () => {
    const current = latestVersion(db, id);
    if (!current) throw new Error('not_found');
    if (current.status === 'RETIRED') throw new Error('immutable');
    if (to === 'RETIRED' && ['DRAFT', 'PEDAGOGY_REVIEW', 'SAFETY_REVIEW'].includes(current.status)) {
      // Emergency retire: an open draft must never keep unsafe live content online. The live published row goes offline.
      const live = liveRow(db.prepare('SELECT * FROM content_items WHERE id=? ORDER BY version DESC').all(id));
      if (!live) throw new Error('invalid_transition');
      const r = db.prepare("UPDATE content_items SET status='RETIRED',updated_at=? WHERE id=? AND version=? AND status='PUBLISHED'").run(at, id, live.version);
      if (r.changes !== 1) throw new Error('version_conflict');
      return {...getContent(db, id), retiredVersion: live.version, retired: true};
    }
    if (!CONTENT_STATUSES.includes(to) || !(TRANSITIONS[current.status] || []).includes(to)) throw new Error('invalid_transition');
    if (to === 'PUBLISHED') assertPublishable(current);
    const r = db.prepare('UPDATE content_items SET status=?,updated_at=? WHERE id=? AND version=? AND status=?').run(to, at, id, current.version, current.status);
    if (r.changes !== 1) throw new Error('version_conflict');
    return getContent(db, id);
  });
}

/** Restores an earlier published version as a NEW version. It is checked like a publish, and needs no open draft. */
export function rollback(db, id, version, at, actor) {
  return inTransaction(db, () => {
    const source = contentVersion(db, id, Number(version));
    if (!source || !['PUBLISHED', 'RETIRED'].includes(source.status)) throw new Error('not_published');
    const latest = latestVersion(db, id);
    if (!['PUBLISHED', 'RETIRED'].includes(latest.status)) throw new Error('open_draft');
    if (source.version === latest.version && latest.status === 'PUBLISHED') throw new Error('already_live');
    assertPublishable(source);
    copyRow(db, id, latest.version + 1, 'PUBLISHED', source, at, actor);
    return getContent(db, id);
  });
}

const HIDDEN_KEYS = new Set(['answer', 'answers', 'answer_key_ref', 'blanks', 'correct', 'correct_id', 'correct_ids', 'correct_why_id', 'distractor_misconceptions', 'key', 'keys', 'misconception', 'misconception_id', 'misconceptions', 'reason_quality', 'rubric', 'solution']);
const HIDDEN_PATTERN = /(answer|correct|solution|expected|rubric)/i;
/** The learner view: every answer-like key is removed at any depth. */
export function publicPayload(payload) {
  const strip = v => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !HIDDEN_KEYS.has(k.toLowerCase()) && !HIDDEN_PATTERN.test(k)).map(([k, x]) => [k, strip(x)]));
    return v;
  };
  return strip(payload ?? {});
}

/** The row that decides what learners see for one id, from its rows newest first. RETIRED means offline (null). */
function liveRow(rows) {
  const deciding = rows.find(r => r.status === 'PUBLISHED' || r.status === 'RETIRED');
  return deciding && deciding.status === 'PUBLISHED' ? deciding : null;
}
const decided = rows => rows.some(r => r.status === 'PUBLISHED' || r.status === 'RETIRED');

/** Listed missions: live CMS rows, then the JS missions the CMS has no decided row for. */
export function publishedMissions(db, fallback = [], {raw = false, builtInOnly = false} = {}) {
  const view = raw ? m => m : publicPayload;
  const byId = new Map();
  // builtInOnly (the CMS engine E25 is paused): the JS list alone, in the same view, with no CMS row read.
  for (const r of builtInOnly ? [] : db.prepare("SELECT * FROM content_items WHERE kind='mission' ORDER BY id,version DESC").all()) {
    if (!byId.has(r.id)) byId.set(r.id, []);
    byId.get(r.id).push(r);
  }
  const out = [];
  for (const rows of byId.values()) {
    const live = liveRow(rows);
    if (!live) continue;
    try { out.push(view(JSON.parse(live.payload_json))); } catch { /* one bad row never takes the catalog down */ }
  }
  for (const m of fallback) if (!(byId.has(m.id) && decided(byId.get(m.id)))) out.push(view(m));
  // Keep the order of the JS list so the catalog does not shuffle; CMS-only missions follow in id order.
  const position = new Map(fallback.map((m, i) => [m.id, i]));
  return out.map((m, i) => [m, i]).sort((a, b) => (position.get(a[0].id) ?? 1e9) - (position.get(b[0].id) ?? 1e9) || a[1] - b[1]).map(x => x[0]);
}

/** Full mission for server-side scoring: the live version, or the JS mission when the CMS has no decided row. */
export function runtimeMission(db, id, fallback = [], {builtInOnly = false} = {}) {
  const rows = builtInOnly ? [] : db.prepare("SELECT * FROM content_items WHERE id=? AND kind='mission' ORDER BY version DESC").all(id);
  if (decided(rows)) {
    const live = liveRow(rows);
    if (!live) return null;
    try { return {mission: JSON.parse(live.payload_json), version: live.version}; } catch { return null; }
  }
  const found = fallback.find(m => m.id === id);
  return found ? {mission: found, version: 1} : null;
}

const hashOf = m => createHash('sha256').update(JSON.stringify(m)).digest('hex').slice(0, 16);

/** One-time import of the JS content as published version 1. Returns the ids whose JS file changed since the import. */
export function importExistingContent(db, missions, at) {
  const ins = db.prepare(`INSERT OR IGNORE INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at)
    VALUES(?,1,NULL,'mission',?,?,?,'PUBLISHED','import','owner','USAM Kids',0,'import','import',?,?)`);
  let count = 0;
  for (const m of missions || []) {
    const titleAr = m.title?.ar || m.titleAr || m.objectiveAr || m.id;
    const titleEn = m.title?.en || m.titleEn || m.objectiveEn || m.id;
    count += ins.run(m.id, titleAr, titleEn, JSON.stringify(m), at, at).changes;
  }
  return count;
}

/** Ids of imported missions whose JS source no longer matches version 1. They are reported, never overwritten. */
export function importDrift(db, missions) {
  const drift = [];
  for (const m of missions || []) {
    const r = db.prepare("SELECT payload_json FROM content_items WHERE id=? AND version=1 AND created_by='import'").get(m.id);
    if (!r || hashOf(JSON.parse(r.payload_json)) === hashOf(m)) continue;
    // Once an admin has published or retired a newer version, the difference is handled.
    if (db.prepare("SELECT 1 FROM content_items WHERE id=? AND version>1 AND status IN ('PUBLISHED','RETIRED')").get(m.id)) continue;
    drift.push(m.id);
  }
  return drift;
}
