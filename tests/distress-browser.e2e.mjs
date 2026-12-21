// GAP-T014 (O10): real browser check of the three places the distress screen shows: the calm message for the child (AR and EN, focus, keyboard),
// the notice on the guardian dashboard (type only, "I have read this"), and the urgent badge on the moderator desk. 390px and 1280px, no horizontal overflow.
import {randomBytes, randomUUID, createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';

const PW = 'Admin-Password-Long-123';
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: PW});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
  return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
const h = t => createHash('sha256').update(t).digest('hex');
const at = new Date().toISOString();
const gid = randomUUID(), lid = randomUUID(), lt = randomBytes(32).toString('base64url'), gt = randomBytes(32).toString('base64url');
app.db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,guardian_approved_at,created_at) VALUES(?,?,?,?,?,?,?)').run(gid, 'GUARDIAN', gid + '@example.test', 'x', 'Parent Name', at, at);
app.db.prepare('INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES(?,?,?,?,?,?)').run(lid, gid, 'Mango Kid', '10-12', 10, at);
app.db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(h(lt), gid, lid, Date.now() + 3600_000, at);
app.db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(h(gt), gid, null, Date.now() + 3600_000, at);
app.db.prepare("UPDATE feature_flags SET enabled=1 WHERE key='DISTRESS_SCREEN'").run();
const hash = app.db.prepare("SELECT password_hash FROM users WHERE email='admin@example.test'").get().password_hash;
app.db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('u-mod', 'MODERATOR', 'mod-d@example.test', hash, 'Mod', at);
const mod = (await call('/api/auth/login', {method: 'POST', body: {email: 'mod-d@example.test', password: PW}})).cookie;
// a real flagged write through the server: the companion
const sent = await call('/api/assist', {method: 'POST', cookie: 'kids_session=' + lt, body: {message: 'I feel so alone and I want to die', companionId: 'codey'}});
const flagged = app.db.prepare('SELECT count(*) AS n FROM reports WHERE urgent=1').get().n;

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
const open = async (token, {lang = 'en', width = 1280} = {}) => {
  const ctx = await browser.newContext({viewport: {width, height: 900}});
  await ctx.addCookies([{name: 'kids_session', value: token, url: base, httpOnly: true, sameSite: 'Lax'}]);
  const page = await ctx.newPage();
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(l => localStorage.setItem('usamkids-lang', l), lang);
  return {ctx, page};
};
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
try {
  ok('the server flagged the companion message and answered calmly', sent.status === 200 && sent.data.state === 'SUPPORT' && flagged === 1, {sent: sent.data, flagged});
  // ---- the child ----
  for (const [lang, title, width] of [['en', 'We are with you', 1280], ['ar', 'نحن معك', 390]]) {
    const {ctx, page} = await open(lt, {lang, width});
    await page.goto(base + '/app', {waitUntil: 'networkidle'});
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent('usam:support', {detail})), sent.data.support);
    await page.waitForSelector('[data-testid=support-dialog]', {timeout: 8000});
    const text = await page.locator('[data-testid=support-dialog]').innerText();
    ok('child (' + lang + '): the calm message and the helpline 16000 are shown', text.includes(title) && text.includes('16000'), text);
    ok('child (' + lang + '): the dialog is an alert dialog and the button has the focus', (await page.getAttribute('[data-testid=support-dialog]', 'role')) === 'alertdialog' && await page.evaluate(() => document.activeElement?.tagName === 'BUTTON' && !!document.activeElement.closest('[data-testid=support-dialog]')));
    ok('child (' + lang + '): the message names no fault and no punishment', !/wrong|punish|fault|خطأ|عقاب/i.test(text), text);
    ok('child (' + lang + '): no horizontal overflow at ' + width, await overflow(page));
    ok('child (' + lang + '): it is a modal: aria-modal, the page behind is inert, the text and number are described', (await page.getAttribute('[data-testid=support-dialog]', 'aria-modal')) === 'true' && await page.evaluate(() => document.querySelector('.site-shell')?.hasAttribute('inert') && /support-text/.test(document.querySelector('[data-testid=support-dialog]').getAttribute('aria-describedby')) && /support-line/.test(document.querySelector('[data-testid=support-dialog]').getAttribute('aria-describedby'))));
    await page.keyboard.press('Tab');
    ok('child (' + lang + '): Tab keeps the focus inside the dialog', await page.evaluate(() => !!document.activeElement.closest('[data-testid=support-dialog]')));
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent('usam:support', {detail})), sent.data.support);
    ok('child (' + lang + '): a second event does not stack a second dialog', await page.locator('[data-testid=support-dialog]').count() === 1);
    ok('child (' + lang + '): the number is a call link', (await page.locator('[data-testid=support-dialog] a[href="tel:16000"]').count()) === 1);
    await page.setViewportSize({width: 390, height: 500});
    ok('child (' + lang + '): the button is reachable at 390x500', await page.evaluate(() => { const b = document.querySelector('[data-testid=support-dialog] button').getBoundingClientRect(); return b.bottom <= window.innerHeight + 1 || document.querySelector('.support-dialog-box').scrollHeight > document.querySelector('.support-dialog-box').clientHeight; }));
    await page.setViewportSize({width, height: 900});
    await page.keyboard.press('Escape');
    ok('child (' + lang + '): Escape closes it, the page is no longer inert', await page.locator('[data-testid=support-dialog]').count() === 0 && await page.evaluate(() => !document.querySelector('.site-shell')?.hasAttribute('inert')));
    // focus goes back to where it was
    await page.evaluate(() => { const el = document.querySelector('.site-shell button, .site-shell a'); if (el) { el.setAttribute('data-return', '1'); el.focus(); } });
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent('usam:support', {detail})), sent.data.support);
    await page.waitForSelector('[data-testid=support-dialog]', {timeout: 8000});
    await page.keyboard.press('Enter');
    ok('child (' + lang + '): Enter closes it and the focus returns to where it was', await page.locator('[data-testid=support-dialog]').count() === 0 && await page.evaluate(() => document.activeElement?.getAttribute('data-return') === '1'));
    await ctx.close();
  }
  // ---- the guardian ----
  {
    const {ctx, page} = await open(gt, {lang: 'en', width: 390});
    await page.goto(base + '/guardian', {waitUntil: 'networkidle'});
    const child = page.getByText('Mango Kid').first();
    await child.waitFor({timeout: 10000});
    await child.click();
    await page.waitForSelector('[data-testid=support-notice]', {timeout: 10000});
    const text = await page.locator('[data-testid=support-notice]').innerText();
    ok('guardian: the notice is shown with the helpline and says nothing about what was written', text.includes('calm talk') && text.includes('16000') && !/die|alone|suicid/i.test(text), text);
    ok('guardian: no horizontal overflow at 390', await overflow(page));
    await page.getByRole('button', {name: 'I have read this'}).click();
    await page.waitForFunction(() => !document.querySelector('[data-testid=support-notice]'), null, {timeout: 8000});
    ok('guardian: "I have read this" hides it and the server remembers', app.db.prepare('SELECT count(*) AS n FROM guardian_notices WHERE seen_at IS NULL').get().n === 0);
    await ctx.close();
  }
  // ---- the moderator ----
  {
    const {ctx, page} = await open(mod.split('=')[1], {lang: 'en', width: 1280});
    await page.goto(base + '/moderator', {waitUntil: 'networkidle'});
    await page.waitForSelector('[data-testid=urgent-tag]', {timeout: 10000});
    const row = await page.locator('.moderation-row').first().innerText();
    ok('moderator: the urgent report is first, marked URGENT, with the text', row.includes('URGENT') && row.includes('want to die'), row);
    ok('moderator: no horizontal overflow at 1280', await overflow(page));
    await page.locator('.moderation-row').first().click();
    await page.waitForSelector('[data-testid=urgent-tag]', {timeout: 8000});
    ok('moderator: the case page shows the urgent mark too', (await page.locator('.moderation-case h2').innerText()).includes('URGENT'));
    await ctx.close();
  }
  const source = readFileSync(new URL('../src/api.js', import.meta.url), 'utf8');
  ok('the api layer passes the calm message on as one event for every screen', source.includes("'usam:support'") && source.includes("data.support.kind==='support'"));
} finally {
  await browser.close();
  await new Promise(r => app.server.close(r));
  app.db.close();
}
console.log('DISTRESS SCREEN: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
