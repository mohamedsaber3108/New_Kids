// VP-3: plans and payment in a real browser, with a mock gateway (no network, no real money).
// /pricing (payments closed, then open), a parent pays on the "bank page" (intercepted) and comes back, a free child meets the lock and then plays level 2,
// the admin changes a price. English at 1280 px, Arabic at 390 px. Run with: node tests/billing-browser.e2e.mjs
import net from 'node:net';
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {loadMissionCatalog} from '../server/engines/activities/catalog.mjs';
import {ENV, PW, GPW, mockGateway} from './helpers/mock-mpgs.mjs';

loadMissionCatalog();
// the browser sends its own origin, so the public origin of the app must be the address the test really listens on
const port = await new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const ORIGIN = 'http://127.0.0.1:' + port;
const gw = mockGateway();
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: ORIGIN, adminEmail: 'admin@example.test', adminPassword: PW, fetchImpl: gw.fetchImpl, paymentsEnv: ENV, emailSender: async () => {}});
await new Promise(r => app.server.listen(port, '127.0.0.1', r));
const base = ORIGIN;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: ORIGIN} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
  return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
const flag = (key, on) => app.db.prepare('UPDATE feature_flags SET enabled=? WHERE key=?').run(on ? 1 : 0, key);
const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: PW}})).cookie;
await call('/api/auth/register', {method: 'POST', body: {email: 'pay@example.test', password: GPW, displayName: 'Parent'}});
{ const at = new Date().toISOString(); app.db.prepare('UPDATE users SET email_verified_at=?, guardian_approved_at=? WHERE email=?').run(at, at, 'pay@example.test'); }
const parentLogin = async () => (await call('/api/auth/login', {method: 'POST', body: {email: 'pay@example.test', password: GPW}})).cookie;
let parent = await parentLogin();
const learner = (await call('/api/guardians/learners', {method: 'POST', cookie: parent, body: {nickname: 'Pay Kid', ageYear: 8}})).data.id;
const kid = (await call('/api/guardians/learners/' + learner + '/enter', {method: 'POST', cookie: parent, body: {}})).cookie;
await call('/api/learner/preferences', {method: 'POST', cookie: kid, body: {language: 'en', interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}});
await call('/api/placement', {method: 'POST', cookie: kid, body: {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}});
parent = await parentLogin();
const val = c => c.split('=')[1];

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
const shots = process.env.SHOTS_DIR;
try {
  const context = await browser.newContext({viewport: {width: 1280, height: 900}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));

  // 1. payments closed: the prices are there, the paid plans say "coming soon", every family keeps access
  await page.goto(base + '/pricing', {waitUntil: 'networkidle'});
  await page.waitForSelector('.pricing-card', {timeout: 10000});
  const text = await page.locator('.pricing-cards').innerText();
  ok('pricing: three plans with the owner prices (199 and 299 a month)', await page.locator('.pricing-card').count() === 3 && /199/.test(text) && /299/.test(text) && /\b0\b/.test(text), text.slice(0, 200));
  await page.getByLabel('One year', {exact: true}).check();
  const yearly = await page.locator('.pricing-cards').innerText();
  ok('pricing: the year shows 1,990 and 2,990', /1,990/.test(yearly) && /2,990/.test(yearly), yearly.slice(0, 200));
  ok('pricing: a year says how many months it costs, from the table', /You pay for 10 months for a full year/.test(await page.locator('.pricing-cards').innerText()));
  ok('pricing: payments closed says so, paid plans say coming soon', /not open yet/.test(await page.locator('.pricing-open').innerText()) && await page.locator('.pricing-soon').count() === 2);
  ok('pricing: no one is charged by the page (no checkout link while closed)', await page.locator('a[href^="/guardian/payments"]').count() === 0);
  if (shots) await page.screenshot({path: shots + '/pricing-closed-en-1280.png'});

  // 2. payments open
  flag('PAYMENTS_ENABLED', true);
  await context.addCookies([{name: 'kids_session', value: val(parent), url: base, httpOnly: true, sameSite: 'Lax'}]);
  await page.goto(base + '/pricing', {waitUntil: 'networkidle'});
  await page.waitForSelector('.pricing-card', {timeout: 10000});
  ok('pricing (parent, open): "Choose this plan" links for the two paid plans', await page.locator('a[href^="/guardian/payments?plan="]').count() === 2);
  if (shots) await page.screenshot({path: shots + '/pricing-open-en-1280.png'});

  // 3. the child is stopped at level 2 with a calm lock, and level 1 plays
  const childCtx = await browser.newContext({viewport: {width: 390, height: 844}});
  await childCtx.addCookies([{name: 'kids_session', value: val(kid), url: base, httpOnly: true, sameSite: 'Lax'}]);
  const cp = await childCtx.newPage();
  await cp.goto(base + '/', {waitUntil: 'networkidle'});
  await cp.evaluate(() => localStorage.setItem('usamkids-lang', 'ar'));
  await cp.goto(base + '/app/missions/v2/life.L02.s1-learn-1', {waitUntil: 'networkidle'});
  await cp.waitForSelector('.mv2-lock', {timeout: 15000});
  ok('child: the lock is calm, Arabic, and asks for a parent', /[\u0600-\u06FF]/.test(await cp.locator('.mv2-lock').innerText()) && !/خطأ|فشل/.test(await cp.locator('.mv2-lock').innerText()));
  ok('child: the lock fits at 390 px', await cp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (shots) await cp.screenshot({path: shots + '/lock-child-ar-390.png'});
  await cp.goto(base + '/app/missions/v2/life.L01.s1-learn-1', {waitUntil: 'networkidle'});
  ok('child: level 1 still plays', await cp.waitForSelector('.mv2-stem', {timeout: 15000}).then(() => true).catch(() => false));

  // 3b. a child on /pricing sees no price and no sign-up button
  await cp.goto(base + '/pricing', {waitUntil: 'networkidle'});
  await cp.waitForSelector('.pricing-page h1', {timeout: 10000});
  const childPricing = await cp.locator('.pricing-page').innerText();
  ok('child on /pricing: a calm "ask a parent", no price, no sign-up', /[\u0600-\u06FF]/.test(childPricing) && !/\d{3}/.test(childPricing) && await cp.locator('a[href="/signup"]').count() === 0, childPricing.slice(0, 200));

  // 4. the parent pays on the "bank page" and comes back
  await page.goto(base + '/guardian/payments?plan=CHILD&period=MONTH', {waitUntil: 'networkidle'});
  await page.waitForSelector('.pay-buy', {timeout: 10000});
  ok('payments: the 199 price and the bank-page note are shown', /199/.test(await page.locator('.pay-buy').innerText()) && /never see or keep your card/.test(await page.locator('.pay-buy').innerText()));
  if (shots) await page.screenshot({path: shots + '/payments-buy-en-1280.png'});
  let bankUrl = null;
  await page.route('https://test-gateway.example.com/**', route => { bankUrl = route.request().url(); return route.fulfill({status: 200, contentType: 'text/html', body: '<h1>Bank test page</h1>'}); });
  await page.getByRole('button', {name: 'Pay on the bank page'}).click();
  await page.waitForURL(/test-gateway\.example\.com/, {timeout: 15000});
  ok('payments: the parent is taken to the bank page by navigation', /^https:\/\/test-gateway\.example\.com\/checkout\/pay\/SESSION\d+/.test(bankUrl || ''), bankUrl);
  const order = app.db.prepare("SELECT * FROM orders WHERE status='CREATED'").get();
  await page.goto(base + '/guardian/payments', {waitUntil: 'networkidle'});
  await page.waitForSelector('.pay-wait', {timeout: 10000});
  ok('payments: a waiting payment is shown with "Check again", before a second payment', /do not pay again/.test(await page.locator('.pay-wait').innerText()) && await page.locator('.pay-wait a').count() === 1);
  await page.goto(base + '/guardian/payments/return?order=ORDnotreal', {waitUntil: 'networkidle'});
  await page.waitForFunction(() => /could not find this payment/.test(document.querySelector('.pay-result')?.innerText || ''), null, {timeout: 10000});
  ok('return with a bad order id: a calm answer at once, not a spinner', true);
  ok('payments: an order waits, nothing is granted yet', !!order && app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n === 0);
  await page.goto(base + '/guardian/payments/return?order=' + order.id, {waitUntil: 'networkidle'});
  await page.waitForSelector('.pay-result', {timeout: 10000});
  await page.waitForFunction(() => /not confirmed yet|received your payment/.test(document.querySelector('.pay-result')?.innerText || ''), null, {timeout: 20000});
  ok('return before the bank confirms: "not confirmed yet", a Check again button, no plan', /not confirmed yet/.test(await page.locator('.pay-result').innerText()) && await page.getByRole('button', {name: 'Check again'}).count() === 1 && app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n === 0);
  gw.pay(order.id);
  await page.goto(base + '/guardian/payments/return?order=' + order.id, {waitUntil: 'networkidle'});
  await page.waitForFunction(() => /received your payment/.test(document.querySelector('.pay-result')?.innerText || ''), null, {timeout: 20000});
  ok('return after the bank captured: the plan is open', app.db.prepare('SELECT COUNT(*) n FROM plan_grants').get().n === 1 && /Child/.test(await page.locator('.pay-now').innerText()));
  ok('the receipt row shows the order, 199 EGP and Paid', /199/.test(await page.locator('.pay-table').innerText()) && /Paid/.test(await page.locator('.pay-table').innerText()));
  ok('the focus is on the page heading after the result', await page.waitForFunction(() => document.activeElement?.tagName === 'H1', null, {timeout: 10000}).then(() => true, () => false));
  // the same when the bank answers before the page data: the page data is held back for two seconds, the focus must still end on the heading
  await page.route('**/api/guardian/billing', async route => { await new Promise(r => setTimeout(r, 2000)); await route.continue(); });
  await page.goto(base + '/guardian/payments/return?order=' + order.id, {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => /received your payment/.test(document.querySelector('.pay-result')?.innerText || ''), null, {timeout: 20000});
  ok('the focus is on the heading also when the bank answers before the page data', await page.waitForFunction(() => document.activeElement?.tagName === 'H1', null, {timeout: 10000}).then(() => true, () => false));
  await page.unroute('**/api/guardian/billing');
  if (shots) await page.screenshot({path: shots + '/payments-paid-en-1280.png'});

  // 5. the child now plays level 2
  await cp.goto(base + '/app/missions/v2/life.L02.s1-learn-1', {waitUntil: 'networkidle'});
  ok('child: level 2 plays after the payment', await cp.waitForSelector('.mv2-stem', {timeout: 15000}).then(() => true).catch(() => false));

  // 6. the admin changes a price in the plans table
  // a price change always needs a fresh step-up (password); the test confirms it first, as the owner does on the control center home page
  await call('/api/admin/security/step-up', {method: 'POST', cookie: admin, body: {password: PW}});
  const adminCtx = await browser.newContext({viewport: {width: 1280, height: 900}});
  await adminCtx.addCookies([{name: 'kids_session', value: val(admin), url: base, httpOnly: true, sameSite: 'Lax'}]);
  const ap = await adminCtx.newPage();
  await ap.goto(base + '/', {waitUntil: 'networkidle'});
  await ap.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await ap.goto(base + '/admin/control/plans', {waitUntil: 'networkidle'});
  await ap.waitForSelector('form[aria-label="Child"]', {timeout: 15000});
  const form = ap.locator('form[aria-label="Child"]');
  await form.getByLabel('Monthly price (EGP)').fill('249');
  await form.getByRole('button', {name: 'Save'}).click();
  await ap.waitForFunction(() => /Saved/.test(document.body.innerText), null, {timeout: 10000});
  ok('admin: the new monthly price is in the table (24,900 piasters)', app.db.prepare("SELECT price_month_minor p FROM plans WHERE id='CHILD'").get().p === 24900);
  ok('admin: the Free plan cannot be given a price (fields are disabled)', await ap.locator('form[aria-label="Free"] input[disabled]').count() >= 2);
  if (shots) await ap.screenshot({path: shots + '/admin-plans-en-1280.png'});

  // 7. Arabic at 390 px: pricing fits, right to left
  const ar = await browser.newContext({viewport: {width: 390, height: 844}});
  const arp = await ar.newPage();
  await arp.goto(base + '/', {waitUntil: 'networkidle'});
  await arp.evaluate(() => localStorage.setItem('usamkids-lang', 'ar'));
  await arp.goto(base + '/pricing', {waitUntil: 'networkidle'});
  await arp.waitForSelector('.pricing-card', {timeout: 10000});
  ok('ar 390: pricing is right to left, in Arabic, and fits', await arp.evaluate(() => getComputedStyle(document.querySelector('.pricing-page')).direction === 'rtl' && /[\u0600-\u06FF]/.test(document.querySelector('.pricing-page h1').innerText) && document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (shots) await arp.screenshot({path: shots + '/pricing-ar-390.png', fullPage: true});
  // keyboard: the period choice can be changed with the arrow keys
  await arp.locator('input[name=period]').first().focus();
  await arp.keyboard.press('ArrowDown');
  ok('keyboard: arrow keys change the period', await arp.evaluate(() => document.querySelectorAll('input[name=period]')[1].checked));
  ok('no uncaught page errors', errors.length === 0, errors);
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log('BILLING: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
