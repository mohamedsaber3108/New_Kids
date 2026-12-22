// VP-5: the landing page. Seven drawn world cards that start a free trial, the plans, a gentle one-time reveal while scrolling (off for reduced motion),
// one primary action in the first screen, no overflow. Arabic at 390 px and English at 1280 px. Run with: node tests/landing-browser.e2e.mjs
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';

const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const shots = process.env.SHOTS_DIR;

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
    await page.waitForSelector('.landing-hero, .landing', {timeout: 10000});

    ok(`[${lang}] one primary action in the first screen, a link to /signup`, await page.$$eval('[data-variant="primary"]', els => els.length === 1 && els[0].getAttribute('href') === '/signup'));
    // before scrolling, the blocks below the fold are prepared to appear; the ones on screen are not touched
    const before = await page.$$eval('.reveal-pending', els => els.length);
    ok(`[${lang}] blocks below the first screen wait to appear (${before})`, before > 0);
    await page.locator('#worlds-title').scrollIntoViewIfNeeded();
    const onScreenPending = () => page.$$eval('.world-card--try', els => els.filter(e => { const r = e.getBoundingClientRect(); return r.top < innerHeight * 0.9 && r.bottom > 0 && e.classList.contains('reveal-pending'); }).length);
    await page.waitForFunction(() => [...document.querySelectorAll('.world-card--try')].every(e => { const r = e.getBoundingClientRect(); return !(r.top < innerHeight * 0.9 && r.bottom > 0) || !e.classList.contains('reveal-pending'); }), null, {timeout: 8000}).catch(() => {});
    ok(`[${lang}] scrolling to the worlds makes the cards on screen appear`, await onScreenPending() === 0);
    await page.locator('.world-card--try').last().scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelectorAll('.world-card--try.reveal-pending').length === 0, null, {timeout: 8000}).catch(() => {});
    ok(`[${lang}] after scrolling through, every card has appeared and stays`, await page.$$eval('.world-card--try.reveal-pending', els => els.length) === 0);
    const cards = await page.$$eval('.world-card--try a.world-card-link', els => els.map(e => ({href: e.getAttribute('href'), icon: !!e.querySelector('.world-icon svg'), text: e.innerText})));
    ok(`[${lang}] seven world cards, each a link to its free trial with a drawn icon`, cards.length === 7 && cards.map(c => c.href).join() === ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life'].map(d => '/try/' + d).join() && cards.every(c => c.icon), cards);
    ok(`[${lang}] the world cards say "no account" in the page language`, cards.every(c => (lang === 'ar' ? /بلا حساب/ : /no account/i).test(c.text)));
    await page.locator('#plans-title').scrollIntoViewIfNeeded();
    await page.waitForSelector('.landing-plan', {timeout: 8000});
    const plans = await page.$$eval('.landing-plan', els => els.map(e => e.innerText));
    ok(`[${lang}] three plans with the owner prices (0, 199, 299), Western digits`, plans.length === 3 && /\b0\b/.test(plans[0]) && /199/.test(plans[1]) && /299/.test(plans[2]) && !/[\u0660-\u0669]/.test(plans.join(' ')), plans);
    ok(`[${lang}] while payments are closed, the page says so and nothing asks for money`, /(لم يُفتح|not open yet)/.test(await page.locator('.landing-plans').innerText()) && await page.locator('.landing-plans a[href="/pricing"]').count() >= 1);
    ok(`[${lang}] no horizontal overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    ok(`[${lang}] nothing on the page loops (no running animation)`, await page.evaluate(() => document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations === Infinity).length === 0));
    if (shots) await page.screenshot({path: `${shots}/landing-${lang}-${width}.png`, fullPage: true});
    // a world card opens its trial
    await page.locator('.world-card--try a[href="/try/math"]').click();
    await page.waitForSelector('.trial-card', {timeout: 10000});
    ok(`[${lang}] a world card opens its three trial missions`, new URL(page.url()).pathname === '/try/math' && await page.locator('.trial-card').count() === 3);
    ok(`[${lang}] no uncaught page errors`, errors.length === 0, errors);
    await ctx.close();

    // reduced motion: nothing is hidden or moved
    const calm = await browser.newContext({viewport: {width, height}, reducedMotion: 'reduce'});
    const cp = await calm.newPage();
    await cp.goto(base + '/', {waitUntil: 'networkidle'});
    await cp.evaluate(l => localStorage.setItem('usamkids-lang', l), lang);
    await cp.goto(base + '/', {waitUntil: 'networkidle'});
    await cp.waitForSelector('.landing', {timeout: 10000});
    ok(`[${lang}] reduced motion: no block waits to appear, nothing transitions`, await cp.$$eval('.reveal-pending', els => els.length) === 0 && await cp.$eval('.reveal', el => getComputedStyle(el).transitionDuration === '0s' || getComputedStyle(el).transitionProperty === 'none'));
    await calm.close();
  }
  {
    const narrow = await browser.newContext({viewport: {width: 320, height: 640}});
    const np = await narrow.newPage();
    await np.goto(base + '/', {waitUntil: 'networkidle'});
    await np.evaluate(() => localStorage.setItem('usamkids-lang', 'ar'));
    await np.goto(base + '/', {waitUntil: 'networkidle'});
    await np.waitForSelector('.world-card-link', {timeout: 10000});
    const widths = await np.$$eval('.world-card-link', els => els.map(e => Math.round(e.getBoundingClientRect().width)));
    ok('[ar 320] every world card is a full-width card inside the page', widths.length === 7 && widths.every(w => w >= 240 && w <= 320), widths);
    await narrow.close();
  }
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log('LANDING: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
