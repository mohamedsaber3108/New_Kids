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
  ok('only trial and public calls were made', apiCalls.every(c => /\/api\/(trial\/|config|health|auth\/me|catalog|plans$)/.test(c)) && apiCalls.some(c => c.includes('/api/trial/')), apiCalls.filter(c => !/\/api\/(trial\/|config|health|auth\/me|catalog|plans$)/.test(c)));
  ok('no cookie was set', (await context.cookies()).length === 0, await context.cookies());
  ok('the server stored nothing', JSON.stringify(['learners', 'learning_events', 'mission_step_progress', 'sessions'].map(count)) === JSON.stringify(before));

  // wrong addresses are real 404s; a mission that is not a trial mission is refused kindly
  ok('/try/nope is a 404 page', (await fetch(base + '/try/nope')).status === 404);
  ok('/try/life is a 200 page', (await fetch(base + '/try/life')).status === 200);
  await page.goto(base + '/try/life/life.L01.s1-practice-1', {waitUntil: 'networkidle'});
  ok('a mission outside the trial says so and offers the way back', /not here/.test(await page.locator('.trial-page h1').innerText()) && await page.locator('.trial-page a[href="/try/life"]').count() >= 1);

  // keyboard only: Enter on Start, Tab to the first choice, Space to pick it, Tab to Check, Enter; the heading of the next step gets the focus
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.goto(base + '/try/math', {waitUntil: 'networkidle'});
  await page.waitForSelector('.trial-card', {timeout: 10000});
  await page.locator('.trial-card a.btn').first().focus();
  await page.keyboard.press('Enter');
  ok('keyboard: Enter on Start opens the player', await page.waitForSelector('.mv2', {timeout: 10000}).then(() => true).catch(() => false));
  const kmission = getMission(new URL(page.url()).pathname.split('/')[3]);
  const key1 = kmission.keys[kmission.steps[0].activity.answer_key_ref];
  const rightText = kmission.steps[0].activity.payload.options.find(o => o.id === key1.correct_ids[0]).text.en;
  const stem1 = await page.locator('.mv2-stem').innerText();
  await page.locator('.mv2 h2').focus();
  let picked = false;
  await page.keyboard.press('Tab');   // into the group of choices
  for (let i = 0; i < 6 && !picked; i++) {
    const label = await page.evaluate(() => document.activeElement?.closest('label')?.innerText || '');
    if (label.trim() === rightText) { await page.keyboard.press('Space'); picked = await page.evaluate(() => !!document.activeElement?.checked); }
    else await page.keyboard.press('ArrowDown');   // arrows move through a group of radio buttons
  }
  ok('keyboard: Tab reaches the right choice and Space picks it', picked);
  let onCheck = false;
  for (let i = 0; i < 12 && !onCheck; i++) {
    await page.keyboard.press('Tab');
    onCheck = await page.evaluate(() => document.activeElement?.textContent?.trim() === 'Check');
  }
  ok('keyboard: Tab reaches the Check button', onCheck);
  await page.keyboard.press('Enter');
  await page.waitForFunction(before => document.querySelector('.mv2-stem')?.innerText !== before, stem1, {timeout: 10000}).catch(() => {});
  ok('keyboard: after a right answer the focus is on the heading of the next step', await page.evaluate(() => document.activeElement?.tagName === 'H2' && !!document.activeElement.closest('.mv2')));
  ok('reduced motion: the player does not animate', await page.evaluate(() => { const el = document.querySelector('.mv2'); const cs = getComputedStyle(el); return cs.animationName === 'none' && (parseFloat(cs.transitionDuration) || 0) < 0.02; }));
  // the end of a mission: the heading "Mission complete!" has the focus
  await page.goto(base + '/try/life', {waitUntil: 'networkidle'});
  await page.waitForSelector('.trial-card', {timeout: 10000});
  await page.locator('.trial-card a.btn').first().click();
  await page.waitForSelector('.mv2', {timeout: 15000});
  const m2 = getMission(new URL(page.url()).pathname.split('/')[3]);
  for (const [i, step] of m2.steps.entries()) {
    const stemBefore = await page.locator('.mv2-stem').innerText();
    await answerStep(page, m2, step);
    if (i < m2.steps.length - 1) await page.waitForFunction(before => document.querySelector('.mv2-stem')?.innerText !== before, stemBefore, {timeout: 10000});
  }
  await page.waitForSelector('.trial-done', {timeout: 10000});
  ok('at the end of a mission the focus is on the completion heading', await page.evaluate(() => document.activeElement?.tagName === 'H2' && !!document.activeElement.closest('.trial-done')));
  if (process.env.SHOTS_DIR) await page.screenshot({path: process.env.SHOTS_DIR + '/trial-done-en-1280.png'});
  await page.emulateMedia({reducedMotion: 'no-preference'});

  // Arabic at 390 px, right to left, no overflow
  const arabic = await browser.newContext({viewport: {width: 390, height: 844}});
  const ap = await arabic.newPage();
  await ap.goto(base + '/', {waitUntil: 'networkidle'});
  await ap.evaluate(() => localStorage.setItem('usamkids-lang', 'ar'));
  await ap.goto(base + '/try/life', {waitUntil: 'networkidle'});
  await ap.waitForSelector('.trial-card', {timeout: 10000});
  ok('ar 390: Arabic heading, right to left, nothing overflows', /[\u0600-\u06FF]/.test(await ap.locator('.trial-page h1').innerText()) && await ap.evaluate(() => getComputedStyle(document.querySelector('.trial-page')).direction === 'rtl' && document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (process.env.SHOTS_DIR) await ap.screenshot({path: process.env.SHOTS_DIR + '/trial-world-ar-390.png'});
  await ap.goto(base + '/try/life/life.L01.s1-learn-1', {waitUntil: 'networkidle'});
  await ap.waitForSelector('.mv2', {timeout: 15000});
  ok('ar 390: the player is right to left, Arabic, and fits', await ap.evaluate(() => getComputedStyle(document.querySelector('.mv2')).direction === 'rtl' && document.querySelector('.mv2').getAttribute('dir') === 'rtl' && /[\u0600-\u06FF]/.test(document.querySelector('.mv2-stem').innerText) && document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (process.env.SHOTS_DIR) await ap.screenshot({path: process.env.SHOTS_DIR + '/trial-player-ar-390.png'});
  const en390 = await browser.newContext({viewport: {width: 390, height: 844}});
  const ep = await en390.newPage();
  await ep.goto(base + '/', {waitUntil: 'networkidle'});
  await ep.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await ep.goto(base + '/try/life/life.L01.s1-learn-1', {waitUntil: 'networkidle'});
  await ep.waitForSelector('.mv2', {timeout: 15000});
  ok('en 390: the player is left to right and fits', await ep.evaluate(() => getComputedStyle(document.querySelector('.mv2')).direction === 'ltr' && document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (process.env.SHOTS_DIR) await ep.screenshot({path: process.env.SHOTS_DIR + '/trial-player-en-390.png'});
  await ep.goto(base + '/try/life/life.L01.s1-practice-1', {waitUntil: 'networkidle'});
  await ep.waitForSelector('.trial-page h1', {timeout: 10000});
  if (process.env.SHOTS_DIR) await ep.screenshot({path: process.env.SHOTS_DIR + '/trial-not-here-en-390.png'});
  await ap.goto(base + '/worlds', {waitUntil: 'networkidle'});
  await ap.waitForSelector('.trial-strip', {timeout: 10000});
  ok('ar 390: the worlds page strip fits', await ap.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (process.env.SHOTS_DIR) await ap.locator('.trial-strip').screenshot({path: process.env.SHOTS_DIR + '/worlds-strip-ar-390.png'});
  await ap.goto(base + '/', {waitUntil: 'networkidle'});
  ok('landing: the mini-mission leads to the trial', await ap.locator('a[data-uq="try-real-missions"]').count() === 1);
  if (process.env.SHOTS_DIR) await ap.locator('#mini-mission').screenshot({path: process.env.SHOTS_DIR + '/landing-mini-ar-390.png'});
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
