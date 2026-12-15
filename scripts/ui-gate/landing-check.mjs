// UI-01 acceptance checks that need a real browser (the unit tests cover the markup).
//   npm run build && node scripts/ui-gate/landing-check.mjs
// Checks on `/` in ar and en: one primary action in the first viewport at 375 and 1280, no floating guide, no Arabic-Indic
// digits, the mini-mission works with the keyboard only, a miss shows the try_again grey (never red), and the LCP element
// is text (the H1).
import {chromium} from 'playwright';
import {serveDist} from './serve.mjs';

const {server, base} = await serveDist();
const browser = await chromium.launch({args: process.env.CI ? ['--no-sandbox'] : []});
const results = [];
const check = (name, ok, detail = '') => { results.push({name, ok: !!ok}); console.log((ok ? '  PASS ' : '  FAIL ') + name + (ok ? '' : ' -> ' + detail)); };

for (const lang of ['ar', 'en']) {
  for (const width of [375, 1280]) {
    const context = await browser.newContext({viewport: {width, height: width === 1280 ? 800 : 667}});
    await context.addInitScript(l => localStorage.setItem('usamkids-lang', l), lang);
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__lcp = null;
      new PerformanceObserver(list => { const e = list.getEntries().at(-1); window.__lcp = e.element ? e.element.tagName : 'none'; }).observe({type: 'largest-contentful-paint', buffered: true});
    });
    await page.goto(base + '/', {waitUntil: 'networkidle'});
    await page.waitForTimeout(500);
    const tag = `${lang} ${width}`;
    const primary = await page.$$eval('[data-variant="primary"]', els => els.map(e => ({inView: e.getBoundingClientRect().bottom <= innerHeight && e.getBoundingClientRect().top >= 0, href: e.getAttribute('href'), uq: e.dataset.uq})));
    check(`${tag}: exactly one primary action, a link to /signup, in the first viewport`, primary.length === 1 && primary[0].href === '/signup' && primary[0].inView && primary[0].uq === 'primary-action', JSON.stringify(primary));
    check(`${tag}: no floating guide on the landing page`, (await page.$('.floating-guide')) === null);
    check(`${tag}: no Arabic-Indic digits in the page text`, !/[\u0660-\u0669]/.test(await page.evaluate(() => document.body.innerText)));
    check(`${tag}: no decorative ticker`, (await page.$('.ticker')) === null);
    const lcp = await page.evaluate(() => window.__lcp);
    check(`${tag}: the largest paint is text, not a decoration (got ${lcp})`, ['H1', 'P'].includes(lcp), lcp);
    const target = await page.$eval('#mini-mission button', b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height));
    check(`${tag}: mini-mission targets are at least 56 px (got ${Math.round(target)})`, target >= 56, target);
    if (width === 375) {
      // keyboard only: focus the first choice with Tab from the primary action, pick a wrong one, then the right one
      await page.focus('[data-variant="primary"]');
      for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(() => document.activeElement?.closest('#mini-mission') && document.activeElement.tagName === 'BUTTON')) break; }
      const onChoice = await page.evaluate(() => document.activeElement?.dataset?.choice);
      check(`${tag}: Tab reaches the mini-mission choices`, onChoice === '3', onChoice);
      await page.keyboard.press('Enter');
      const miss = await page.$eval('.mini-mission__feedback', e => ({state: e.dataset.feedback, text: e.textContent.trim(), border: getComputedStyle(e).borderInlineStartColor}));
      check(`${tag}: a miss is try_again, encouraging, grey #5B6275 (not red)`, miss.state === 'try_again' && miss.text.length > 0 && miss.border === 'rgb(91, 98, 117)', JSON.stringify(miss));
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      const hit = await page.$eval('.mini-mission__feedback', e => e.dataset.feedback);
      check(`${tag}: the right answer shows correct`, hit === 'correct', hit);
      const secondary = await page.$eval('[data-variant="secondary"]', e => e.getAttribute('href'));
      check(`${tag}: the secondary action points at the mini-mission`, secondary === '#mini-mission', secondary);
    }
    await context.close();
  }
}
// height ratio, mobile over desktop
const heights = {};
for (const width of [375, 1280]) {
  const context = await browser.newContext({viewport: {width, height: 800}});
  const page = await context.newPage();
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  heights[width] = await page.evaluate(() => document.documentElement.scrollHeight);
  await context.close();
}
const ratio = heights[375] / heights[1280];
check(`mobile height / desktop height <= 4 (got ${ratio.toFixed(2)}; UI-07 targets 2.5)`, ratio <= 4);
await browser.close();
server.close();
const failed = results.filter(r => !r.ok).length;
console.log(`LANDING CHECK: ${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
