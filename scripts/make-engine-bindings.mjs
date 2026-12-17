// T017: writes docs/execution/ENGINE_BINDINGS.md from shared/data/engine_registry.json (the kit file, synced). Never typed by hand.
// One row per engine and role: the role it binds, the slot, and what it does when nothing is bound. An engine with no external service
// has no slot: its row shows the documented safe behaviour used when staff pause it (server/engines/admin/engine-modules.mjs).
// No model name appears here: bindings are chosen in the admin panel and read through getBinding (P-65).
import {readFileSync, writeFileSync} from 'node:fs';
import {MODULES} from '../server/engines/admin/engine-room.mjs';

const registry = JSON.parse(readFileSync(new URL('../shared/data/engine_registry.json', import.meta.url), 'utf8'));
const cell = text => String(text).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
const rows = [];
for (const e of registry.engines) {
  const mod = MODULES[e.id];
  if (!e.binding_slots.length) rows.push([e.id + ' ' + e.name, '-', 'none (no external service)', 'when paused: ' + mod.fallback.detail]);
  for (const slot of e.binding_slots) rows.push([e.id + ' ' + e.name, slot.role, 'engine_bindings(' + e.id + ', ' + slot.role + ')', slot.fallback]);
}
const f = registry.factory;
for (const slot of f.binding_slots) rows.push([f.id + ' ' + f.name, slot.role, 'engine_bindings(' + f.id + ', ' + slot.role + ')', 'no binding or no qualified tuple: the factory does not call a model (the batch waits)']);

const text = [
  '# ENGINE_BINDINGS',
  '',
  'Filled from P-67 on: engines E01-E35 and F00 roles, slot, fallback.',
  'Source: `kit/06_ENGINES/engine_registry.json` (synced to `shared/data/engine_registry.json`). Code never contains a model name.',
  'Written by `node scripts/make-engine-bindings.mjs`; do not edit by hand.',
  '',
  '| engine | role | slot | fallback |',
  '|---|---|---|---|',
  ...rows.map(r => '| ' + r.map(cell).join(' | ') + ' |'),
  '',
].join('\n');
writeFileSync(new URL('../docs/execution/ENGINE_BINDINGS.md', import.meta.url), text);
console.log('ENGINE_BINDINGS.md:', rows.length, 'rows');
