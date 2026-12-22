// VP-10 step 1: the catalog of every mission brief of the kit (2,688 = 7 domains x 24 levels x 16). Every one is visible at once with its status.
//   planned    a brief only: the child sees a friendly "coming soon" card
//   draft / reviewed   a mission is being built or checked: still "coming soon" for a child
//   published  a mission exists and can be played
// The file catalog.json is built from the kit by scripts/build-catalog-briefs.mjs. The import below adds missing rows and refreshes the texts of the others;
// it never changes a status or a link, so a rebuild of the file cannot undo work.
import {readFileSync} from 'node:fs';
import {PILLAR_DOMAINS} from '../pillars.mjs';

export const STATUSES = Object.freeze(['planned', 'draft', 'reviewed', 'published']);
export const LEVELS_PER_DOMAIN = 24;
export const PER_LEVEL = 16;
const FILE = new URL('./catalog.json', import.meta.url);

let cache = null;
export function catalogFile() {
  if (!cache) cache = JSON.parse(readFileSync(FILE, 'utf8'));
  return cache;
}

/** Idempotent. Returns how many rows were added. */
export function importCatalog(db, at, file = catalogFile()) {
  const find = db.prepare('SELECT kind,slot,domain,world,level,skills_json,title_ar,title_en,activity,band,seq FROM catalog_missions WHERE id=?');
  const ins = db.prepare(`INSERT INTO catalog_missions(id,kind,slot,domain,world,level,band,seq,skills_json,title_ar,title_en,objective_ar,objective_en,activity,status,source,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'planned','kit-brief',?)`);
  const upd = db.prepare('UPDATE catalog_missions SET kind=?,slot=?,domain=?,world=?,level=?,skills_json=?,title_ar=?,title_en=?,activity=?,band=?,seq=?,updated_at=? WHERE id=?');
  let added = 0;
  const run = fn => { if (db.isTransaction) return fn(); db.exec('BEGIN IMMEDIATE'); try { fn(); db.exec('COMMIT'); } catch (e) { try { db.exec('ROLLBACK'); } catch { /* closed */ } throw e; } };
  run(() => {
    for (const e of file.items) {
      const have = find.get(e.id);
      if (!have) { ins.run(e.id, e.kind, e.slot, e.domain, e.world, e.level, e.band, e.seq, JSON.stringify(e.skills), e.titleAr, e.titleEn, e.objectiveAr ?? null, e.objectiveEn ?? null, e.activity, at); added += 1; }
      else if (have.kind !== e.kind || have.slot !== e.slot || have.domain !== e.domain || have.world !== e.world || have.level !== e.level || have.skills_json !== JSON.stringify(e.skills) || have.title_ar !== e.titleAr || have.title_en !== e.titleEn || have.activity !== e.activity || have.band !== e.band || have.seq !== e.seq) {
        upd.run(e.kind, e.slot, e.domain, e.world, e.level, JSON.stringify(e.skills), e.titleAr, e.titleEn, e.activity, e.band, e.seq, at, e.id);
      }
    }
  });
  return added;
}

/**
 * VP-10: tie the catalog rows to the missions that are built for them. A mission names its brief in `spec_id`; its review status decides the row:
 * published -> published (playable), auto_validated -> reviewed, anything else -> draft. A row whose mission is not loaded (it failed a check, or the file is gone)
 * goes back to planned, so a child never sees "ready" for a mission that cannot be played. Run at boot, after the import.
 */
export function linkCatalog(db, missions, at) {
  const bySpec = new Map();
  for (const m of missions || []) if (m && m.spec_id) bySpec.set(m.spec_id, m);
  const statusOf = m => (m.review?.status === 'published' ? 'published' : m.review?.status === 'auto_validated' ? 'reviewed' : 'draft');
  const set = db.prepare('UPDATE catalog_missions SET status=?,content_id=?,updated_at=? WHERE id=? AND (status<>? OR content_id IS NOT ?)');
  const reset = db.prepare("UPDATE catalog_missions SET status='planned',content_id=NULL,updated_at=? WHERE id=?");
  let linked = 0;
  const run = fn => { if (db.isTransaction) return fn(); db.exec('BEGIN IMMEDIATE'); try { fn(); db.exec('COMMIT'); } catch (e) { try { db.exec('ROLLBACK'); } catch { /* closed */ } throw e; } };
  run(() => {
    for (const [spec, m] of bySpec) { const st = statusOf(m); if (set.run(st, m.id, at, spec, st, m.id).changes) linked += 1; }
    for (const r of db.prepare("SELECT id FROM catalog_missions WHERE content_id IS NOT NULL OR status<>'planned'").all()) if (!bySpec.has(r.id)) reset.run(at, r.id);
  });
  return linked;
}

const zero = () => ({planned: 0, draft: 0, reviewed: 0, published: 0});

/** The numbers every screen shows: how many missions exist as briefs, how many can be played, and the split by status, world and level. */
export function catalogSummary(db) {
  const rows = db.prepare('SELECT domain,world,level,band,status,count(*) AS n FROM catalog_missions GROUP BY domain,world,level,band,status').all();
  const total = zero(), byDomain = new Map();
  for (const r of rows) {
    total[r.status] += r.n;
    if (!byDomain.has(r.domain)) byDomain.set(r.domain, {domain: r.domain, world: r.world, total: 0, byStatus: zero(), levels: new Map()});
    const d = byDomain.get(r.domain); d.total += r.n; d.byStatus[r.status] += r.n;
    if (!d.levels.has(r.level)) d.levels.set(r.level, {level: r.level, band: r.band, total: 0, byStatus: zero()});
    const l = d.levels.get(r.level); l.total += r.n; l.byStatus[r.status] += r.n;
  }
  const all = Object.values(total).reduce((a, b) => a + b, 0);
  const domains = PILLAR_DOMAINS.filter(d => byDomain.has(d)).map(d => {
    const x = byDomain.get(d);
    return {domain: x.domain, world: x.world, total: x.total, playable: x.byStatus.published, byStatus: x.byStatus, levels: [...x.levels.values()].sort((a, b) => a.level - b.level).map(l => ({level: l.level, band: l.band, total: l.total, playable: l.byStatus.published, byStatus: l.byStatus}))};
  });
  return {total: all, playable: total.published, published: total.published, byStatus: total, domains};
}

/** The public view folds draft and reviewed into `planned` (the build pipeline is not a child's business) and shows a mission id only for a published row. Staff see the real status and the link. */
const view = (r, staff = false) => ({id: r.id, kind: r.kind, slot: r.slot, seq: r.seq, domain: r.domain, world: r.world, level: r.level, band: r.band, skills: JSON.parse(r.skills_json), titleAr: r.title_ar, titleEn: r.title_en, objectiveAr: r.objective_ar, objectiveEn: r.objective_en, activity: r.activity, status: staff || r.status === 'published' ? r.status : 'planned', playable: r.status === 'published', contentId: staff || r.status === 'published' ? r.content_id : null});

/** The 16 missions of one level, in order. */
export function catalogLevel(db, domain, level) {
  return db.prepare('SELECT * FROM catalog_missions WHERE domain=? AND level=? ORDER BY seq').all(domain, level).map(view);
}

/** For staff: a filtered list (status, domain, level, band), at most `limit` rows. */
export function catalogList(db, {status = null, domain = null, level = null, band = null, limit = 200, offset = 0, staff = false} = {}) {
  const where = [], args = [];
  if (status) { where.push('status=?'); args.push(status); }
  if (domain) { where.push('domain=?'); args.push(domain); }
  if (level) { where.push('level=?'); args.push(level); }
  if (band) { where.push('band=?'); args.push(band); }
  const sql = 'SELECT * FROM catalog_missions' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY domain,level,seq LIMIT ? OFFSET ?';
  return db.prepare(sql).all(...args, Math.min(Math.max(limit, 1), 500), Math.max(offset, 0)).map(r => view(r, staff));
}

/** Rows whose brief is no longer in the file (a level was renamed or removed in the kit). They stay; staff see the number. */
export function catalogOrphans(db, file = catalogFile()) {
  const known = new Set(file.items.map(e => e.id));
  return db.prepare('SELECT id FROM catalog_missions').all().filter(r => !known.has(r.id)).length;
}

export const isDomain = d => PILLAR_DOMAINS.includes(d);
