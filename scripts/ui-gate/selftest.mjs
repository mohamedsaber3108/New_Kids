// UI-00 self test: the adopted skills, telemetry, pinned tools, route list and baselines.
//   node --test scripts/ui-gate/selftest.mjs        (npm run ui:gate:selftest)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const at = p => join(root, p);
const readFileSync = (p, enc) => fs.readFileSync(at(p), enc);
const readdirSync = (p, o) => fs.readdirSync(at(p), o);
const existsSync = p => fs.existsSync(at(p));

test('tools: seven adopted skills, each with front matter, licence and pinned provenance', () => {
  const dirs = readdirSync('.kiro/skills', {withFileTypes: true}).filter(d => d.isDirectory()).map(d => d.name).sort();
  assert.deepEqual(dirs, ['animation-performance', 'emil-design-eng', 'fix-layout-shift', 'impeccable', 'make-interfaces-feel-better', 'review-animations', 'web-interface-guidelines']);
  for (const d of dirs) {
    const skill = readFileSync(`.kiro/skills/${d}/SKILL.md`, 'utf8');
    assert.match(skill, /^---\n(?:[\s\S]*?\n)?name: /, d + ' has front matter with a name');
  }
  for (const d of ['web-interface-guidelines', 'emil-design-eng', 'make-interfaces-feel-better', 'impeccable']) assert.ok(existsSync(`.kiro/skills/${d}/LICENSE`), d + ' keeps its licence');
  assert.match(readFileSync('.kiro/skills/THIRD_PARTY.md', 'utf8'), /446a8aa/);
});

test('tools: telemetry is off, the detector is pinned, and no MCP server was added', () => {
  assert.equal(JSON.parse(readFileSync('.impeccable/config.json', 'utf8')).telemetry, false);
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(pkg.devDependencies.impeccable, '4.13.2');
  for (const name of ['playwright', '@axe-core/playwright', 'pixelmatch', 'pngjs', '@lhci/cli']) assert.match(pkg.devDependencies[name], /^\d+\.\d+\.\d+$/, name + ' is pinned exactly');
  assert.ok(pkg.scripts['ui:gate'].includes('run.mjs') && pkg.scripts['ui:gate:full'].includes('lhci'));
  for (const f of ['.kiro/settings/mcp.json', '.kiro/mcp.json']) if (existsSync(f)) assert.deepEqual(Object.keys(JSON.parse(readFileSync(f, 'utf8')).mcpServers || {}), [], f + ' has no server');
});

test('tools: the route list covers the public pages and the baselines exist', () => {
  const routes = JSON.parse(readFileSync('scripts/ui-gate/routes.json', 'utf8'));
  for (const r of ['/', '/faq', '/login', '/safety']) assert.ok(routes.public.includes(r), r);
  assert.deepEqual(routes.viewports, [320, 375, 1280]);
  const baseline = JSON.parse(readFileSync('docs/execution/ui-baseline/impeccable.json', 'utf8'));
  assert.equal(typeof baseline.count, 'number');
  const axe = JSON.parse(readFileSync('docs/execution/ui-baseline/axe.json', 'utf8'));
  assert.ok(axe.summary['UQ-16'] > 0 && axe.summary['UQ-11'] > 0, 'the baseline records that the gate sees the live bugs');
  assert.ok(readdirSync('docs/execution/ui-baseline/screens').filter(f => f.endsWith('.png')).length >= 4, 'four screenshots of the landing page');
});
