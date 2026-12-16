// T015 (P-22): versioned CMS content. Published DB content wins over the JS files; old versions stay immutable.
export const CONTENT_KINDS = ['world', 'skill', 'mission', 'activity'];
export const CONTENT_STATUSES = ['DRAFT', 'PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED', 'RETIRED'];
export const TRANSITIONS = {
  DRAFT: ['PEDAGOGY_REVIEW'],
  PEDAGOGY_REVIEW: ['SAFETY_REVIEW', 'DRAFT'],
  SAFETY_REVIEW: ['PUBLISHED', 'DRAFT'],
  PUBLISHED: ['RETIRED'],
  RETIRED: [],
};

const row = r => r ? ({...r, ai_generated: !!r.ai_generated, payload: JSON.parse(r.payload_json)}) : null;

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

export function tree(db) {
  return db.prepare('SELECT id,version,parent_id,kind,title_ar,title_en,status,updated_at FROM content_items ORDER BY kind,title_en,id,version').all();
}

export function createDraft(db, {id, version = 1, parentId = null, kind, titleAr, titleEn, payload, source = '', license = '', attribution = '', aiGenerated = 0, reviewedBy = '', actor = null, at}) {
  if (!CONTENT_KINDS.includes(kind)) throw new Error('invalid_kind');
  if (!titleAr || !titleEn) throw new Error('invalid_title');
  const json = JSON.stringify(payload ?? {});
  db.prepare(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,'DRAFT',?,?,?,?,?,?,?,?)`)
    .run(id, version, parentId, kind, titleAr, titleEn, json, source, license, attribution, aiGenerated ? 1 : 0, reviewedBy, actor, at, at);
  return getContent(db, id);
}

export function updateDraft(db, id, patch, at) {
  const current = latestVersion(db, id);
  if (!current) throw new Error('not_found');
  if (current.status !== 'DRAFT') throw new Error('not_draft');
  const next = {
    title_ar: patch.titleAr ?? current.title_ar,
    title_en: patch.titleEn ?? current.title_en,
    payload_json: patch.payload !== undefined ? JSON.stringify(patch.payload) : current.payload_json,
    source: patch.source ?? current.source,
    license: patch.license ?? current.license,
    attribution: patch.attribution ?? current.attribution,
    ai_generated: patch.aiGenerated === undefined ? current.ai_generated : (patch.aiGenerated ? 1 : 0),
    reviewed_by: patch.reviewedBy ?? current.reviewed_by,
    parent_id: patch.parentId === undefined ? current.parent_id : patch.parentId,
  };
  db.prepare('UPDATE content_items SET title_ar=?,title_en=?,payload_json=?,source=?,license=?,attribution=?,ai_generated=?,reviewed_by=?,parent_id=?,updated_at=? WHERE id=? AND version=?')
    .run(next.title_ar, next.title_en, next.payload_json, next.source, next.license, next.attribution, next.ai_generated, next.reviewed_by, next.parent_id, at, id, current.version);
  return getContent(db, id);
}

export function forkDraft(db, id, at, actor) {
  const current = latestVersion(db, id);
  if (!current) throw new Error('not_found');
  if (current.status === 'DRAFT') return row(current);
  const version = current.version + 1;
  db.prepare(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,'DRAFT',?,?,?,?,?,?,?,?)`)
    .run(id, version, current.parent_id, current.kind, current.title_ar, current.title_en, current.payload_json, current.source, current.license, current.attribution, current.ai_generated, current.reviewed_by, actor, at, at);
  return getContent(db, id);
}

export function transition(db, id, to, at) {
  const current = latestVersion(db, id);
  if (!current) throw new Error('not_found');
  if (current.status === 'RETIRED') throw new Error('immutable');
  if (!CONTENT_STATUSES.includes(to) || !(TRANSITIONS[current.status] || []).includes(to)) throw new Error('invalid_transition');
  if (to === 'PUBLISHED') {
    const payload = JSON.parse(current.payload_json);
    if (!current.source || !current.license || !current.attribution || !current.reviewed_by || !payload || typeof payload !== 'object') throw new Error('metadata_required');
  }
  db.prepare('UPDATE content_items SET status=?,updated_at=? WHERE id=? AND version=?').run(to, at, id, current.version);
  return getContent(db, id);
}

export function rollback(db, id, version, at, actor) {
  const source = contentVersion(db, id, Number(version));
  // Only a version that was published can be restored. A retired row was published before it was retired.
  if (!source || !['PUBLISHED', 'RETIRED'].includes(source.status)) throw new Error('not_published');
  const latest = latestVersion(db, id);
  const next = (latest?.version || 0) + 1;
  db.prepare(`INSERT INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,'PUBLISHED',?,?,?,?,?,?,?,?)`)
    .run(id, next, source.parent_id, source.kind, source.title_ar, source.title_en, source.payload_json, source.source, source.license, source.attribution, source.ai_generated, source.reviewed_by, actor, at, at);
  return getContent(db, id);
}

export function publicPayload(payload) {
  const copy = JSON.parse(JSON.stringify(payload || {}));
  if (Array.isArray(copy.questions)) copy.questions = copy.questions.map(q => Object.fromEntries(Object.entries(q).filter(([k]) => k !== 'answer')));
  delete copy.keys;
  delete copy.answer_key_ref;
  delete copy.solution;
  delete copy.correct_ids;
  return copy;
}

/** Published rows only, newest version per id, then the JS fallback for ids the CMS does not have. */
export function publishedMissions(db, fallback = []) {
  const rows = db.prepare("SELECT * FROM content_items WHERE kind='mission' ORDER BY id,version DESC").all();
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    // The newest row of an id decides: RETIRED takes the item offline. A newer draft or review row does not.
    if (!seen.has(r.id) && r.status === 'RETIRED') { seen.add(r.id); continue; }
    if (seen.has(r.id) || r.status !== 'PUBLISHED') continue;
    seen.add(r.id);
    out.push(publicPayload(JSON.parse(r.payload_json)));
  }
  for (const m of fallback) if (!seen.has(m.id)) out.push(publicPayload(m));
  return out;
}

/** Full mission for server-side use (scoring). The newest published version, unless the item is retired. */
export function runtimeMission(db, id, fallback = []) {
  const rows = db.prepare("SELECT * FROM content_items WHERE id=? AND kind='mission' ORDER BY version DESC").all(id);
  if (rows.length) {
    if (rows[0].status === 'RETIRED') return null;
    const live = rows.find(r => r.status === 'PUBLISHED');
    if (live) return {mission: JSON.parse(live.payload_json), version: live.version};
  }
  const found = fallback.find(m => m.id === id);
  return found ? {mission: found, version: 1} : null;
}

/** One-time import of the JS content as published version 1. INSERT OR IGNORE keeps it idempotent. */
export function importExistingContent(db, missions, at) {
  const ins = db.prepare(`INSERT OR IGNORE INTO content_items(id,version,parent_id,kind,title_ar,title_en,payload_json,status,source,license,attribution,ai_generated,reviewed_by,created_by,created_at,updated_at)
    VALUES(?,1,NULL,'mission',?,?,?,'PUBLISHED','import','owner','USAM Kids',0,'import','import',?,?)`);
  let count = 0;
  for (const m of missions || []) {
    const titleAr = m.title?.ar || m.titleAr || m.objectiveAr || m.id;
    const titleEn = m.title?.en || m.titleEn || m.objectiveEn || m.id;
    const info = ins.run(m.id, titleAr, titleEn, JSON.stringify(m), at, at);
    count += info.changes;
  }
  return count;
}
