// T016 (P-63): real browser check of the control center: 14 sections by role, Ctrl+K palette, keyboard path, the vault page
// (a saved value is never shown), AR/EN with RTL, 390px and 1280px.
import {randomBytes} from 'node:crypto';
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';

const PW = 'Admin-Password-Long-123';
const SECRET = 'sk-live-BrowserSecret998877';
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: PW, vaultKey: randomBytes(32)});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
  return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const hash = app.db.prepare("SELECT password_hash FROM users WHERE email='admin@example.test'").get().password_hash;
const staff = async role => {
  const email = 'staff-' + role.toLowerCase() + '@example.test';
  app.db.prepare('INSERT OR IGNORE INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('u-' + role, 'ADMIN', email, hash, role, new Date().toISOString());
  app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run('u-' + role, role, 'x', new Date().toISOString());
  return (await call('/api/auth/login', {method: 'POST', body: {email, password: PW}})).cookie;
};
const moderatorSession = async () => {
  app.db.prepare('INSERT OR IGNORE INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('u-mod', 'MODERATOR', 'mod-ui@example.test', hash, 'Mod', new Date().toISOString());
  return (await call('/api/auth/login', {method: 'POST', body: {email: 'mod-ui@example.test', password: PW}})).cookie;
};
const owner = await staff('OWNER'), adminRole = await staff('ADMIN'), lead = await staff('CONTENT_LEAD');

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
const open = async (cookie, {lang = 'en', width = 1280, reducedMotion = 'no-preference'} = {}) => {
  const ctx = await browser.newContext({viewport: {width, height: 900}, reducedMotion});
  await ctx.addCookies([{name: 'kids_session', value: cookie.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  const page = await ctx.newPage();
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(l => localStorage.setItem('usamkids-lang', l), lang);
  return {ctx, page};
};
try {
  // ---- the owner ----
  let {ctx, page} = await open(owner);
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.admin-control .ctl-nav', {timeout: 15000});
  ok('the sidebar lists the 14 sections', await page.locator('.ctl-nav ol > li').count() === 14);
  ok('every section of the owner that has a page is a button, the others say what they wait for', await page.locator('.ctl-nav ol > li button.ctl-section').count() === 7 && (await page.locator('.ctl-nav .is-off small').first().innerText()).includes('soon P-64'));
  ok('the role is shown', (await page.locator('.ctl-main').innerText()).includes('OWNER'));
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[cmdk-input]', {timeout: 5000});
  ok('Ctrl+K opens the palette with the search box focused', await page.evaluate(() => document.activeElement?.hasAttribute('cmdk-input')));
  await page.keyboard.type('Providers');
  ok('the palette filters by name', await page.locator('[cmdk-item]').count() === 1 && (await page.locator('[cmdk-item]').innerText()).includes('Providers'));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.ctl-table', {timeout: 10000});
  ok('Enter opens the vault page', page.url().endsWith('/admin/control/secrets'));
  ok('the palette is closed after choosing', await page.locator('[cmdk-input]').count() === 0);
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[cmdk-input]');
  const insidePalette = () => page.evaluate(() => !!document.activeElement?.closest('.ctl-palette'));
  let trapped = true;
  for (let i = 0; i < 6; i++) { await page.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab'); trapped = trapped && await insidePalette(); }
  ok('Tab and Shift+Tab stay inside the open palette', trapped);
  await page.keyboard.press('Escape');
  ok('Escape closes the palette', await page.locator('[cmdk-input]').count() === 0);

  // the vault page: confirm identity, save a value, never see it again
  ok('saving is blocked until the identity is confirmed', await page.getByRole('button', {name: 'Save'}).isDisabled());
  await page.locator('input[type=password]').first().fill(PW);
  await page.getByRole('button', {name: 'Confirm'}).click();
  await page.waitForSelector('text=Identity confirmed', {timeout: 10000});
  await page.getByLabel('Name', {exact: true}).fill('api_key');
  await page.getByLabel('Value', {exact: true}).fill(SECRET);
  await page.getByRole('button', {name: 'Save'}).click();
  await page.waitForSelector('.ctl-table tbody tr td:has-text("api_key")', {timeout: 10000});
  const text = await page.locator('body').innerText();
  ok('the saved value shows its last 4 characters only', text.includes('…' + SECRET.slice(-4)) && !text.includes(SECRET) && !text.includes('BrowserSecret'));
  ok('the value box is empty after saving', await page.getByLabel('Value', {exact: true}).inputValue() === '');
  await page.reload({waitUntil: 'networkidle'});
  ok('after a reload the value is still not in the page or in the page source', !(await page.content()).includes('BrowserSecret998877'));
  ok('every table action has an accessible name with the secret name', await page.getByRole('button', {name: /Test connection ai api_key v1/}).count() === 1);
  await page.getByRole('button', {name: /Test connection ai api_key v1/}).click();
  await page.waitForSelector('text=no test for this provider', {timeout: 10000});
  ok('a provider without a test says so', await page.locator('text=no test for this provider').count() === 1);
  ok('no horizontal overflow at 1280', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await ctx.close();

  // ---- the keyboard only path and reduced motion ----
  ({ctx, page} = await open(owner, {reducedMotion: 'reduce'}));
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-nav');
  await page.locator('.ctl-search').focus();
  await page.keyboard.press('Tab');
  ok('Tab moves from the search button to the first section', await page.evaluate(() => document.activeElement?.classList.contains('ctl-section')));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  ok('Enter on a section goes to its page', page.url().endsWith('/admin'));
  await ctx.close();

  // ---- ADMIN: no vault, no prices ----
  ({ctx, page} = await open(adminRole));
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-nav');
  ok('ADMIN: the providers and plans sections are not available for this role', (await page.locator('.ctl-nav li', {hasText: 'Providers and keys'}).innerText()).includes('not for your role') && (await page.locator('.ctl-nav li', {hasText: 'Plans and prices'}).innerText()).includes('not for your role'));
  await page.goto(base + '/admin/control/secrets', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-main');
  await page.waitForTimeout(500);
  ok('ADMIN: opening the vault page directly shows a refusal and no table rows', (await page.locator('.ctl-main [role=alert]').first().innerText()).length > 0 && await page.locator('.ctl-table tbody tr td:has-text("api_key")').count() === 0);
  await ctx.close();

  // ---- a moderator reaches the security page (own two-factor) and nothing else of the control center ----
  ({ctx, page} = await open(await moderatorSession()));
  await page.goto(base + '/admin/control/security', {waitUntil: 'networkidle'});
  await page.waitForSelector('text=My account security', {timeout: 15000});
  ok('MODERATOR: the security page opens and offers to start two-factor', await page.getByRole('button', {name: 'Start'}).count() === 1 && await page.getByLabel('Password').count() >= 1);
  await page.goto(base + '/admin/control/secrets', {waitUntil: 'networkidle'});
  ok('MODERATOR: the vault page is not available', await page.locator('.ctl-table').count() === 0);
  await ctx.close();

  // ---- CONTENT_LEAD sees only content sections ----
  ({ctx, page} = await open(lead));
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-nav');
  ok('CONTENT_LEAD: only the content sections and the overview are open', await page.locator('.ctl-nav ol > li button.ctl-section').count() === 2);
  await ctx.close();

  // ---- Arabic, RTL, 390px ----
  ({ctx, page} = await open(owner, {lang: 'ar', width: 390}));
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-nav');
  ok('Arabic labels and right to left', (await page.locator('.ctl-nav ol > li').first().innerText()).includes('النظرة العامة') && await page.evaluate(() => getComputedStyle(document.querySelector('.admin-control')).direction === 'rtl'));
  ok('no horizontal overflow at 390', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await ctx.close();
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log(`ADMIN CONTROL: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
