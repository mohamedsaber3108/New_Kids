// T004 (P-32): the levels of the curriculum (7 domains x 24 levels), read from the generated matrix, and the worlds.
// Source of truth: server/content/curriculum/curriculum_source.mjs (a copy of the kit file), run by
// `npm run curriculum:build`. Nothing here is typed by hand except the names of the three new worlds.
import {readFileSync} from 'node:fs';
import {PILLAR_DOMAINS, DOMAIN_WORLD} from '../pillars.mjs';
import {worlds as appWorlds, companions} from '../../../src/data.js';
import {SKILL_IDS} from '../skills.seed.mjs';

function readText(url, how) {
  try { return readFileSync(url, 'utf8'); } catch (err) { throw new Error(`${how}: ${err.message}`); }
}

/** A small CSV reader for the matrix (quoted fields, doubled quotes, commas and newlines inside quotes). */
export function parseCsv(input) {
  const text = input.charCodeAt(0) === 0xFEFF ? input.slice(1) : input; // the kit file starts with a byte order mark
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (quoted) throw new Error('csv: a quoted field is never closed');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows.filter(r => !(r.length === 1 && r[0] === ''));
  if (!head) throw new Error('csv: the file is empty');
  return body.map((r, i) => {
    if (r.length !== head.length) throw new Error(`csv: row ${i + 2} has ${r.length} fields, expected ${head.length}`);
    return Object.fromEntries(head.map((h, j) => [h, r[j]]));
  });
}

const csv = parseCsv(readText(new URL('./generated/curriculum_matrix.csv', import.meta.url), 'curriculum matrix missing (run npm run curriculum:build)'));

/** Stop the boot on a damaged level list: wrong count, bad ids or levels, unknown skills. Exported so a test can feed it bad data. */
export function validateLevels(levels, {domains = PILLAR_DOMAINS, skillIds = SKILL_IDS} = {}) {
  if (levels.length !== domains.length * 24) throw new Error(`curriculum matrix: expected ${domains.length * 24} levels, found ${levels.length}`);
  const seen = new Set();
  for (const l of levels) {
    if (!domains.includes(l.domain) || !Number.isInteger(l.level) || l.level < 1 || l.level > 24 || !['A', 'B', 'C', 'D'].includes(l.band) || !l.titleEn || !l.titleAr) throw new Error('curriculum matrix: a damaged row: ' + l.id);
    if (seen.has(l.id)) throw new Error('curriculum matrix: a level appears twice: ' + l.id);
    seen.add(l.id);
    for (const id of l.skillIds) {
      if (!skillIds.has(id)) throw new Error(`curriculum matrix: level ${l.id} names an unknown skill ${id}`);
      if (!id.startsWith(l.id + '.')) throw new Error(`curriculum matrix: level ${l.id} names a skill of another level: ${id}`);
    }
  }
  return levels;
}

export const LEVELS = Object.freeze(csv.map(r => Object.freeze({
  id: `${r.domain}.L${String(r.level).padStart(2, '0')}`,
  domain: r.domain, level: Number(r.level), band: r.band, levelInBand: Number(r.level_in_band),
  titleEn: r.title_en, titleAr: r.title_ar, skillIds: Object.freeze(r.skill_ids.split(' ')),
  coreMissions: Number(r.core_missions), projects: Number(r.projects), situations: Number(r.situations), simulations: Number(r.simulations),
  generators: r.generators, hostCompanion: r.host_companion, world: DOMAIN_WORLD[r.domain], productionWave: Number(r.production_wave),
})));
export const LEVEL_IDS = new Set(LEVELS.map(l => l.id));
// A short or damaged file must stop the boot, not retire the curriculum. The check runs when the module loads.
validateLevels(LEVELS);

// Worlds. The five that exist keep their ids and come from src/data.js. The three new ones are registered here
// with names from the owner decisions (D2), their colour from the design tokens and their host companion.
let tokens;
try { tokens = JSON.parse(readText(new URL('../../../shared/data/design_tokens.json', import.meta.url), 'design tokens missing (run node scripts/sync-kit-data.mjs)')); } catch (err) { throw new Error('design tokens broken: ' + err.message); }
const NEW_WORLDS = {
  entrepreneurship: {domain: 'ent', ar: 'سوق الأفكار', en: 'Idea Market', subjectAr: 'ريادة الأعمال والمال', subjectEn: 'Entrepreneurship and money', companion: 'adam'},
  math: {domain: 'math', ar: 'جزيرة الأرقام', en: 'Number Island', subjectAr: 'الرياضيات', subjectEn: 'Mathematics', companion: 'rex'},
  life: {domain: 'life', ar: 'بيت الحياة', en: 'Life House', subjectAr: 'مهارات الحياة والرفاه', subjectEn: 'Life skills and wellbeing', companion: 'zein'},
};
const companionIds = new Set(companions.map(c => c.id));

export const WORLDS = Object.freeze([
  ...appWorlds.map(w => ({id: w.id, ar: w.ar, en: w.en, subjectAr: w.subjectAr, subjectEn: w.subjectEn, companion: w.companion, color: w.color, existing: true})),
  ...Object.entries(NEW_WORLDS).map(([id, w]) => ({id, ar: w.ar, en: w.en, subjectAr: w.subjectAr, subjectEn: w.subjectEn, companion: w.companion, color: tokens.color?.world?.[w.domain], existing: false})),
].map(Object.freeze));
for (const w of WORLDS) {
  if (!companionIds.has(w.companion)) throw new Error('world ' + w.id + ' names a companion that does not exist: ' + w.companion);
  if (!w.color) throw new Error('world ' + w.id + ' has no colour (check the design tokens)');
}
for (const d of PILLAR_DOMAINS) if (!WORLDS.some(w => w.id === DOMAIN_WORLD[d])) throw new Error('domain ' + d + ' has no world');

/**
 * Write the levels. Safe to run on every boot. A level the file no longer has is never deleted: it is marked
 * retired (so evidence that points to it stays valid), and it comes back if the file has it again.
 */
export function seedLevels(db) {
  const upsert = db.prepare(`INSERT INTO levels(id,domain,level,band,title_ar,title_en,core_missions,projects,situations,simulations,world_id,version,retired_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,1,NULL)
    ON CONFLICT(id) DO UPDATE SET domain=excluded.domain,level=excluded.level,band=excluded.band,title_ar=excluded.title_ar,title_en=excluded.title_en,
      core_missions=excluded.core_missions,projects=excluded.projects,situations=excluded.situations,simulations=excluded.simulations,world_id=excluded.world_id,retired_at=NULL`);
  const retire = db.prepare('UPDATE levels SET retired_at=? WHERE id=?');
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const l of LEVELS) upsert.run(l.id, l.domain, l.level, l.band, l.titleAr, l.titleEn, l.coreMissions, l.projects, l.situations, l.simulations, l.world);
    const known = new Set(LEVEL_IDS);
    const now = new Date().toISOString();
    for (const row of db.prepare('SELECT id FROM levels WHERE retired_at IS NULL').all()) {
      if (!known.has(row.id)) retire.run(now, row.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return LEVELS.length;
}
