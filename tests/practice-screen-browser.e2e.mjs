// VP-7: the child's screen for generated practice, in a real browser. Closed when the flag is off; one item at a time when it is on;
// a right answer is praised and a wrong one is met with "try another" (never a penalty); the page never shows an answer before the check.
// Run with: node tests/practice-screen-browser.e2e.mjs
import {chromium} from 'playwright';
import {startAdminApp} from './admin-test-kit.mjs';
import {REQUIRED_SEEDS} from '../server/engines/generators/generator-registry.mjs';
import {GENERATOR_BY_ID} from '../server/engines/generators/index.mjs';
import {bandOfSkill} from '../server/engines/generators/framework.mjs';

const SKILL = 'math.L05.s2', GEN = 'gen.math.mult_arrays';
const t = await startAdminApp();
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const kid = t.mintLearner();
await t.call('/api/learner/preferences', {method: 'POST', cookie: kid.learner, body: {language: 'en', interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}});
await t.call('/api/placement', {method: 'POST', cookie: kid.learner, body: {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}});
const rightOption = () => {
  const row = t.app.db.prepare('SELECT * FROM practice_items WHERE answered_at IS NULL ORDER BY created_at DESC LIMIT 1').get();
  const item = GENERATOR_BY_ID.get(row.generator_id).generate({seed: row.seed, targetDifficulty: row.target, band: bandOfSkill(row.skill_id), skillId: row.skill_id});
  return {right: item.public.options.find(o => o.id === item.key.correct_ids[0]).text.en, wrong: item.public.options.find(o => o.id !== item.key.correct_ids[0]).text.en};
};
const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}});
  await ctx.addCookies([{name: 'kids_session', value: kid.learner.split('=')[1], url: t.base, httpOnly: true, sameSite: 'Lax'}]);
  const page = await ctx.newPage();
  await page.goto(t.base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));

  // flag off: a calm closed page, nothing stored
  await page.goto(t.base + '/app/practice/generated/' + SKILL, {waitUntil: 'networkidle'});
  await page.waitForSelector('[data-testid=practice-closed]', {timeout: 15000});
  ok('flag off: the page says the practice is not open yet', /not open yet/.test(await page.locator('[data-testid=practice-closed]').innerText()));
  ok('flag off: nothing was stored', t.app.db.prepare('SELECT count(*) AS n FROM practice_items').get().n === 0);
  ok('a bad skill id is closed too', await (async () => { await page.goto(t.base + '/app/practice/generated/nonsense', {waitUntil: 'networkidle'}); await page.waitForSelector('[data-testid=practice-closed]'); return true; })());

  // flag on and the generator switched on
  t.flag('GENERATED_PRACTICE', true);
  t.app.generators.recordPropertyRun(GEN, {version: 1, seeds: REQUIRED_SEEDS, passed: true}, 'runner');
  t.app.generators.setEnabled(GEN, true, {actor: 'owner', reason: 'tests are green, go'});
  await page.goto(t.base + '/app/practice/generated/' + SKILL, {waitUntil: 'networkidle'});
  await page.waitForSelector('[data-testid=practice-stem]', {timeout: 15000});
  ok('a question is shown with choices', (await page.locator('[data-testid=practice-stem]').innerText()).length > 3 && await page.locator('.mv2-choice input[type=radio]').count() >= 2);
  ok('no answer or key is in the page', !/correct_ids|misconception|"answer"|seed/.test(await page.content()));
  ok('no horizontal overflow at 390 px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (process.env.SHOTS_DIR) await page.screenshot({path: process.env.SHOTS_DIR + '/practice-en-390.png'});

  // a wrong answer: encouraged, never punished; then another question
  const a = rightOption();
  await page.getByRole('radio', {name: a.wrong, exact: true}).check();
  await page.getByRole('button', {name: 'Check'}).click();
  await page.waitForSelector('[data-testid=practice-feedback]', {timeout: 10000});
  ok('wrong answer: "Not yet", the companion encourages', /Not yet/.test(await page.locator('[data-testid=practice-feedback]').innerText()) && await page.locator('.practice-top .companion-figure[data-mood=encouraging]').count() === 1);
  await page.getByRole('button', {name: 'Another one'}).click();
  await page.waitForFunction(() => !document.querySelector('[data-testid=practice-feedback]') && document.querySelector('[data-testid=practice-stem]'), null, {timeout: 10000});
  const b = rightOption();
  await page.getByRole('radio', {name: b.right, exact: true}).check();
  await page.getByRole('button', {name: 'Check'}).click();
  await page.waitForSelector('[data-testid=practice-feedback]', {timeout: 10000});
  ok('right answer: "Well done", the companion is happy', /Well done/.test(await page.locator('[data-testid=practice-feedback]').innerText()) && await page.locator('.practice-top .companion-figure[data-mood=happy]').count() === 1);
  ok('both answers were scored on the server', t.app.db.prepare('SELECT count(*) AS n FROM practice_items WHERE answered_at IS NOT NULL').get().n === 2 && t.app.db.prepare('SELECT correct FROM practice_items WHERE answered_at IS NOT NULL ORDER BY answered_at').all().map(r => r.correct).join('') === '01');
} finally {
  await browser.close();
  await t.stop();
}
console.log('PRACTICE SCREEN: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
