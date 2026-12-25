// VP-4: the one logo, the heading face, illustrated world icons, and no English eyebrow or internal note on a public page.
// Arabic at 390 px and English at 1280 px. Run with: node tests/brand-browser.e2e.mjs
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {INTERNAL_NOTES} from '../scripts/ui-gate/copy-lint.mjs';

const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const shots = process.env.SHOTS_DIR;
const PUBLIC = ['/', '/worlds', '/how-it-works', '/characters', '/parents', '/safety', '/faq', '/privacy', '/terms', '/cookies', '/help', '/pricing', '/login', '/signup', '/curriculum', '/try'];
const NOTES = new RegExp(INTERNAL_NOTES.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');

// the files a browser asks for
for (const [path, type] of [['/favicon.svg', 'image/svg+xml'], ['/apple-touch-icon.png', 'image/png'], ['/brand/icon-192.png', 'image/png'], ['/brand/icon-512.png', 'image/png'], ['/brand/icon-maskable-512.png', 'image/png'], ['/brand/usam-kids-symbol.svg', 'image/svg+xml'], ['/site.webmanifest', 'application/manifest+json']]) {
  const r = await fetch(base + path);
  ok(path + ' is served as ' + type, r.status === 200 && (r.headers.get('content-type') || '').startsWith(type), [r.status, r.headers.get('content-type')]);
}
const manifest = JSON.parse(await (await fetch(base + '/site.webmanifest')).text());
ok('the manifest names the app and its icons', manifest.short_name === 'USAM Kids' && manifest.icons.length === 3 && manifest.icons.some(i => i.purpose === 'maskable'));
const head = await (await fetch(base + '/')).text();
ok('the page links the favicon, the touch icon and the manifest', /rel="icon"[^>]*favicon\.svg/.test(head) && /apple-touch-icon\.png/.test(head) && /site\.webmanifest/.test(head));
const symbolSvg = readFileSync(new URL('../public/brand/usam-kids-symbol.svg', import.meta.url), 'utf8');
ok('the symbol is a single self-contained SVG with a title (no text to outline, no external file)', /<title>USAM Kids<\/title>/.test(symbolSvg) && !/<image|href=/.test(symbolSvg) && symbolSvg.length < 2000);

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  for (const [lang, width, height] of [['ar', 390, 844], ['en', 1280, 900]]) {
    const ctx = await browser.newContext({viewport: {width, height}});
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
    await page.goto(base + '/', {waitUntil: 'networkidle'});
    await page.evaluate(l => localStorage.setItem('usamkids-lang', l), lang);
    await page.goto(base + '/', {waitUntil: 'networkidle'});
    await page.waitForSelector('.site-header .mark', {timeout: 10000});
    const header = await page.locator('.site-header .mark').innerText();
    ok(`[${lang}] header: the new symbol and the wordmark in ${lang === 'ar' ? 'Arabic' : 'English'}`, await page.locator('.site-header .mark svg.kids-symbol').count() === 1 && (lang === 'ar' ? /يوسام\s+كيدز/.test(header) : /USAM\s+Kids/.test(header)), header);
    ok(`[${lang}] header: the old PNG is not in the header`, await page.locator('.site-header img.usam-logo').count() === 0);
    ok(`[${lang}] the page has no horizontal overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    if (shots) await page.screenshot({path: `${shots}/header-${lang}-${width}.png`, clip: {x: 0, y: 0, width, height: 96}});
    const face = await page.evaluate(async () => { await document.fonts.ready; return {h: getComputedStyle(document.querySelector('h1')).fontFamily, loaded: document.fonts.check("700 20px 'Baloo Bhaijaan 2'", 'يوسام') && document.fonts.check("700 20px 'Baloo Bhaijaan 2'", 'USAM')}; });
    ok(`[${lang}] headings use Baloo Bhaijaan 2 and it is loaded for Arabic and Latin`, /Baloo Bhaijaan 2/.test(face.h) && face.loaded, face);
    const foot = await page.locator('.footer').innerText();
    await page.locator('.footer').scrollIntoViewIfNeeded();
    ok(`[${lang}] footer: the official USAM logo stays as the parent brand, and it loads`, await page.locator('.footer a.by-usam img.usam-logo').count() === 1 && await page.$eval('.footer a.by-usam img.usam-logo', i => new Promise(r => { if (i.complete) r(i.naturalWidth > 0); else i.onload = () => r(i.naturalWidth > 0); })));
    void foot;

    // every public page: eyebrows are in the page language, and no internal note is shown
    const bad = [];
    for (const path of PUBLIC) {
      await page.goto(base + path, {waitUntil: 'networkidle'});
      await page.waitForSelector('main, .auth-wrap, .site-shell', {timeout: 10000});
      const info = await page.evaluate(() => ({
        kickers: [...document.querySelectorAll('.kicker, .eyebrow')].map(e => e.innerText.trim()),
        text: document.body.innerText,
      }));
      if (lang === 'ar') for (const k of info.kickers) if (/[A-Za-z]{3,}/.test(k.replace(/USAM|Kids|AI/gi, ''))) bad.push(path + ' kicker: ' + k);
      if (NOTES.test(info.text)) bad.push(path + ' note: ' + (info.text.match(NOTES) || [''])[0]);
    }
    ok(`[${lang}] ${PUBLIC.length} public pages: no English-only eyebrow on Arabic pages, no internal note`, bad.length === 0, bad);

    // world icons are drawings, not text characters
    await page.goto(base + '/worlds', {waitUntil: 'networkidle'});
    await page.waitForSelector('.public-feature-grid .world-icon', {timeout: 10000});
    ok(`[${lang}] /worlds: each world has an SVG icon, no text character`, await page.locator('.public-feature-grid .world-icon svg').count() >= 7 && !/[✳✿◈]|\bAa\b/.test(await page.locator('.public-feature-grid').innerText()));
    if (shots) await page.screenshot({path: `${shots}/worlds-${lang}-${width}.png`, fullPage: false});
    await page.goto(base + '/try', {waitUntil: 'networkidle'});
    await page.waitForSelector('.trial-world', {timeout: 10000});
    ok(`[${lang}] /try: seven worlds, each with an icon`, await page.locator('.trial-world .world-icon svg').count() === 7);
    if (shots) await page.screenshot({path: `${shots}/try-${lang}-${width}.png`, fullPage: false});
    // contrast: the white drawing on each world colour, and the wordmark on the dark theme
    const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a2, b2) => { const [x, y] = [lum(a2), lum(b2)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    await page.goto(base + '/try', {waitUntil: 'networkidle'});
    await page.waitForSelector('.trial-world .world-icon', {timeout: 10000});
    const bgs = await page.$$eval('.trial-world .world-icon', els => els.map(e => getComputedStyle(e).backgroundColor));
    ok(`[${lang}] the seven world icons: white on the world colour is at least 4.5:1`, bgs.length === 7 && bgs.every(c => ratio('rgb(255,255,255)', c) >= 4.5), bgs.map(c => [c, ratio('rgb(255,255,255)', c).toFixed(2)]));
    await page.getByRole('button', {name: /Toggle theme|تبديل المظهر/}).first().click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, {timeout: 5000}).catch(() => {});
    const dark = await page.evaluate(() => ({theme: document.documentElement.dataset.theme, word: getComputedStyle(document.querySelector('.site-header .mark-word b')).color, kids: getComputedStyle(document.querySelector('.site-header .mark-kids')).color, bg: getComputedStyle(document.querySelector('.site-header')).backgroundColor}));
    ok(`[${lang}] dark theme: the wordmark and the orange word are readable on the header (4.5:1)`, dark.theme === 'dark' && ratio(dark.word, dark.bg) >= 4.5 && ratio(dark.kids, dark.bg) >= 4.5, dark.theme === 'dark' ? [dark, ratio(dark.word, dark.bg).toFixed(2), ratio(dark.kids, dark.bg).toFixed(2)] : dark);
    if (shots) await page.screenshot({path: `${shots}/header-dark-${lang}-${width}.png`, clip: {x: 0, y: 0, width, height: 96}});
    ok(`[${lang}] no uncaught page errors`, errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log('BRAND: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
