// VP-7: the helpers of the generated practice screen (src/practice-screen.jsx, compiled with the project's esbuild).
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {lintCopy} from '../scripts/ui-gate/copy-lint.mjs';

let ui, dir;
before(async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url));
  mkdirSync(cache, {recursive: true});
  dir = mkdtempSync(join(cache, 'usam-practice-'));
  const out = await build({entryPoints: [fileURLToPath(new URL('../src/practice-screen.jsx', import.meta.url))], bundle: true, format: 'esm', platform: 'node', write: false, external: ['react', 'react-dom'], loader: {'.jsx': 'jsx', '.css': 'empty'}, jsx: 'automatic'});
  const file = join(dir, 'practice-screen.mjs');
  writeFileSync(file, out.outputFiles[0].text);
  ui = await import(pathToFileURL(file).href);
});
after(() => { try { rmSync(dir, {recursive: true, force: true}); } catch { /* ignore */ } });

test('the answer body matches what the server accepts: {optionId} or {text}', () => {
  assert.deepEqual(ui.answerBody({optionId: 'b'}), {optionId: 'b'});
  assert.deepEqual(ui.answerBody({optionIds: ['c', 'd']}), {optionId: 'c'});
  assert.deepEqual(ui.answerBody({text: '42'}), {text: '42'});
  assert.deepEqual(ui.answerBody('7'), {text: '7'});
  assert.equal(ui.answerBody(null), null);
  assert.equal(ui.answerBody({}), null);
  assert.equal(ui.answerBody({optionIds: []}), null);
});

test('every refusal of the server has a calm message in both languages, and the daily limit points to tomorrow or a parent', () => {
  for (const code of ['not_found', 'no_generator', 'daily_limit', 'learning_time_paused', 'rate_limited', 'anything_else']) {
    const ar = ui.messageFor(code, (a) => a), en = ui.messageFor(code, (a, b) => b);
    assert.ok(ar.length > 10 && en.length > 10 && ar !== en, code);
    assert.deepEqual(lintCopy(en, 'practice:' + code), [], code);
    assert.ok(!/error|failed|wrong|fail/i.test(en) || code === 'anything_else', code);
  }
  const limit = ui.messageFor('daily_limit', (a, b) => b);
  assert.match(limit, /tomorrow/);
  assert.match(limit, /parent/);
});

test('the screen shows a wrong answer as "not yet", never as a penalty', () => {
  const src = readFileSync(new URL('../src/practice-screen.jsx', import.meta.url), 'utf8');
  assert.ok(/Not yet/.test(src) && !/(Wrong|Incorrect|You lost|penalt)/i.test(src));
});
