// VP-8: the content showcase in a real browser. The public /curriculum page (skills of a level, the sample link of a world, the lock of a plan),
// the admin content dashboard, and the admin preview as a child (any band, no child account, nothing saved).
// Run with: node tests/showcase-browser.e2e.mjs
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {loadMissionCatalog} from '../server/engines/activities/catalog.mjs';
import {getMission} from '../server/engines/activities/runtime.mjs';
import {contentDashboard} from '../server/routes/content-admin.mjs';
import {answerStep} from './helpers/answer-step.mjs';

loadMissionCatalog();
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const shots = process.env.SHOTS_DIR;
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const count = sql => app.db.prepare(sql).get().n;

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  // ---------- 1. the public curriculum page
  const pub = await (await browser.newContext({viewport: {width: 390, height: 844}})).newPage();
  await pub.goto(base + '/', {waitUntil: 'networkidle'});
  await pub.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await pub.goto(base + '/curriculum', {waitUntil: 'networkidle'});
  await pub.waitForSelector('[data-testid=catalog-playable]', {timeout: 15000});
  await pub.locator('.catalog-world-head').nth(1).click();
  ok('a world has a sample link that needs no account', /\/try\/code$/.test(await pub.locator('[data-testid=catalog-sample]').getAttribute('href')));
  await pub.locator('.catalog-level-head').first().click();
  await pub.waitForSelector('[data-testid=catalog-skills] li', {timeout: 10000});
  ok('level 1 lists the skills a child learns, by name', await pub.locator('[data-testid=catalog-skills] li').count() === 3);
  ok('with payments closed there is no lock', await pub.locator('[data-testid=catalog-lock]').count() === 0);
  ok('the public page has no horizontal overflow at 390 px', await overflow(pub));
  await pub.close();
  const locked = await (await browser.newContext({viewport: {width: 1280, height: 900}})).newPage();
  await locked.route('**/api/plans', route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({paymentsEnabled: true, currency: 'EGP', vatIncluded: true, plans: []})}));
  await locked.goto(base + '/', {waitUntil: 'networkidle'});
  await locked.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await locked.goto(base + '/curriculum', {waitUntil: 'networkidle'});
  await locked.waitForSelector('[data-testid=catalog-playable]', {timeout: 15000});
  await locked.locator('.catalog-world-head').first().click();
  await locked.locator('.catalog-level-head').nth(1).click();
  await locked.waitForSelector('[data-testid=catalog-lock]', {timeout: 10000});
  ok('with payments open, level 2 shows a calm lock and the link to the plans', /opens with a plan/i.test(await locked.locator('[data-testid=catalog-lock]').innerText()) && await locked.locator('[data-testid=catalog-lock] a[href="/pricing"]').count() === 1);
  ok('a locked level offers no "Play now"', await locked.locator('.catalog-play').count() === 0);
  await locked.locator('.catalog-level-head').first().click();
  await locked.locator('.catalog-level-head').first().click();
  await locked.close();

  // ---------- 2. the admin: sign in, dashboard
  const ctx = await browser.newContext({viewport: {width: 1280, height: 900}});
  const page = await ctx.newPage();
  page.on('pageerror', e => ok('no script error', false, String(e).slice(0, 160)));
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await page.goto(base + '/login', {waitUntil: 'networkidle'});
  await page.getByLabel('Email').fill('admin@example.test');
  await page.getByLabel('Password').fill('Admin-Password-Long-123');
  await page.locator('.auth-card form button[type=submit], .auth-card form button.primary').first().click();
  await page.waitForFunction(() => !location.pathname.startsWith('/login'), null, {timeout: 15000});
  await page.goto(base + '/admin/content/dashboard', {waitUntil: 'networkidle'});
  await page.waitForSelector('[data-testid=dash-worlds] tbody tr', {timeout: 15000});
  const truth = contentDashboard(app.db);
  const shown = (await page.locator('[data-testid=dash-published]').innerText()).replace(/\s+/g, ' ');
  ok('the dashboard shows published / total from the database', shown.includes(truth.published + ' / ' + truth.total), shown);
  ok('seven worlds in the table', await page.locator('[data-testid=dash-worlds] tbody tr').count() === 7);
  ok('the counts by status, band, kind and activity type are shown', await page.locator('[data-testid=dash-status] li').count() === 4 && await page.locator('[data-testid=dash-bands] li').count() === 4 && await page.locator('[data-testid=dash-kinds] li').count() >= 5 && await page.locator('[data-testid=dash-types] li').count() >= 4);
  ok('the gaps are counted', (await page.locator('[data-testid=dash-gaps]').innerText()).includes(truth.gaps.levelsEmpty + ' / 168'));
  ok('the tab to the preview is there', await page.getByRole('button', {name: 'Preview as a child'}).count() === 1);
  ok('the dashboard has no horizontal overflow', await overflow(page));
  if (shots) await page.screenshot({path: shots + '/admin-dashboard-en-1280.png', fullPage: false});

  // ---------- 2b. the demo family card (VP-9): off until the flag is on, then one parent and four children, the password once
  ok('the demo family card says the flag is off and the button is disabled', /flag off/.test(await page.locator('[data-testid=demo-family]').innerText()) && await page.getByRole('button', {name: 'Make or reset the demo family'}).isDisabled());
  app.db.prepare("UPDATE feature_flags SET enabled=1 WHERE key='DEMO_FAMILY'").run();
  await page.reload({waitUntil: 'networkidle'});
  await page.waitForSelector('[data-testid=demo-family]', {timeout: 15000});
  await page.getByRole('button', {name: 'Make or reset the demo family'}).click();
  await page.waitForSelector('[data-testid=demo-password] code', {timeout: 15000});
  ok('the demo family is made: four children, one in each band', await page.locator('[data-testid=demo-children] li').count() === 4 && new Set(await page.locator('[data-testid=demo-children] strong').allInnerTexts()).size === 4);
  ok('the one-time password is shown and works for the demo parent', (await page.locator('[data-testid=demo-password] code').innerText()).length >= 20 && (await fetch(base + '/api/auth/login', {method: 'POST', headers: {'Content-Type': 'application/json', Origin: base}, body: JSON.stringify({email: 'demo-family@usam-kids.invalid', password: await page.locator('[data-testid=demo-password] code').innerText()})})).status === 200);
  app.db.prepare("UPDATE feature_flags SET enabled=0 WHERE key='DEMO_FAMILY'").run();

  // ---------- 3. the preview as a child: any band, nothing saved
  const before = {p: count('SELECT count(*) AS n FROM mission_step_progress'), e: count('SELECT count(*) AS n FROM learning_events'), l: count('SELECT count(*) AS n FROM learners')};
  await page.getByRole('button', {name: 'Preview as a child'}).click();
  await page.waitForSelector('[data-testid=preview-list] button', {timeout: 15000});
  ok('the first level of the first world lists playable missions', await page.locator('[data-testid=preview-list] button').count() >= 12);
  await page.getByLabel('Band').selectOption('D');
  const first = page.locator('[data-testid=preview-list] button').first();
  const id = await first.getAttribute('data-mission');
  const mission = getMission(id);
  await first.click();
  await page.waitForSelector('[data-testid=preview-stage] .mv2', {timeout: 15000});
  ok('the stage says nothing is saved and shows the band', /nothing is saved/i.test(await page.locator('.ac-banner').innerText()) && (await page.locator('.ac-banner strong').innerText()) === 'D');
  ok('the companion looks older for band D', await page.locator('[data-testid=preview-stage] .companion-figure').first().getAttribute('data-look') === 'older');
  if (shots) await page.screenshot({path: shots + '/admin-preview-en-1280.png', fullPage: false});
  for (const [i, step] of mission.steps.entries()) {
    const stem = await page.locator('.mv2-stem').innerText();
    try { await answerStep(page, mission, step); } catch (e) { ok('preview step ' + step.n + ' can be answered', false, String(e.message).split('\n')[0]); break; }
    if (i < mission.steps.length - 1) await page.waitForFunction(b => document.querySelector('.mv2-stem')?.innerText !== b || document.querySelector('.mv2-done'), stem, {timeout: 10000});
  }
  await page.waitForSelector('[data-testid=preview-stage] .mv2-done', {timeout: 15000});
  ok('the preview ends with "Preview finished"', /Preview finished/.test(await page.locator('[data-testid=preview-stage] .mv2-done').innerText()));
  const after = {p: count('SELECT count(*) AS n FROM mission_step_progress'), e: count('SELECT count(*) AS n FROM learning_events'), l: count('SELECT count(*) AS n FROM learners')};
  ok('playing the preview saved nothing: no progress, no event, no learner', JSON.stringify(after) === JSON.stringify(before), {before, after});
  ok('the preview page has no horizontal overflow', await overflow(page));

  // ---------- 4. the same pages in Arabic on a phone
  await page.setViewportSize({width: 390, height: 844});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'ar'));
  await page.goto(base + '/admin/content/dashboard', {waitUntil: 'networkidle'});
  await page.waitForSelector('[data-testid=dash-worlds] tbody tr', {timeout: 15000});
  ok('ar 390: the dashboard does not overflow the page (the table scrolls inside its own box)', await overflow(page));
  if (shots) await page.screenshot({path: shots + '/admin-dashboard-ar-390.png', fullPage: false});

  // ---------- 5. a child cannot open the admin pages
  const kid = await (await browser.newContext({viewport: {width: 390, height: 844}})).newPage();
  await kid.goto(base + '/admin/content/dashboard', {waitUntil: 'networkidle'});
  ok('a visitor does not see the dashboard', await kid.locator('[data-testid=content-dashboard]').count() === 0);
  const r = await fetch(base + '/api/admin/curriculum/dashboard');
  ok('and the API answers 401 without a session', r.status === 401);
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log('SHOWCASE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
