// Prints the two numbers every report starts with. Run: node scripts/owner-requests-count.mjs
//   owner requests DONE n / total
//   missions playable n / 2688
import {readFileSync, readdirSync} from 'node:fs';

const root = new URL('../', import.meta.url);
export const STATUS = /^(DONE|PARTIAL|NOT STARTED|BLOCKED: O\d+)$/;

/** The rows of the main tables (A1 to E8): id, request, status, proof. The sub-table of D8 (numbered 1 to 30) is not counted here. */
export function readRows(text = readFileSync(new URL('docs/execution/OWNER_REQUESTS_CHECKLIST.md', root), 'utf8')) {
  const rows = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\| ([A-FH]\d+) \|(.*)\|\s*$/);
    if (!m) continue;
    const cells = m[2].split('|').map(c => c.trim());
    // the request may not contain a bar; the last two cells are status and proof
    rows.push({id: m[1], request: cells[0], status: cells[1], proof: cells.slice(2).join(' | ')});
  }
  return rows;
}
export function readFeatureRows(text = readFileSync(new URL('docs/execution/OWNER_REQUESTS_CHECKLIST.md', root), 'utf8')) {
  const sub = text.split('### D8')[1] || '';
  return sub.split('\n').map(l => l.match(/^\| (\d+) \|(.*)\|\s*$/)).filter(Boolean).map(m => { const c = m[2].split('|').map(x => x.trim()); return {id: Number(m[1]), feature: c[0], status: c[1], proof: c.slice(2).join(' | ')}; });
}

export function counts(rows = readRows()) {
  return {done: rows.filter(r => r.status === 'DONE').length, total: rows.length};
}

/** Missions a child can play: every mission file of the catalog whose review status is published. */
export function playable() {
  const dir = new URL('server/content/missions-v2/', root);
  let n = 0;
  for (const f of readdirSync(dir).filter(x => /^[a-z]+\.L\d\d\.json$/.test(x))) n += JSON.parse(readFileSync(new URL(f, dir), 'utf8')).filter(m => m.review?.status === 'published').length;
  return n;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const c = counts();
  console.log(`owner requests DONE ${c.done} / ${c.total}`);
  console.log(`missions playable ${playable()} / 2688`);
}
