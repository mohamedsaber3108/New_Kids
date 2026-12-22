// VP-2: a visitor with no account tries three missions of a world in a real browser: the list, three full plays with the right answers,
// the "save your progress" screen with the sign-up link, progress kept on the device, and nothing sent to the child routes or stored on the server.
// Arabic at 390 px is checked too. Run with: node tests/trial-browser.e2e.mjs
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {loadMissionCatalog} from '../server/engines/activities/catalog.mjs';
import {getMission} from '../server/engines/activities/runtime.mjs';
import {answerStep} from './helpers/answer-step.mjs';

loadMissionCatalog();
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const count = table => app.db.prepare('SELECT COUNT(*) n FROM ' + table).get().n;
const before = ['learners', 'learning_events', 'mission_step_progress', 'sessions'].map(count);

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  const context = await browser.newContext({viewport: {width: 1280, height: 900}});
  const page = await context.newPage();
  const apiCalls = [];
  page.on('request', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) apiCalls.push(r.method() + ' ' + u.pathname); });
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => { localStorage.setItem('usamkids-lang', 'en'); localStorage.removeItem('usam-trial-v1'); });

  // the worlds page offers the trial, one link per world
  await page.goto(base + '/worlds', {waitUntil: 'networkidle'});
  const strip = page.locator('.trial-strip');
  ok('worlds page: the trial strip is there with 7 links', await strip.count() === 1 && await strip.locator('a[href^="/try/"]').count() === 7, await strip.count());
  await strip.locator('a[href="/try/life"]').click();
  await page.waitForSelector('.trial-card', {timeout: 10000});
  ok('world page: three missions, none done', await page.locator('.trial-card').count() === 3 && await page.locator('.trial-card[data-done=true]').count() === 0);

  // play the three missions
  for (let n = 1; n <= 3; n++) {
    await page.locator('.trial-card[data-done=false] a.btn').first().click();
    await page.waitForSelector('.mv2', {timeout: 15000});
    const id = new URL(page.url()).pathname.split('/')[3];
    const mission = getMission(id);
    ok('mission ' + n + ' is a real learn mission of life level 1', !!mission && mission.domain === 'life' && mission.level === 1 && mission.kind === 'learn', id);
    for (const [i, step] of mission.steps.entries()) {
      const stemBefore = await page.locator('.mv2-stem').innerText();
      try { await answerStep(page, mission, step); } catch (e) { ok(id + ' step ' + step.n + ' answerable', false, String(e.message).split('\n')[0]); break; }
      if (i < mission.steps.length - 1) {
        try { await page.waitForFunction(before => document.querySelector('.mv2-stem')?.innerText !== before, stemBefore, {timeout: 10000}); } catch { ok(id + ' step ' + step.n + ' advances', false); break; }
      }
    }
    ok('mission ' + n + ' completes', await page.waitForSelector('.trial-done', {timeout: 10000}).then(() => true).catch(() => false));
    if (n < 3) {
      ok('mission ' + n + ': a next-mission link is offered', await page.locator('.trial-done a[href^="/try/life/"]').count() === 1);
      await page.goto(base + '/try/life', {waitUntil: 'networkidle'}); await page.waitForSelector('.trial-card', {timeout: 10000});
    }
  }
  ok('after the third mission: the save-your-progress screen with the sign-up link', await page.locator('.trial-save a[href="/signup"]').count() === 1 && /Save your progress/.test(await page.locator('.trial-save h2').innerText()));

  // progress stays on the device
  await page.goto(base + '/try/life', {waitUntil: 'networkidle'});
  await page.waitForSelector('.trial-card', {timeout: 10000});
  ok('after a reload the three missions show as done', await page.locator('.trial-card[data-done=true]').count() === 3);
  ok('the device list holds only mission ids', await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('usam-trial-v1')); return v.done.length === 3 && v.done.every(x => /^life\.L01\./.test(x)); }));
  await page.goto(base + '/try', {waitUntil: 'networkidle'});
  await page.waitForSelector('.trial-world', {timeout: 10000});
  ok('the world list shows 7 worlds and 3 / 3 for life', await page.locator('.trial-world').count() === 7 && /3 \/ 3/.test(await page.locator('.trial-world[data-domain=life]').innerText()));

  // no child route, no account, nothing stored
  ok('only trial and public calls were made', apiCalls.every(c => /\/api\/(trial\/|config|health|auth\/me|catalog)/.test(c)) && apiCalls.some(c => c.includes('/api/trial/')), apiCalls.filter(c => !/\/api\/(trial\/|config|health|auth\/me|catalog)/.test(c)));
  ok('no cookie was set', (await context.cookies()).length === 0, await context.cookies());
  ok('the server stored nothing', JSON.stringify(['learners', 'learning_events', 'mission_step_progress', 'sessions'].map(count)) === JSON.stringify(before));

  // wrong addresses are real 404s; a mission that is not a trial mission is refused kindly
  ok('/try/nope is a 404 page', (await fetch(base + '/try/nope')).status === 404);
  ok('/try/life is a 200 page', (await fetch(base + '/try/life')).status === 200);
  await page.goto(base + '/try/life/life.L01.s1-practice-1', {waitUntil: 'networkidle'});
  ok('a mission outside the trial says so and offers the way back', /not here/.test(await page.locator('.trial-page h1').innerText()) && await page.locator('.trial-page a[href="/try/life"]').count() >= 1);

  // keyboard: the first mission can be started with Tab and Enter
  await page.goto(base + '/try/math', {waitUntil: 'networkidle'});
  await page.waitForSelector('.trial-card', {timeout: 10000});
  await page.locator('.trial-card a.btn').first().focus();
  await page.keyboard.press('Enter');
  ok('keyboard: Enter on Start opens the player', await page.waitForSelector('.mv2', {timeout: 10000}).then(() => true).catch(() => false));

  // Arabic at 390 px, right to left, no overflow
  const arabic = await browser.newContext({viewport: {width: 390, height: 844}});
  const ap = await arabic.newPage();
  await ap.goto(base + '/', {waitUntil: 'networkidle'});
  await ap.evaluate(() => localStorage.setItem('usamkids-lang', 'ar'));
  await ap.goto(base + '/try/life', {waitUntil: 'networkidle'});
  await ap.waitForSelector('.trial-card', {timeout: 10000});
  ok('ar 390: Arabic heading, right to left, nothing overflows', /[\u0600-\u06FF]/.test(await ap.locator('.trial-page h1').innerText()) && await ap.evaluate(() => getComputedStyle(document.querySelector('.trial-page')).direction === 'rtl' && document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (process.env.SHOTS_DIR) await ap.screenshot({path: process.env.SHOTS_DIR + '/trial-world-ar-390.png'});
  await ap.goto(base + '/try', {waitUntil: 'networkidle'});
  await ap.waitForSelector('.trial-world', {timeout: 10000});
  ok('ar 390: the world list fits', await ap.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (process.env.SHOTS_DIR) {
    await ap.screenshot({path: process.env.SHOTS_DIR + '/trial-worlds-ar-390.png'});
    await page.goto(base + '/try/life', {waitUntil: 'networkidle'}); await page.waitForSelector('.trial-save', {timeout: 10000});
    await page.screenshot({path: process.env.SHOTS_DIR + '/trial-save-en-1280.png'});
  }
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log('TRIAL: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
