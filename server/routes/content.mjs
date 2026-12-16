// T015 (P-22): admin CMS routes. Every write is ADMIN only and audited.
import {CONTENT_KINDS, tree, listVersions, getContent, createDraft, updateDraft, forkDraft, transition, rollback, publicPayload, importExistingContent} from '../content/content-store.mjs';

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,80}$/;

/** h: db, s, method, p, req, res, json, fail, body, requireRole, audit, now, id, missions */
export async function handleContentRoutes(h) {
  const {db, s, method, p, url, req, res, json, fail, body, requireRole, audit, now, id, missions} = h;
  if (method === 'POST' && p === '/api/admin/content/import') {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const count = importExistingContent(db, missions, now());
    audit(s.user_id, 'CONTENT_IMPORT', 'content', 'import');
    return json(res, 200, {imported: count}), true;
  }
  if (method === 'GET' && p === '/api/admin/content/tree') {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    return json(res, 200, {nodes: tree(db)}), true;
  }
  const versions = p.match(/^\/api\/admin\/content\/([^/]+)\/versions$/);
  if (method === 'GET' && versions) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    return json(res, 200, {id: versions[1], versions: listVersions(db, versions[1])}), true;
  }
  const preview = p.match(/^\/api\/admin\/content\/([^/]+)\/preview$/);
  if (method === 'GET' && preview) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const found = getContent(db, preview[1]);
    if (!found) return fail(res, 404, 'not_found'), true;
    return json(res, 200, {band: url?.searchParams?.get('band') || 'A', payload: publicPayload(found.payload)}), true;
  }
  const item = p.match(/^\/api\/admin\/content\/([^/]+)$/);
  if (method === 'GET' && item) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const found = getContent(db, item[1]);
    if (!found) return fail(res, 404, 'not_found'), true;
    return json(res, 200, {item: found}), true;
  }
  if (method === 'POST' && p === '/api/admin/content') {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const b = await body(req);
    if (!b || typeof b !== 'object') return fail(res, 400, 'invalid_content'), true;
    const cid = b.id || 'c-' + id();
    if (!ID_RE.test(cid) || !CONTENT_KINDS.includes(b.kind) || typeof b.titleAr !== 'string' || typeof b.titleEn !== 'string' || b.titleAr.length < 1 || b.titleEn.length < 1) return fail(res, 400, 'invalid_content'), true;
    if (getContent(db, cid)) return fail(res, 409, 'exists'), true;
    try {
      const made = createDraft(db, {id: cid, parentId: b.parentId ?? null, kind: b.kind, titleAr: b.titleAr.trim(), titleEn: b.titleEn.trim(), payload: b.payload, source: b.source, license: b.license, attribution: b.attribution, aiGenerated: b.aiGenerated, reviewedBy: b.reviewedBy, actor: s.user_id, at: now()});
      audit(s.user_id, 'CONTENT_CREATED', 'content', cid);
      return json(res, 201, {item: made}), true;
    } catch { return fail(res, 400, 'invalid_content'), true; }
  }
  if (method === 'PATCH' && item) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const b = await body(req);
    try { const updated = updateDraft(db, item[1], b || {}, now()); audit(s.user_id, 'CONTENT_UPDATED', 'content', item[1]); return json(res, 200, {item: updated}), true; }
    catch (e) { return fail(res, e.message === 'not_found' ? 404 : 409, e.message), true; }
  }
  const fork = p.match(/^\/api\/admin\/content\/([^/]+)\/fork$/);
  if (method === 'POST' && fork) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    try { const made = forkDraft(db, fork[1], now(), s.user_id); audit(s.user_id, 'CONTENT_FORKED', 'content', fork[1]); return json(res, 201, {item: made}), true; }
    catch (e) { return fail(res, e.message === 'not_found' ? 404 : 409, e.message), true; }
  }
  const move = p.match(/^\/api\/admin\/content\/([^/]+)\/transition$/);
  if (method === 'POST' && move) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const b = await body(req);
    try { const next = transition(db, move[1], b?.to, now()); audit(s.user_id, 'CONTENT_' + b.to, 'content', move[1]); return json(res, 200, {item: next}), true; }
    catch (e) { return fail(res, e.message === 'not_found' ? 404 : e.message === 'metadata_required' ? 422 : 409, e.message), true; }
  }
  const back = p.match(/^\/api\/admin\/content\/([^/]+)\/rollback$/);
  if (method === 'POST' && back) {
    if (!requireRole(res, s, ['ADMIN'])) return true;
    const b = await body(req);
    try { const next = rollback(db, back[1], b?.version, now(), s.user_id); audit(s.user_id, 'CONTENT_ROLLBACK', 'content', back[1]); return json(res, 201, {item: next}), true; }
    catch (e) { return fail(res, e.message === 'not_found' ? 404 : 409, e.message), true; }
  }
  return false;
}
