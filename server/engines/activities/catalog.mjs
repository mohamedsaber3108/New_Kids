// T014 (P-34): load authored schema_version >= 2 missions. The factory writes this file; it starts empty.
import {readFileSync} from 'node:fs';
import {setMissionCatalog} from './runtime.mjs';

export function loadMissionCatalog(file = new URL('../../content/missions-v2.json', import.meta.url)) {
  let items = [];
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (Array.isArray(parsed)) items = parsed;
  } catch { items = []; }
  const v2 = items.filter(m => m && m.id && Number(m.schema_version) >= 2);
  setMissionCatalog(v2);
  return v2.length;
}
