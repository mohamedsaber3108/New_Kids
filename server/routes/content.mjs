// T015 (P-22): admin CMS routes. Every route is ADMIN only; every write is rate limited and audited as id@version.
import {CONTENT_KINDS, BANDS, looksLikeSecret, tree, listVersions, getContent, createDraft, updateDraft, forkDraft, transition, rollback, publicPayload, importExistingContent, importDrift} from '../content/content-store.mjs';

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,80}$/;
const BODY_LIMIT = 262144;
const RESERVED_IDS = new Set(['tree', 'import']);
const CONFLICT = new Set(['not_draft', 'immutable', 'invalid_transition', 'open_draft', 'not_published', 'already_live', 'version_conflict', 'exists']);
const FORBIDDEN = new Set(['four_eyes_required']);
const UNPROCESSABLE = new Set(['secret_detected', 'metadata_required', 'invalid_payload', 'invalid_questions', 'payload_id_mismatch', 'payload_too_large']);
const BAD_REQUEST = new Set(['invalid_fields', 'invalid_parent', 'invalid_kind']);

/** Map a store error to a status and a fixed code. Unknown errors become a plain 500 with no internal text. */
function problem(e) {
  const code = e?.message;
  if (code === 'not_found') return [404, 'not_found'];
  if (CONFLICT.has(code)) return [409, code];
  if (UNPROCESSABLE.has(code)) return [422, code];
  if (BAD_REQUEST.has(code)) return [400, code];
  if (FORBIDDEN.has(code)) return [403, code];
  if (/UNIQUE|PRIMARY KEY/i.test(String(code))) return [409, 'version_conflict'];
  if (/content_frozen/.test(String(code))) return [409, 'immutable'];
  console.error('content route error:', e?.name || 'unknown');
  return [500, 'server_error'];
}

/** h: db, s, method, p, url, req, res, json, fail, body, requireRole, audit, now, id, missions, limited, flagOn */
export async function handleContentRoutes(h) {
  const {db, s, method, p, url, req, res, json, fail, body, requireRole, audit, now, id, missions, limited, flagOn} = h;
  if (p !== '/api/admin/content' && !p.startsWith('/api/admin/content/')) return false;
  if (!requireRole(res, s, ['ADMIN'])) return true;
  const write = method !== 'GET';
  if (write && limited('content-write:' + s.user_id, 120)) return fail(res, 429, 'rate_limited'), true;
  const fromError = e => { const [status, code] = problem(e); return fail(res, status, code), true; };

  if (method === 'POST' && p === '/api/admin/content/import') {
    const count = importExistingContent(db, missions, now());
    audit(s.user_id, 'CONTENT_IMPORT', 'content', 'import:' + count);
    return json(res, 200, {imported: count}), true;
  }
  if (method === 'GET' && p === '/api/admin/content/tree') {
    // drift: imported missions whose JS file changed after import. Learners keep seeing the imported version until an admin forks and publishes.
    return json(res, 200, {nodes: tree(db, url?.searchParams?.get('limit'), url?.searchParams?.get('offset')), drift: importDrift(db, missions)}), true;
  }
  const versions = p.match(/^\/api\/admin\/content\/([^/]+)\/versions$/);
  if (method === 'GET' && versions) return json(res, 200, {id: versions[1], versions: listVersions(db, versions[1])}), true;

  const preview = p.match(/^\/api\/admin\/content\/([^/]+)\/preview$/);
  if (method === 'GET' && preview) {
    const band = url?.searchParams?.get('band') || 'A';
    if (!BANDS.includes(band)) return fail(res, 400, 'invalid_band'), true;
    const found = getContent(db, preview[1]);
    if (!found) return fail(res, 404, 'not_found'), true;
    return json(res, 200, {band, payload: publicPayload(found.payload)}), true;
  }

  const item = p.match(/^\/api\/admin\/content\/([^/]+)$/);
  if (method === 'GET' && item) {
    const found = getContent(db, item[1]);
    if (!found) return fail(res, 404, 'not_found'), true;
    return json(res, 200, {item: found}), true;
  }

  if (method === 'POST' && p === '/api/admin/content') {
    const b = await body(req, BODY_LIMIT);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(res, 400, 'invalid_fields'), true;
    const cid = b.id === undefined ? 'c-' + id() : b.id;
    if (typeof cid !== 'string' || !ID_RE.test(cid) || RESERVED_IDS.has(cid) || !CONTENT_KINDS.includes(b.kind)) return fail(res, 400, 'invalid_fields'), true;
    if (looksLikeSecret(cid)) return fail(res, 422, 'secret_detected'), true;   // an id is in every URL and audit line, so it is read too
    if (getContent(db, cid)) return fail(res, 409, 'exists'), true;
    try {
      const made = createDraft(db, {id: cid, parentId: b.parentId ?? null, kind: b.kind, titleAr: b.titleAr, titleEn: b.titleEn, payload: b.payload, source: b.source, license: b.license, attribution: b.attribution, aiGenerated: b.aiGenerated, reviewedBy: b.reviewedBy, actor: s.user_id, at: now()});
      audit(s.user_id, 'CONTENT_CREATED', 'content', cid + '@v' + made.version);
      return json(res, 201, {item: made}), true;
    } catch (e) { return fromError(e); }
  }

  if (method === 'PATCH' && item) {
    const b = await body(req, BODY_LIMIT);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(res, 400, 'invalid_fields'), true;
    try {
      const updated = updateDraft(db, item[1], b, now(), s.user_id);
      audit(s.user_id, 'CONTENT_UPDATED', 'content', item[1] + '@v' + updated.version);
      return json(res, 200, {item: updated}), true;
    } catch (e) { return fromError(e); }
  }

  const fork = p.match(/^\/api\/admin\/content\/([^/]+)\/fork$/);
  if (method === 'POST' && fork) {
    try {
      const {item: made, created} = forkDraft(db, fork[1], now(), s.user_id);
      if (created) audit(s.user_id, 'CONTENT_FORKED', 'content', fork[1] + '@v' + made.version);
      return json(res, created ? 201 : 200, {item: made, created}), true;
    } catch (e) { return fromError(e); }
  }

  const move = p.match(/^\/api\/admin\/content\/([^/]+)\/transition$/);
  if (method === 'POST' && move) {
    const b = await body(req, BODY_LIMIT);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(res, 400, 'invalid_fields'), true;
    try {
      const before = getContent(db, move[1]);
      const next = transition(db, move[1], b.to, now(), {actor: s.user_id, fourEyes: flagOn('CMS_FOUR_EYES')});
      const retired = next.retiredVersion !== undefined;
      audit(s.user_id, retired ? 'CONTENT_RETIRED' : 'CONTENT_' + next.status, 'content', move[1] + '@v' + (retired ? next.retiredVersion : next.version) + ':from_' + (retired ? 'PUBLISHED' : before?.status || '?'));
      return json(res, 200, {item: next}), true;
    } catch (e) { return fromError(e); }
  }

  const back = p.match(/^\/api\/admin\/content\/([^/]+)\/rollback$/);
  if (method === 'POST' && back) {
    const b = await body(req, BODY_LIMIT);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(res, 400, 'invalid_fields'), true;
    try {
      if (!Number.isInteger(b.version) || b.version < 1) return fail(res, 400, 'invalid_fields'), true;
      const next = rollback(db, back[1], b.version, now(), s.user_id, {fourEyes: flagOn('CMS_FOUR_EYES')});
      audit(s.user_id, 'CONTENT_ROLLBACK', 'content', back[1] + '@v' + next.version + ':from_v' + b.version);
      return json(res, 201, {item: next}), true;
    } catch (e) { return fromError(e); }
  }
  return false;
}
