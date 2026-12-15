// T013 (P-33): real browser check. A band C learner positioned at math level 9 sees band C presentation
// and level-9 content. Run with: node tests/level-path-browser.e2e.mjs
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {LEVELS} from '../server/content/curriculum/levels.mjs';

const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
  return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };

const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
await call('/api/auth/register', {method: 'POST', body: {email: 'levelpath@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'levelpath@example.test').id;
await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
let g = (await call('/api/auth/login', {method: 'POST', body: {email: 'levelpath@example.test', password: 'Guardian-Password-123'}})).cookie;
const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Level Kid', ageYear: 12}})).data.id;
const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
await call('/api/learner/preferences', {method: 'POST', cookie: kid, body: {language: 'en', interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}});
await call('/api/placement', {method: 'POST', cookie: kid, body: {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}});
// The level-9 case: position the child directly so the UI check is independent of the placement span.
app.db.prepare('INSERT INTO learner_level_position(learner_id,domain,current_level,placed_at) VALUES(?,?,?,?)').run(id, 'math', 9, '2026-01-01');
const level8 = LEVELS.find(l => l.id === 'math.L08');
const mastery = app.db.prepare('INSERT INTO skill_mastery(learner_id,skill_id,p_known,state,updated_at) VALUES(?,?,?,?,?)');
mastery.run(id, level8.skillIds[0], 0.99, 'MASTERED', '2026-01-01');
mastery.run(id, level8.skillIds[1], 0.99, 'MASTERED', '2026-01-01');
await call('/api/admin/feature-flags/EXPERIENCE_BANDS', {method: 'PATCH', cookie: admin, body: {enabled: true}});

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  const context = await browser.newContext({viewport: {width: 390, height: 900}});
  await context.addCookies([{name: 'kids_session', value: kid.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  const page = await context.newPage();
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await page.goto(base + '/app/worlds/math', {waitUntil: 'networkidle'});
  await page.waitForSelector('.level-path [data-level="9"]', {timeout: 15000});
  const node = await page.locator('.level-path [data-level="9"]').first();
  ok('band C presentation on the app shell', await page.locator('.app-shell').getAttribute('data-band') === 'C', await page.locator('.app-shell').getAttribute('data-band'));
  ok('level 9 node is available', await node.getAttribute('data-state') === 'available', await node.getAttribute('data-state'));
  ok('level 9 content is the band B fraction level', (await node.innerText()).includes('Fractions'), await node.innerText());
  ok('level 8 is complete from two mastered skills', await page.locator('.level-path [data-level="8"]').first().getAttribute('data-state') === 'complete');
  ok('level 10 is locked', await page.locator('.level-path [data-level="10"]').first().getAttribute('data-state') === 'locked');
  await node.click();
  const panel = await page.locator('[data-testid="level-content"]').first().innerText();
  ok('the level panel opens without starting anything', panel.includes('Fractions') && !panel.includes('Band B'), panel);
  ok('three skills show their state', await page.locator('[data-testid="level-content"] [data-skill]').count() === 3);
  ok('skill names are shown, not raw ids', !panel.includes('math.L09.s1') && panel.includes('Not started'), panel);
  ok('no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  await context.close();

  // Guardian dashboard: the same positions are visible read-only.
  g = (await call('/api/auth/login', {method: 'POST', body: {email: 'levelpath@example.test', password: 'Guardian-Password-123'}})).cookie;
  const gc = await browser.newContext({viewport: {width: 1280, height: 900}});
  await gc.addCookies([{name: 'kids_session', value: g.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  const gp = await gc.newPage();
  await gp.goto(base + '/guardian/children/' + id + '/progress', {waitUntil: 'networkidle'});
  await gp.waitForSelector('[data-testid="guardian-level-positions"]', {timeout: 15000});
  const gtext = await gp.locator('[data-testid="guardian-level-positions"]').innerText();
  ok('the guardian sees the position read-only', gtext.includes('math') && gtext.includes('9'), gtext);
  ok('the guardian sees the child band', gtext.includes('C'), gtext);
  await gc.close();
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log(`LEVEL PATH: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
