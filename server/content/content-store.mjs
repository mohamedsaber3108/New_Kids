// T015 (P-22): versioned CMS content. Published DB content wins over the JS files; published versions are immutable.
// The newest row of an id that is PUBLISHED or RETIRED decides what learners see. Drafts and review rows never do.
import {createHash} from 'node:crypto';

export const CONTENT_KINDS = ['pillar', 'world', 'skill', 'mission', 'activity'];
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
const editorsOf = r => { try { const l = JSON.parse(r.editors_json || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };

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
  return db.prepare('SELECT id,version,status,title_ar,title_en,source,license,attribution,ai_generated,reviewed_by,created_at,updated_at,edited_by,pedagogy_by,safety_by FROM content_items WHERE id=? ORDER BY version').all(id);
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
// GAP-T015 (G14): a pasted key or password in ANY text, in a payload value or key or in the free text fields (source, license, attribution, reviewer, titles, ids).
const SECRET_SHAPES = [
  /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bglpat-[\w-]{20,}/, /\bnpm_[A-Za-z0-9]{30,}/, /\bpypi-[\w-]{40,}/,
  /\b(?:AKIA|ASIA|AGPA|AIDA|AROA)[0-9A-Z]{16}\b/,
  /\bsk-[A-Za-z0-9_-]{20,}/, /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/, /\bwhsec_[A-Za-z0-9]{20,}/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /\bAIza[0-9A-Za-z_-]{30,}/,
  /\bSG\.[\w-]{16,}\.[\w-]{16,}/, /\bSK[0-9a-f]{32}\b/,
  /hooks\.slack\.com\/services\/\w+\/\w+\/\w+/i, /discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]{20,}/i, /\b[\w-]{23,28}\.[\w-]{6}\.[\w-]{27,}\b/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /"private_key"\s*:/, /AccountKey=[A-Za-z0-9+/=]{40,}/,
  /\bBearer\s+[A-Za-z0-9._~+/-]{20,}=*/i,
  /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s/:@]+:[^\s/@]+@/i,                                   // a password inside a URL
  /\b(?:pass(?:word|wd|code)?|pwd|secret|token|api[-_ ]?key)\s*[:=]\s*["']?(?=\S*\d)(?=\S*[A-Za-z])[^\s"']{8,}/i,   // password: hunter2pass
  /(?:aws|secret)[\w\s:="'-]{0,40}[=: "'\s]([A-Za-z0-9/+]{40})(?![A-Za-z0-9/+])/i,       // an AWS secret access key next to its name
];
const STRICT_PREFIXES = 11;   // the first eleven shapes are specific prefixes; only these are tried again on text with spaces and dots taken out
const HEX_LABEL = /(?:sha-?\d*|commit|checksum|hash|digest|md5|git|rev)\W{0,3}$/i;      // a labelled hash in a source line is a citation, not a secret
const entropy = t => { const n = new Map(); for (const c of t) n.set(c, (n.get(c) || 0) + 1); let e = 0; for (const k of n.values()) { const q = k / t.length; e -= q * Math.log2(q); } return e; };
/** The same text with the usual disguises removed: invisible characters, Arabic-Indic digits, full-width forms. */
const plain = t => t.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0));
/**
 * True when the text holds something that looks like a secret: a known key shape (also when it was split by spaces or dots, or disguised with invisible
 * characters or Arabic digits), a password or key written next to its name, a long unlabelled hex string, or a long random-looking run (many digits, upper and lower case).
 */
export function looksLikeSecret(text) {
  if (typeof text !== 'string' || text.length < 20) return false;
  const t = plain(text);
  if (SECRET_SHAPES.some(r => r.test(t))) return true;
  const squeezed = t.replace(/[\s.]+/g, '');
  if (squeezed !== t && SECRET_SHAPES.slice(0, STRICT_PREFIXES).some(r => r.test(squeezed))) return true;
  for (const m of t.matchAll(/\b[0-9a-f]{40,}\b/gi)) if (!HEX_LABEL.test(t.slice(Math.max(0, m.index - 14), m.index))) return true;
  for (const run of t.match(/[A-Za-z0-9+_=-]{32,}/g) || []) {
    const count = re => (run.match(re) || []).length;
    const digits = count(/[0-9]/g);
    if (count(/[a-z]/g) >= 4 && count(/[A-Z]/g) >= 4 && digits >= 4 && digits / run.length >= 0.1 && entropy(run) >= 3.8) return true;
  }
  return false;
}
function assertNoSecretText(v) { if (looksLikeSecret(v)) throw new Error('secret_detected'); }
function assertNoSensitiveKeys(v, depth = 0) {
  if (depth > 20) throw new Error('invalid_payload');
  if (typeof v === 'string') { if (EMAIL_VALUE.test(v)) throw new Error('invalid_payload'); assertNoSecretText(v); return; }
  if (Array.isArray(v)) return v.forEach(x => assertNoSensitiveKeys(x, depth + 1));
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (SENSITIVE_KEY.test(k.toLowerCase().replace(/[^a-z0-9]/g, ''))) throw new Error('invalid_payload'); assertNoSecretText(k); assertNoSensitiveKeys(x, depth + 1); }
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
  for (const k of ['titleAr', 'titleEn', 'source', 'license', 'attribution', 'reviewedBy']) if (f[k] !== undefined) assertNoSecretText(f[k]);
  if (f.payload !== undefined) assertNoSensitiveKeys(f.payload);
  if (f.kind === 'pillar' && f.parentId) throw new Error('invalid_parent');
  if (f.payload !== undefined && Buffer.byteLength(JSON.stringify(f.payload ?? {})) > LIMITS.payloadBytes) throw new Error('payload_too_large');
}

export function createDraft(db, {id, parentId = null, kind, titleAr, titleEn, payload, source = '', license = '', attribution = '', aiGenerated = false, reviewedBy = '', actor = null, at}) {
  if (!CONTENT_KINDS.includes(kind)) throw new Error('invalid_kind');
  if (titleAr === undefined || titleEn === undefined) throw new Error('invalid_fields');
  return inTransaction(db, () => {
    checkFields(db, id, {titleAr, titleEn, source, license, attribution, reviewedBy, aiGenerated, parentId, payload, kind});
    if (kind === 'mission') validateMissionPayload(id, payload);
    db.prepare(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at,edited_by,editors_json)
      VALUES(?,1,?,?,?,?,?,'DRAFT',?,?,?,?,?,?,?,?,?,?)`)
      .run(id, parentId, kind, titleAr.trim(), titleEn.trim(), JSON.stringify(payload ?? {}), source, license, attribution, aiGenerated ? 1 : 0, reviewedBy, actor, at, at, actor, JSON.stringify(actor ? [actor] : []));
    return getContent(db, id);
  });
}

export function updateDraft(db, id, patch, at, actor = null) {
  return inTransaction(db, () => {
    const current = latestVersion(db, id);
    if (!current) throw new Error('not_found');
    if (current.status !== 'DRAFT') throw new Error('not_draft');
    checkFields(db, id, {...patch, kind: current.kind});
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
      edited_by: actor ?? current.edited_by,
      // every person who ever edited this draft stays on the list: the four-eyes rule excludes all of them, not only the last one
      editors_json: JSON.stringify(actor && !editorsOf(current).includes(actor) ? [...editorsOf(current), actor] : editorsOf(current)),
    };
    const r = db.prepare("UPDATE content_items SET title_ar=?,title_en=?,payload_json=?,source=?,license=?,attribution=?,ai_generated=?,reviewed_by=?,parent_id=?,edited_by=?,editors_json=?,updated_at=? WHERE id=? AND version=? AND status='DRAFT'")
      .run(next.title_ar, next.title_en, next.payload_json, next.source, next.license, next.attribution, next.ai_generated, next.reviewed_by, next.parent_id, next.edited_by, next.editors_json, at, id, current.version);
    if (r.changes !== 1) throw new Error('version_conflict');
    return getContent(db, id);
  });
}

/**
 * A new row copied from `src`. The table only accepts a first insert as DRAFT, so a restored copy (`restore` true, used by a rollback) walks the same
 * stages a person would, DRAFT, PEDAGOGY_REVIEW, SAFETY_REVIEW, PUBLISHED, inside the caller's transaction, and the table checks each step. A restored copy keeps the
 * pedagogy reviewer and the editors of the version it copies; the person who restores it is the one who published it (safety_by). A fork is a plain draft with no reviewer.
 */
function copyRow(db, id, version, restore, src, at, actor) {
  const who = actor ?? 'system';
  db.prepare(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at,edited_by,editors_json)
    VALUES(?,?,?,?,?,?,?,'DRAFT',?,?,?,?,?,?,?,?,?,?)`)
    .run(id, version, src.parent_id, src.kind, src.title_ar, src.title_en, src.payload_json, src.source, src.license, src.attribution, src.ai_generated, src.reviewed_by, actor, at, at, restore ? src.edited_by : actor, restore ? (src.editors_json || '[]') : JSON.stringify(actor ? [actor] : []));
  if (!restore) return;
  const step = (from, to, set, ...args) => {
    const r = db.prepare('UPDATE content_items SET status=?' + set + ' WHERE id=? AND version=? AND status=?').run(to, ...args, id, version, from);
    if (r.changes !== 1) throw new Error('version_conflict');
  };
  step('DRAFT', 'PEDAGOGY_REVIEW', '');
  step('PEDAGOGY_REVIEW', 'SAFETY_REVIEW', ',pedagogy_by=?', src.pedagogy_by ?? src.created_by ?? 'system');
  step('SAFETY_REVIEW', 'PUBLISHED', ',safety_by=?', who);
}

/** A new DRAFT copy of the newest version. Not allowed while a review is open, so no review row is orphaned. */
export function forkDraft(db, id, at, actor) {
  return inTransaction(db, () => {
    const current = latestVersion(db, id);
    if (!current) throw new Error('not_found');
    if (current.status === 'DRAFT') return {item: row(current), created: false};
    if (!['PUBLISHED', 'RETIRED'].includes(current.status)) throw new Error('open_draft');
    copyRow(db, id, current.version + 1, false, current, at, actor);
    return {item: getContent(db, id), created: true};
  });
}

function assertPublishable(current) {
  const payload = JSON.parse(current.payload_json);
  if (!current.source || !current.license || !current.attribution || !current.reviewed_by) throw new Error('metadata_required');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('metadata_required');
  if (current.kind === 'mission') validateMissionPayload(current.id, payload);
}

/**
 * Four eyes (GAP-T015, G9; only when the control flag CMS_FOUR_EYES is ON): neither review step (pedagogy approval, publish) may be done by a person who made
 * or edited the draft. One other person may do both review steps, so two staff are enough. The names are kept on the row: edited_by, pedagogy_by, safety_by.
 */
function assertFourEyes(current, to, actor) {
  if (!actor) throw new Error('four_eyes_required');
  if (!['SAFETY_REVIEW', 'PUBLISHED'].includes(to)) return;
  if ([current.created_by, current.edited_by, ...editorsOf(current)].filter(Boolean).includes(actor)) throw new Error('four_eyes_required');
}

export function transition(db, id, to, at, {actor = null, fourEyes = false} = {}) {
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
    if (fourEyes) assertFourEyes(current, to, actor);
    // who did this stage is written with the move; a draft sent back starts again with no reviewer
    const pedagogyBy = to === 'SAFETY_REVIEW' ? (actor ?? 'system') : to === 'DRAFT' ? null : current.pedagogy_by;
    const safetyBy = to === 'PUBLISHED' ? (actor ?? 'system') : to === 'DRAFT' ? null : current.safety_by;
    const r = db.prepare('UPDATE content_items SET status=?,updated_at=?,pedagogy_by=?,safety_by=? WHERE id=? AND version=? AND status=?').run(to, at, pedagogyBy, safetyBy, id, current.version, current.status);
    if (r.changes !== 1) throw new Error('version_conflict');
    return getContent(db, id);
  });
}

/** Restores an earlier published version as a NEW version. It is checked like a publish, and needs no open draft. */
export function rollback(db, id, version, at, actor, {fourEyes = false} = {}) {
  return inTransaction(db, () => {
    const source = contentVersion(db, id, Number(version));
    if (!source || !['PUBLISHED', 'RETIRED'].includes(source.status)) throw new Error('not_published');
    const latest = latestVersion(db, id);
    if (!['PUBLISHED', 'RETIRED'].includes(latest.status)) throw new Error('open_draft');
    if (source.version === latest.version && latest.status === 'PUBLISHED') throw new Error('already_live');
    assertPublishable(source);
    // a restore is a publish: with four eyes ON, someone who wrote or edited that version does not restore it alone
    if (fourEyes) assertFourEyes(source, 'PUBLISHED', actor);
    copyRow(db, id, latest.version + 1, true, source, at, actor);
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
  const has = db.prepare('SELECT 1 FROM content_items WHERE id=? AND version=1');
  const ins = db.prepare(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at,edited_by,pedagogy_by,safety_by,editors_json)
    VALUES(?,1,NULL,'mission',?,?,?,'DRAFT','import','owner','USAM Kids',0,'import','import',?,?,'import','import','import','["import"]')`);
  const step = (id, from, to) => { if (db.prepare('UPDATE content_items SET status=? WHERE id=? AND version=1 AND status=?').run(to, id, from).changes !== 1) throw new Error('version_conflict'); };
  let count = 0;
  const run = fn => db.isTransaction ? fn() : inTransaction(db, fn);
  run(() => { for (const m of missions || []) {
    if (has.get(m.id)) continue;
    const titleAr = m.title?.ar || m.titleAr || m.objectiveAr || m.id;
    const titleEn = m.title?.en || m.titleEn || m.objectiveEn || m.id;
    // the table takes a first insert as DRAFT only; the import walks the stages like any other content
    ins.run(m.id, titleAr, titleEn, JSON.stringify(m), at, at);
    step(m.id, 'DRAFT', 'PEDAGOGY_REVIEW'); step(m.id, 'PEDAGOGY_REVIEW', 'SAFETY_REVIEW'); step(m.id, 'SAFETY_REVIEW', 'PUBLISHED');
    count += 1;
  } });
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
