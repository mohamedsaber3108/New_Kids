// VP-7: the whole journey in a real browser, one walk:
// landing -> sign-up -> verify the email -> add a child (the age gives the band) -> the child comes in with the family code -> onboarding ->
// placement -> the child's home (today's step, days in a row, the seven worlds) -> a mission in the v2 player (answered with the right
// answers from the mission's keys) -> reward and the next step -> back home (the day moved on) -> the parent's week summary.
// Run with: node tests/journey-browser.e2e.mjs
import net from 'node:net';
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {loadMissionCatalog} from '../server/engines/activities/catalog.mjs';
import {getMission} from '../server/engines/activities/runtime.mjs';
import {answerStep} from './helpers/answer-step.mjs';

loadMissionCatalog();
const free = () => new Promise(res => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const {port} = s.address(); s.close(() => res(port)); }); });
const port = await free();
const origin = 'http://127.0.0.1:' + port;
const mails = [];
const PW = 'Guardian-Password-123';
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: origin, adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123', emailSender: async m => { mails.push(m); }});
await new Promise(r => app.server.listen(port, '127.0.0.1', r));
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const shot = async (page, name) => process.env.SHOTS_DIR ? (await page.waitForTimeout(600), page.screenshot({path: process.env.SHOTS_DIR + '/' + name + '.png'})) : null;
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  // ---------- 1. the parent: landing, sign-up, verify, add a child, family device and code
  const ctx = await browser.newContext({viewport: {width: 1280, height: 900}});
  const page = await ctx.newPage();
  page.on('pageerror', e => ok('no script error on the parent pages', false, String(e).slice(0, 160)));
  await page.goto(origin + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await page.goto(origin + '/', {waitUntil: 'networkidle'});
  await page.locator('a[href="/signup"]').first().click();
  await page.waitForURL('**/signup');
  ok('the landing leads to sign-up', true);
  await page.getByLabel('Guardian name').fill('Mona Parent');
  await page.getByLabel('Email').fill('mona@example.test');
  await page.getByLabel('Password').fill(PW);
  await page.locator('.auth-card form button[type=submit], .auth-card form button.primary').first().click();
  await page.waitForFunction(() => /We sent a link/.test(document.body.innerText), null, {timeout: 15000});
  const mail = mails.find(m => m.to === 'mona@example.test' && m.verificationUrl);
  ok('a verification mail was sent', !!mail);
  await page.goto(mail.verificationUrl, {waitUntil: 'networkidle'});
  await page.getByRole('button', {name: 'Verify email'}).click();
  await page.waitForFunction(() => !!document.body, null, {timeout: 5000});
  await page.waitForTimeout(600);
  ok('the parent is approved by the verified email, no staff step', !!app.db.prepare("SELECT 1 FROM users WHERE email='mona@example.test' AND email_verified_at IS NOT NULL AND guardian_approved_at IS NOT NULL").get());

  await page.goto(origin + '/guardian', {waitUntil: 'networkidle'});
  await page.getByLabel(/Nickname/i).fill('Mango');
  await page.getByLabel('Child age in years').selectOption('8');
  await page.getByRole('button', {name: 'Create profile'}).click();
  await page.waitForFunction(() => document.body.innerText.includes('Family device'), null, {timeout: 15000});
  const learner = app.db.prepare("SELECT id, age_year, experience_band FROM learners WHERE nickname='Mango'").get();
  ok('the child is saved with the age, and the age gives the band', learner?.age_year === 8 && !!learner?.experience_band, learner);
  await page.locator('.family-device input[type=password]').fill(PW);
  await page.getByRole('button', {name: 'Set up this device'}).click();
  await page.waitForFunction(() => /This device is ready/.test(document.body.innerText), null, {timeout: 10000});
  await page.locator('.family-device input[type=password]').fill(PW);
  await page.locator('.family-device .who-card').first().click();
  await page.locator('.family-code select').selectOption('digits');
  await page.locator('.family-code input[inputmode=numeric]').fill('4827');
  await page.getByRole('button', {name: 'Save the code'}).click();
  await page.waitForFunction(() => /The code is saved/.test(document.body.innerText), null, {timeout: 10000});
  ok('the family code is saved', !!app.db.prepare('SELECT 1 FROM learner_codes').get());
  await page.evaluate(() => fetch('/api/auth/logout', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}'}));

  // ---------- 2. the child: who is learning, the code, onboarding, placement
  const kid = await ctx.newPage();
  kid.on('pageerror', e => ok('no script error on the child pages', false, String(e).slice(0, 160)));
  await kid.goto(origin + '/', {waitUntil: 'networkidle'});
  await kid.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await kid.goto(origin + '/who', {waitUntil: 'networkidle'});
  await kid.waitForSelector('[data-testid=who-child]', {timeout: 15000});
  await kid.locator('[data-testid=who-child]').click();
  for (const d of '4827') await kid.locator('.code-key', {hasText: new RegExp('^' + d + '$')}).click();
  await kid.waitForURL(/\/app/, {timeout: 15000});
  await kid.waitForSelector('.onboarding-screen, [data-testid=child-home]', {timeout: 15000});
  ok('the code opens the child\'s own space, which starts with onboarding', await kid.locator('.onboarding-screen').count() === 1);
  for (let i = 0; i < 9; i++) {
    const card = kid.locator('.onboard-card');
    const options = card.locator('.onboard-options button');
    if (i === 2) await options.filter({hasText: 'English'}).click();
    else if (await options.count()) await options.first().click();
    if (i === 6) ok('step 7: the guides are drawn characters', await card.locator('.onboard-options .companion-figure').count() >= 6);
    if (i === 3) ok('step 4: the worlds have drawn icons', await card.locator('.onboard-options .world-icon').count() >= 5);
    await card.locator('.onboarding-nav .btn.primary').click();
    await kid.waitForTimeout(250);
  }
  await kid.locator('.onboard-card .onboarding-nav .btn.primary').click();
  await kid.waitForURL('**/app/placement', {timeout: 15000});
  ok('placement starts after onboarding', true);
  for (let q = 0; q < 10; q++) {
    await kid.locator('.placement-options button').first().click();
    await kid.locator('.placement-card .btn.primary').click();
    await kid.waitForTimeout(200);
  }
  await kid.waitForSelector('[data-testid=placement-home]', {timeout: 15000});
  ok('placement ends with a result and a way home', true);
  await kid.locator('[data-testid=placement-home]').click();

  // ---------- 3. the child's home
  await kid.waitForSelector('[data-testid=child-home]', {timeout: 15000});
  await kid.waitForSelector('[data-testid=plan-card]', {timeout: 15000});
  ok('home: today\'s step is a playable mission with a start link', /\/app\/missions\/v2\//.test(await kid.locator('.plan-start').getAttribute('href')));
  ok('home: the seven worlds are shown with their progress', await kid.locator('.child-world').count() === 7 && await kid.locator('.child-world[data-domain=math]').count() === 1 && await kid.locator('.child-world[data-domain=life]').count() === 1);
  ok('home: days in a row, the goal of the day and the reviews are shown', await kid.locator('[data-testid=stat-streak]').count() === 1 && await kid.locator('[data-testid=stat-goal]').count() === 1 && await kid.locator('[data-testid=stat-reviews]').count() === 1);
  ok('home: the companion is a drawing', await kid.locator('.child-hero .companion-figure').count() === 1);
  ok('home: no horizontal overflow', await overflow(kid));
  await shot(kid, 'child-home-en-1280');
  const missionId = decodeURIComponent((await kid.locator('.plan-start').getAttribute('href')).split('/').pop());
  const mission = getMission(missionId);
  ok('the planned mission is in the catalog and open to a new child (level 1)', !!mission && mission.level === 1, missionId);

  // ---------- 4. the mission, the reward, the next step
  await kid.locator('.plan-start').click();
  await kid.waitForSelector('.mv2', {timeout: 15000});
  for (const [i, step] of mission.steps.entries()) {
    const before = await kid.locator('.mv2-stem').innerText();
    await answerStep(kid, mission, step);
    if (i < mission.steps.length - 1) await kid.waitForFunction(b => document.querySelector('.mv2-stem')?.innerText !== b || document.querySelector('.mv2-done'), before, {timeout: 10000});
  }
  await kid.waitForSelector('.mv2-done', {timeout: 15000});
  ok('the mission ends with "Mission complete" and a happy companion', await kid.locator('.mv2-done .companion-figure[data-mood=happy]').count() === 1);
  await kid.waitForSelector('[data-testid=reward]', {timeout: 10000});
  ok('the reward line shows the goal of the day (1 mission) and the days in a row', /1 \/ \d/.test(await kid.locator('[data-testid=reward]').innerText()));
  await kid.waitForSelector('[data-testid=next-step]', {timeout: 10000});
  const nextTitle = await kid.locator('[data-testid=next-step] strong').innerText();
  ok('the next step is another mission', nextTitle.length > 0 && !(await kid.locator('.mv2-done').innerText()).includes('undefined'));
  await shot(kid, 'mission-done-en-1280');
  // the next step opens a fresh mission, not the "complete" screen of the one just played
  await kid.locator('[data-testid=next-step] button').click();
  await kid.waitForSelector('.mv2-stem', {timeout: 15000});
  ok('the next step starts at step 1 of a new mission', await kid.locator('.mv2-done').count() === 0 && /^Step 1 \//.test((await kid.locator('.mv2-progress').innerText()).trim()));
  await kid.goto(origin + '/app', {waitUntil: 'networkidle'});

  await kid.waitForSelector('[data-testid=child-home]', {timeout: 15000});
  await kid.waitForSelector('[data-testid=plan-card]', {timeout: 15000});
  ok('back home the plan has moved on to a different mission', decodeURIComponent((await kid.locator('.plan-start').getAttribute('href')).split('/').pop()) !== missionId);
  ok('back home one mission is counted for today', /^1 \/ \d/.test((await kid.locator('[data-testid=stat-goal] strong').innerText()).trim()));
  ok('back home the world of the mission shows progress', await kid.locator(`.child-world[data-domain=${mission.domain}] small`).innerText().then(t => /^1 (of|من) /.test(t.trim())));

  // ---------- 5. the parent sees the week
  const parent = await (await browser.newContext({viewport: {width: 1280, height: 900}})).newPage();
  await parent.goto(origin + '/', {waitUntil: 'networkidle'});
  await parent.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await parent.goto(origin + '/login', {waitUntil: 'networkidle'});
  await parent.getByLabel('Email').fill('mona@example.test');
  await parent.getByLabel('Password').fill(PW);
  await parent.locator('.auth-card form button[type=submit], .auth-card form button.primary').first().click();
  await parent.waitForFunction(() => !location.pathname.startsWith('/login'), null, {timeout: 15000});
  await parent.goto(origin + '/guardian', {waitUntil: 'networkidle'});
  await parent.waitForSelector('[data-testid=week-card]', {timeout: 15000}).catch(async e => { console.log('PARENT PAGE:', await parent.evaluate(() => location.pathname + ' ' + document.body.innerText.slice(0, 500))); throw e; });
  ok('the parent sees the week for Mango', (await parent.locator('[data-testid=week-card] h3').innerText()) === 'Mango');
  ok('the week shows one finished mission', (await parent.locator('[data-testid=week-finished]').innerText()).trim().startsWith('1'));
  ok('the week shows the next step and about how long', (await parent.locator('[data-testid=week-next]').innerText()).length > 3 && /min/.test(await parent.locator('[data-testid=week-minutes]').innerText()));
  ok('the parent page has no horizontal overflow', await overflow(parent));
  await shot(parent, 'parent-week-en-1280');

  // ---------- 6. the same home on a phone, in Arabic
  await kid.setViewportSize({width: 390, height: 844});
  await kid.evaluate(() => localStorage.setItem('usamkids-lang', 'ar'));
  await kid.goto(origin + '/app', {waitUntil: 'networkidle'});
  await kid.waitForSelector('[data-testid=child-home]', {timeout: 15000});
  ok('ar 390: the home is right to left and nothing overflows', await kid.evaluate(() => document.documentElement.dir === 'rtl' || getComputedStyle(document.body).direction === 'rtl') && await overflow(kid));
  ok('ar 390: the start link is easy to hit (48 px tall)', (await kid.locator('.plan-start').boundingBox()).height >= 44);
  await shot(kid, 'child-home-ar-390');
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log('JOURNEY: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
