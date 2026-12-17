// T018 (P-69): the activity types and the bands each is allowed in, read from the synced catalog (shared/data/activity_catalog.md).
// Never retyped: a new type is added to the catalog first, and this reader sees it.
import {readFileSync} from 'node:fs';

const CATALOG_URL = new URL('../../../shared/data/activity_catalog.md', import.meta.url);
const BANDS = ['A', 'B', 'C', 'D'];
const RANGE = /^([A-D])(?:[–-]([A-D]))?$/;

/** 'A–C' -> ['A','B','C'] */
export function expandBands(text) {
  const m = RANGE.exec(String(text).trim());
  if (!m) return null;
  const from = BANDS.indexOf(m[1]), to = BANDS.indexOf(m[2] || m[1]);
  return to >= from ? BANDS.slice(from, to + 1) : null;
}

/** Reads the catalog sections A to I, K and L (section J is the mandatory table, not a list of types). Returns Map id -> {id, section, bands}. */
export function readCatalogTypes(text = readFileSync(CATALOG_URL, 'utf8')) {
  const types = new Map();
  let section = '';
  for (const line of text.split('\n')) {
    const head = /^## ([A-L])\./.exec(line);
    if (head) { section = head[1]; continue; }
    if (!section || section === 'J') continue;
    const row = /^\| `([a-z][a-z0-9_]*)` \|/.exec(line);
    if (!row) continue;
    const cells = line.split('|').slice(1, -1).map(c => c.trim());
    const bands = cells.map(expandBands).find(Boolean);
    if (!bands) throw new Error('catalog row without bands: ' + row[1]);
    if (types.has(row[1])) throw new Error('catalog type twice: ' + row[1]);
    types.set(row[1], {id: row[1], section, bands});
  }
  return types;
}

export const CATALOG_TYPES = readCatalogTypes();
/** The manipulatives of section D (concrete tools for CPA). */
export const MANIPULATIVES = Object.freeze([...CATALOG_TYPES.values()].filter(t => t.section === 'D').map(t => t.id));
