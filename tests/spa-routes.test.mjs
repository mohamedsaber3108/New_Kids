// VP-1: an address the app does not have is a real 404 (the app is still sent, so its not-found page shows); every address it has stays 200.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {createApp} from '../server/app.mjs';
import {isKnownPage} from '../server/spa-routes.mjs';

test('isKnownPage: the public pages, the aliases and the signed-in areas are known; anything else is not', () => {
  for (const p of ['/', '/worlds', '/worlds/', '/how-it-works', '/login', '/signup', '/forgot-password', '/reset-password', '/forgot', '/recover', '/verify', '/who', '/pricing', '/app', '/app/worlds/math', '/guardian', '/guardian/children/x', '/admin/control', '/moderator/queue', '/try', '/try/life', '/try/math/math.L01.s1-learn-1']) assert.equal(isKnownPage(p), true, p);
  for (const p of ['/nope', '/worlds/math', '/apple', '/administrator', '/guardianship', '/signup/x', '/login.php', '/wp-admin', '/.env', '/assets/missing.js', '/try/nope', '/try/life/a/b']) assert.equal(isKnownPage(p), false, p);
});

test('the public pages of the router are all known to the server (a page added to the app must be added to server/spa-routes.mjs)', () => {
  const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  const lists = [...main.matchAll(/\[('\/[^\]]*)\]\.includes\(path\)/g)].flatMap(m => [...m[1].matchAll(/'(\/[a-z0-9-]*)'/g)].map(x => x[1]));
  assert.ok(lists.length > 15, 'the route lists were found: ' + lists.length);
  for (const p of lists) assert.equal(isKnownPage(p), true, p);
});

test('the server answers 200 for known pages and 404 (with the app) for unknown ones; the API keeps its own 404', async (t) => {
  if (!existsSync(new URL('../dist/index.html', import.meta.url))) return t.skip('npm run build first');
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: ''});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  try {
    for (const p of ['/', '/worlds', '/login', '/who', '/forgot', '/recover', '/app', '/guardian/children/x']) assert.equal((await fetch(base + p)).status, 200, p);
    for (const p of ['/nope', '/worlds/math', '/wp-admin', '/assets/missing.js']) {
      const r = await fetch(base + p);
      assert.equal(r.status, 404, p);
      if (!p.startsWith('/assets/')) assert.match(await r.text(), /<div id="root"/, 'the app is still sent: ' + p);
    }
    const api = await fetch(base + '/api/nothing-here');
    assert.equal(api.status, 404); assert.equal((await api.json()).error !== undefined, true);
    assert.equal((await fetch(base + '/nope', {method: 'HEAD'})).status, 404);
  } finally { await new Promise(r => app.server.close(r)); app.db.close(); }
});
