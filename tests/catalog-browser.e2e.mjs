// VP-10 step 1: the public /curriculum page in a real browser. All 2,688 missions are listed by world and level, each with a status; AR and EN, 390 and 1280 px,
// keyboard path, no horizontal overflow, no English words on the Arabic page. Run with: node tests/catalog-browser.e2e.mjs
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {setMissionCatalog} from '../server/engines/activities/runtime.mjs';

setMissionCatalog([]);   // the page is checked with no built mission, then three rows are set by hand to see both states
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
app.db.prepare("UPDATE catalog_missions SET status='published', content_id='demo-' || seq WHERE domain='math' AND level=1 AND seq<=3").run();   // three missions are ready, to see both states

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  for (const [lang, width, title, soon, ready] of [['en', 1280, 'The full curriculum', 'Coming soon', 'Ready to play'], ['ar', 390, 'المنهج الكامل', 'قادمة قريبًا', 'جاهزة للعب']]) {
    const ctx = await browser.newContext({viewport: {width, height: 900}});
    const page = await ctx.newPage();
    await page.goto(base + '/', {waitUntil: 'networkidle'});
    await page.evaluate(l => localStorage.setItem('usamkids-lang', l), lang);
    await page.goto(base + '/curriculum', {waitUntil: 'networkidle'});
    await page.waitForSelector('[data-testid=catalog-total]', {timeout: 15000});
    const L = lang + ' ' + width + ': ';
    ok(L + 'the heading and the totals are shown (3 of 2688 ready)', (await page.locator('h1').first().innerText()).includes(title) && (await page.locator('[data-testid=catalog-total]').innerText()) === '2688' && (await page.locator('[data-testid=catalog-playable]').innerText()) === '3');
    ok(L + 'the progress bar has a value and a name', (await page.locator('[role=progressbar]').getAttribute('aria-valuenow')) === '3' && !!(await page.locator('[role=progressbar]').getAttribute('aria-label')));
    ok(L + 'seven worlds', await page.locator('.catalog-world').count() === 7);
    ok(L + 'no horizontal overflow', await overflow(page));
    // keyboard: focus the math world and open it with Enter
    const math = page.locator('.catalog-world[data-domain=math] .catalog-world-head');
    await math.focus(); await page.keyboard.press('Enter');
    ok(L + 'Enter opens a world: 24 levels', (await math.getAttribute('aria-expanded')) === 'true' && await page.locator('.catalog-world[data-domain=math] .catalog-level-head').count() === 24);
    const level1 = page.locator('.catalog-world[data-domain=math] .catalog-level-head').first();
    await level1.focus(); await page.keyboard.press('Enter');
    await page.waitForSelector('[data-testid=catalog-card]', {timeout: 8000});
    ok(L + 'a level shows its 16 missions', await page.locator('[data-testid=catalog-card]').count() === 16);
    const cards = await page.locator('[data-testid=catalog-card]').allInnerTexts();
    ok(L + 'three cards say "' + ready + '" and thirteen say "' + soon + '"', cards.filter(t => t.includes(ready)).length === 3 && cards.filter(t => t.includes(soon)).length === 13, cards.slice(0, 2));
    ok(L + 'a ready card has a play link to the mission player', await page.locator('[data-testid=catalog-card] a.catalog-play[href^="/app/missions/v2/demo-"]').count() === 3);
    ok(L + 'the status line says how many are ready and what to do', (await page.locator('[data-testid=catalog-level-count]').getAttribute('role')) === 'status' && /3/.test(await page.locator('[data-testid=catalog-level-count]').innerText()));
    ok(L + 'headings nest: one h1, h2 per world, h3 per level, h4 per mission', await page.locator('h1').count() === 1 && await page.locator('h2').count() === 7 && await page.locator('h3').count() === 24 && await page.locator('h4').count() === 16);
    ok(L + 'every aria-controls points at an element that exists', await page.evaluate(() => [...document.querySelectorAll('[aria-controls]')].every(b => document.getElementById(b.getAttribute('aria-controls')))));
    ok(L + 'no mission text of a brief objective is shown', !cards.join(' ').includes('By the end') && !cards.join(' ').includes('في الآخر الطفل'));
    ok(L + 'no horizontal overflow with the missions open', await overflow(page));
    if (process.env.SHOTS_DIR) await page.screenshot({path: process.env.SHOTS_DIR + '/curriculum-' + lang + '-' + width + '.png', fullPage: false});
    await level1.press('Enter');
    ok(L + 'Enter closes the level', await page.locator('[data-testid=catalog-card]').count() === 0);
    // Tab moves to the next control and Space opens a world too
    await page.locator('.catalog-world[data-domain=ai] .catalog-world-head').focus();
    await page.keyboard.press('Tab');
    ok(L + 'Tab moves to the next world', await page.evaluate(() => document.activeElement?.closest('.catalog-world')?.getAttribute('data-domain') === 'code'));
    await page.keyboard.press('Space');
    ok(L + 'Space opens a world', (await page.locator('.catalog-world[data-domain=code] .catalog-world-head').getAttribute('aria-expanded')) === 'true');
    if (lang === 'ar') {
      const text = await page.locator('.catalog-page').innerText();
      ok(L + 'no Latin letter at all on the Arabic page (no band letter, no English eyebrow, no internal note)', !/[A-Za-z]/.test(text), text.match(/[A-Za-z]+/g)?.slice(0, 5));
      ok(L + 'ages are written for a child, with Western digits', text.includes('من 7 إلى 8 سنوات') && !/[\u0660-\u0669]/.test(text), text.slice(0, 160));
      ok(L + 'the page is right to left', (await page.evaluate(() => getComputedStyle(document.documentElement).direction)) === 'rtl' || (await page.evaluate(() => document.documentElement.dir)) === 'rtl');
    }
    ok(L + 'the header has a link to the curriculum', await page.locator('a[href="/curriculum"]').count() >= 1);
    await ctx.close();
  }
  // the server answers a plain 200 with the app for /curriculum (a real page, not the generic fallback)
  const r = await fetch(base + '/curriculum');
  ok('the page URL opens', r.status === 200);
} finally {
  await browser.close();
  await new Promise(r => app.server.close(r));
  app.db.close();
}
console.log('CATALOG: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
