// T014 (P-34): load authored schema_version >= 2 missions. The factory writes this file; it starts empty.
import {readFileSync} from 'node:fs';
import {setMissionCatalog} from './runtime.mjs';
import {activityType} from './registry.mjs';

/** A mission may only use activity types allowed for its band (the type's declared bands). Returns the first offending type or null. */
export function bandViolation(mission) {
  for (const step of mission?.steps || []) {
    const plugin = activityType(step?.activity?.type);
    if (plugin && typeof mission.band === 'string' && !plugin.bands.includes(mission.band)) return step.activity.type;
  }
  return null;
}

export function loadMissionCatalog(file = new URL('../../content/missions-v2.json', import.meta.url)) {
  let items = [];
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (Array.isArray(parsed)) items = parsed;
  } catch { items = []; }
  const v2 = items.filter(m => m && m.id && Number(m.schema_version) >= 2 && !bandViolation(m));
  setMissionCatalog(v2);
  return v2.length;
}
