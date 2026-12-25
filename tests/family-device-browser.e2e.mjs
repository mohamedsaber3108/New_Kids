// VP-1 in a real browser: a parent signs up and verifies the email (no staff step), adds a child, sets the family device and a code; then, signed out, the child
// opens "Who is learning?", types a wrong code and the right one and lands in their own space; and a wrong address shows a real not-found page with status 404.
// English at 1280 px for the parent, Arabic at 390 px for the child. Run with: node tests/family-device-browser.e2e.mjs
import net from 'node:net';
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';

const free = () => new Promise(res => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const {port} = s.address(); s.close(() => res(port)); }); });
const port = await free();
const origin = 'http://127.0.0.1:' + port;
const mails = [];
const PW = 'Guardian-Password-123';
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: origin, adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123', emailSender: async m => { mails.push(m); }});
await new Promise(r => app.server.listen(port, '127.0.0.1', r));
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const shot = (page, name) => process.env.SHOTS_DIR ? page.screenshot({path: process.env.SHOTS_DIR + '/' + name + '.png'}) : null;
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  const ctx = await browser.newContext({viewport: {width: 1280, height: 900}});
  const page = await ctx.newPage();
  await page.goto(origin + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));

  // ---- sign up: no staff step
  await page.goto(origin + '/signup', {waitUntil: 'networkidle'});
  ok('sign-up page: no English eyebrow and no "staff approval" promise', !/GUARDIAN SIGNUP/.test(await page.locator('.auth-card').innerText()) && !/staff approval/i.test(await page.locator('.auth-card').innerText()));
  await page.getByLabel('Guardian name').fill('Mona Parent');
  await page.getByLabel('Email').fill('mona@example.test');
  await page.getByLabel('Password').fill(PW);
  await page.locator('.auth-card form button[type=submit], .auth-card form button.primary').first().click();
  await page.waitForFunction(() => /We sent a link/.test(document.body.innerText), null, {timeout: 15000});
  ok('after sign-up the parent is told a link was sent', true);
  const mail = mails.find(m => m.to === 'mona@example.test' && m.verificationUrl);
  ok('a verification mail was sent', !!mail);
  await page.goto(mail.verificationUrl, {waitUntil: 'networkidle'});
  await page.getByRole('button', {name: 'Verify email'}).click();
  await page.waitForTimeout(500);
  ok('the email is verified and the parent is approved without staff (server state)', !!app.db.prepare("SELECT 1 FROM users WHERE email='mona@example.test' AND email_verified_at IS NOT NULL AND guardian_approved_at IS NOT NULL").get());

  // ---- add a child, set the device and the code
  await page.goto(origin + '/guardian', {waitUntil: 'networkidle'});
  await page.getByLabel(/Nickname/i).fill('Mango');
  await page.getByLabel('Child age in years').selectOption('10');
  await page.getByRole('button', {name: 'Create profile'}).click();
  await page.waitForFunction(() => document.body.innerText.includes('Family device'), null, {timeout: 15000});
  ok('after adding a child the family device panel shows', await page.locator('.family-device').count() === 1);
  ok('no consent fields while the flag is off', await page.locator('.consent-fields').count() === 0);
  await page.locator('.family-device input[type=password]').fill(PW);
  await page.getByRole('button', {name: 'Set up this device'}).click();
  await page.waitForFunction(() => /This device is ready/.test(document.body.innerText), null, {timeout: 10000});
  ok('the device is set up', !!app.db.prepare('SELECT 1 FROM family_devices').get());
  await page.locator('.family-device input[type=password]').fill(PW);
  await page.locator('.family-device .who-card').first().click();
  await page.locator('.family-code select').selectOption('pictures');
  ok('the parent sees which picture is which digit when choosing pictures', await page.locator('.picture-legend .legend-item').count() === 10);
  await page.locator('.family-code select').selectOption('digits');
  await page.locator('.family-code input[inputmode=numeric]').fill('4827');
  await page.getByRole('button', {name: 'Save the code'}).click();
  await page.waitForFunction(() => /The code is saved/.test(document.body.innerText), null, {timeout: 10000});
  ok('the code is saved (as a hash)', !!app.db.prepare('SELECT 1 FROM learner_codes').get() && !JSON.stringify(app.db.prepare('SELECT * FROM learner_codes').all()).includes('4827'));
  ok('the parent page has no horizontal overflow', await overflow(page));
  await page.locator('.family-device').scrollIntoViewIfNeeded(); await shot(page, 'parent-family-device-en-1280');

  // ---- the parent signs out; the child comes in on the same device
  await page.evaluate(() => fetch('/api/auth/logout', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}'}));
  const kid = await ctx.newPage();
  await kid.setViewportSize({width: 390, height: 844});
  await kid.goto(origin + '/', {waitUntil: 'networkidle'});
  await kid.evaluate(() => localStorage.setItem('usamkids-lang', 'ar'));
  await kid.goto(origin + '/who', {waitUntil: 'networkidle'});
  await kid.waitForSelector('[data-testid=who-child]', {timeout: 15000});
  ok('ar 390: "من سيتعلّم الآن؟" and the child card', (await kid.locator('h1').innerText()).includes('من سيتعلّم الآن') && (await kid.locator('[data-testid=who-child]').innerText()).includes('Mango'));
  ok('ar 390: no horizontal overflow on the chooser', await overflow(kid));
  await shot(kid, 'who-ar-390');
  await kid.locator('[data-testid=who-child]').click();
  const press = async digits => { for (const d of digits) await kid.locator('.code-key', {hasText: new RegExp('^' + d + '$')}).click(); };
  ok('ar 390: the pad reads 1 2 3 from left to right, also in Arabic', await kid.evaluate(() => { const x = d => [...document.querySelectorAll('.code-key')].find(b => b.textContent.trim() === d).getBoundingClientRect().x; return x('1') < x('2') && x('2') < x('3'); }));
  ok('ar 390: the code pad has big keys (at least 48 px)', await kid.evaluate(() => [...document.querySelectorAll('.code-key')].every(b => b.getBoundingClientRect().width >= 48 && b.getBoundingClientRect().height >= 48)));
  await press('1357');
  await kid.waitForSelector('[data-testid=who-error]', {timeout: 8000});
  ok('ar 390: a wrong code gives a calm message and clears the dots', (await kid.locator('[data-testid=who-error]').innerText()).includes('الرمز غير صحيح') && await kid.locator('.code-dot.is-full').count() === 0);
  ok('ar 390: after a wrong code the focus is on a key of the pad, not lost', await kid.evaluate(() => document.activeElement?.classList.contains('code-key')));
  ok('ar 390: the dots are announced to a screen reader (a status line)', (await kid.locator('.code-pad [role=status]').innerText()).includes('4'));
  ok('ar 390: no horizontal overflow on the code pad', await overflow(kid));
  await shot(kid, 'code-pad-ar-390');
  // keyboard: Tab to a key and press Enter
  await kid.locator('.code-key', {hasText: /^4$/}).focus(); await kid.keyboard.press('Enter');
  ok('ar 390: a key works from the keyboard', await kid.locator('.code-dot.is-full').count() === 1);
  await kid.locator('.code-erase').click();
  await kid.keyboard.type('4827');   // a real keyboard works without tabbing to the keys
  await kid.waitForURL(/\/app/, {timeout: 15000});
  const me = await kid.evaluate(() => fetch('/api/auth/me').then(r => r.json()));
  ok('ar 390: the right code opens the child\'s own space', me.role === 'LEARNER' && me.authenticated === true, me);

  // ---- a wrong address
  const wrong = await ctx.newPage();
  const resp = await wrong.goto(origin + '/this-page-does-not-exist', {waitUntil: 'networkidle'});
  ok('a wrong address answers 404', resp.status() === 404, resp.status());
  await wrong.waitForSelector('[data-testid=not-found]', {timeout: 8000});
  ok('and shows a real not-found page with ways back', /does not exist|غير موجودة/.test(await wrong.locator('[data-testid=not-found] h1').innerText()) && await wrong.locator('[data-testid=not-found] button').count() >= 3);
  await shot(wrong, 'not-found-en-1280');
  const recover = await ctx.newPage();
  await recover.goto(origin + '/forgot', {waitUntil: 'networkidle'});
  ok('/forgot opens the forgot-password page', (await recover.locator('h1').first().innerText()).length > 0 && !(await recover.locator('[data-testid=not-found]').count()));
} finally {
  await browser.close();
  await new Promise(r => app.server.close(r));
  app.db.close();
}
console.log('FAMILY DEVICE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
