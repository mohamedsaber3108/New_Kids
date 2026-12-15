// UI-03 acceptance checks for the header, footer and skip link, in a real browser.
//   npm run build && node scripts/ui-gate/chrome-check.mjs
import {chromium} from 'playwright';
import {serveDist} from './serve.mjs';

const {server, base} = await serveDist();
const browser = await chromium.launch({args: process.env.CI ? ['--no-sandbox'] : []});
let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; console.log((ok ? '  PASS ' : '  FAIL ') + name + (ok ? '' : ' -> ' + detail)); };

async function open(width, lang, path = '/') {
  const context = await browser.newContext({viewport: {width, height: 800}});
  await context.addInitScript(l => localStorage.setItem('usamkids-lang', l), lang);
  const page = await context.newPage();
  await page.goto(base + path, {waitUntil: 'networkidle'});
  await page.waitForTimeout(300);
  return {context, page};
}

for (const lang of ['ar', 'en']) {
  for (const path of ['/', '/faq', '/worlds']) {
    const {context, page} = await open(1280, lang, path);
    const tag = `${lang} ${path}`;
    const links = await page.$$eval('header a[href], footer a[href]', els => els.length);
    check(`${tag}: header and footer have at least 8 links (got ${links})`, links >= 8, links);
    const buttons = await page.$$eval('header button, footer button', els => els.map(b => b.className.split(' ')[0] || b.getAttribute('aria-label')));
    check(`${tag}: header and footer buttons are only real actions (language, theme, menu): ${buttons.join(',')}`, buttons.every(b => /language-toggle|icon-button/.test(b)), buttons.join(','));
    await context.close();
  }
}

// ctrl+click opens a new tab on a header link and on a footer link
{
  const {context, page} = await open(1280, 'en');
  for (const sel of ['header .desktop-nav a', 'footer a[href^="/"]']) {
    const href = await page.$eval(sel, a => a.getAttribute('href'));
    const [tab] = await Promise.all([context.waitForEvent('page', {timeout: 5000}).catch(() => null), page.click(sel, {modifiers: ['Control']})]);
    if (tab) await tab.waitForURL(u => new URL(u).pathname === href, {timeout: 10000}).catch(() => {});
    check(`ctrl+click on ${sel} opens a new tab at ${href}`, !!tab && new URL(tab.url()).pathname === href, tab ? tab.url() : 'no tab');
    check(`ctrl+click leaves this tab where it was`, new URL(page.url()).pathname === '/');
    if (tab) await tab.close();
  }
  // a plain click stays in the app (no page reload)
  await page.evaluate(() => { window.__marker = 1; });
  await page.click('header .desktop-nav a');
  check('plain click navigates inside the app without a reload', await page.evaluate(() => window.__marker === 1 && location.pathname !== '/'));
  await context.close();
}

// skip link
for (const lang of ['ar', 'en']) {
  const {context, page} = await open(1280, lang);
  await page.keyboard.press('Tab');
  const first = await page.evaluate(() => document.activeElement?.className);
  check(`${lang}: the skip link is the first Tab stop`, first === 'skip-link', first);
  const box = await page.$eval('.skip-link', e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
  check(`${lang}: the skip link is visible when focused`, box);
  await page.keyboard.press('Enter');
  const focus = await page.evaluate(() => document.activeElement?.id);
  check(`${lang}: Enter on the skip link moves focus to main`, focus === 'main', focus);
  await context.close();
}

// targets at 375 and the mobile menu
for (const lang of ['ar', 'en']) {
  const {context, page} = await open(375, lang);
  const toggle = page.locator('.mobile-menu');
  check(`${lang} 375: the menu button starts closed (aria-expanded=false)`, (await toggle.getAttribute('aria-expanded')) === 'false');
  await toggle.click();
  check(`${lang} 375: opening sets aria-expanded=true`, (await toggle.getAttribute('aria-expanded')) === 'true');
  const small = await page.$$eval('header a, header button, footer a, footer button', els => els.filter(e => e.offsetParent !== null).map(e => { const r = e.getBoundingClientRect(); return {t: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height)}; }).filter(x => x.w < 44 || x.h < 44));
  check(`${lang} 375: every header and footer target is at least 44 x 44 (small: ${JSON.stringify(small)})`, small.length === 0, JSON.stringify(small));
  check(`${lang} 375: opening the menu moves focus into it`, await page.evaluate(() => !!document.activeElement?.closest('#site-nav')));
  // trap: 30 Tabs never leave the header while the menu is open, in both directions
  let leftTab = false, leftShift = false;
  for (let i = 0; i < 30; i++) { await page.keyboard.press('Tab'); if (!(await page.evaluate(() => !!document.activeElement?.closest('.site-header')))) leftTab = true; }
  for (let i = 0; i < 30; i++) { await page.keyboard.press('Shift+Tab'); if (!(await page.evaluate(() => !!document.activeElement?.closest('.site-header')))) leftShift = true; }
  check(`${lang} 375: Tab and Shift+Tab stay inside the open menu and header`, !leftTab && !leftShift, JSON.stringify({leftTab, leftShift}));
  const rows = await page.$$eval('#site-nav a', els => Math.min(...els.map(e => e.getBoundingClientRect().height)));
  check(`${lang} 375: menu rows are at least 56 px (got ${Math.round(rows)})`, rows >= 56, rows);
  if (process.env.CHROME_SHOTS) await page.screenshot({path: `${process.env.CHROME_SHOTS}/chrome_${lang}_375_menu.png`});
  await page.focus('#site-nav a');
  await page.keyboard.press('Escape');
  check(`${lang} 375: Escape closes the menu`, (await toggle.getAttribute('aria-expanded')) === 'false');
  check(`${lang} 375: focus returns to the menu button`, await page.evaluate(() => document.activeElement?.classList.contains('mobile-menu')));
  const dir = await page.evaluate(() => ({dir: document.documentElement.dir, over: document.documentElement.scrollWidth > innerWidth + 1}));
  check(`${lang} 375: page direction is ${lang === 'ar' ? 'rtl' : 'ltr'} and nothing scrolls sideways`, dir.dir === (lang === 'ar' ? 'rtl' : 'ltr') && !dir.over, JSON.stringify(dir));
  await context.close();
}

// the header call to action: outline (not a second primary) on the landing page
{
  const {context, page} = await open(1280, 'en');
  const cta = await page.$eval('.header-actions a.btn', a => a.className);
  check(`the header call to action is outline on / (got "${cta}")`, /\boutline\b/.test(cta) && !/\bprimary\b/.test(cta), cta);
  await context.close();
}

await browser.close();
server.close();
console.log(`CHROME CHECK: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
