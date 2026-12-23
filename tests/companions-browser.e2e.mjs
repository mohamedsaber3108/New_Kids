// VP-6: the companions as drawn characters, in a real browser. Public page, landing mascot, and the mission player
// (look by band, thinking on a hint, encouraging on a wrong answer, happy at the end). Run with: node tests/companions-browser.e2e.mjs
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {setMissionCatalog} from '../server/engines/activities/runtime.mjs';

const step = (n, stem, extra = {}) => ({n, step: n === 1 ? 'hook' : 'try', say: {ar: 'اختر', en: 'Pick'}, activity: {type: 'choose_one', payload: {type: 'choose_one', stem: {ar: 'اختر الإجابة', en: stem}, options: [{id: 'o1', text: {ar: 'صح', en: 'Right'}}, {id: 'o2', text: {ar: 'خطأ', en: 'Wrong'}}], multi: false}, answer_key_ref: 'k' + n, ...extra}});
const mission = {
  id: 'code.L02.companion-mission', schema_version: 2, version: 1, domain: 'code', level: 2, band: 'A', kind: 'practice',
  skill_ids: [], title: {ar: 'رفيق', en: 'Companion'}, objective: {ar: 'يتعلم', en: 'Learn'}, companion: 'codey',
  steps: [step(1, 'Pick the answer', {hints: [{ar: 'فكّر', en: 'Think'}]}), step(2, 'Pick again')],
  keys: {k1: {correct_ids: ['o1']}, k2: {correct_ids: ['o1']}},
  provenance: {source: 'authored', license: 'owner'}, review: {status: 'published'},
};
setMissionCatalog([mission]);
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
  return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const shots = process.env.SHOTS_DIR;

const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
await call('/api/auth/register', {method: 'POST', body: {email: 'vp6@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'vp6@example.test').id;
await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
const g = (await call('/api/auth/login', {method: 'POST', body: {email: 'vp6@example.test', password: 'Guardian-Password-123'}})).cookie;
const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'VP6 Kid', ageYear: 8}})).data.id;
const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
await call('/api/learner/preferences', {method: 'POST', cookie: kid, body: {language: 'en', interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}});
await call('/api/placement', {method: 'POST', cookie: kid, body: {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}});

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  // 1. the public guides page: six drawings, no text faces, no overflow
  for (const [lang, width, height] of [['ar', 390, 844], ['en', 1280, 900]]) {
    const ctx = await browser.newContext({viewport: {width, height}});
    const page = await ctx.newPage();
    await page.goto(base + '/', {waitUntil: 'networkidle'});
    await page.evaluate(l => localStorage.setItem('usamkids-lang', l), lang);
    await page.goto(base + '/characters', {waitUntil: 'networkidle'});
    await page.waitForSelector('svg.companion-figure', {timeout: 10000});
    const ids = await page.$$eval('svg.companion-figure', els => els.map(e => e.dataset.companion));
    ok(`[${lang}] the public page shows the six guides as drawings`, ids.length === 6 && new Set(ids).size === 6, ids);
    ok(`[${lang}] no old text face is left`, await page.locator('.character-face, .character-ear, .character-mark').count() === 0);
    const sizes = await page.$$eval('svg.companion-figure', els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    ok(`[${lang}] each drawing has a real size`, sizes.every(([w, h]) => w >= 40 && h >= 40), sizes);
    ok(`[${lang}] no horizontal overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), await page.evaluate(() => document.documentElement.scrollWidth));
    ok(`[${lang}] nothing loops`, await page.evaluate(() => document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations === Infinity).length) === 0);
    if (shots) await page.screenshot({path: `${shots}/characters-${lang}-${width}.png`, fullPage: false});
    await ctx.close();
  }

  // 2. the blink: a short close of the eyes now and then; never with reduced motion
  {
    const ctx = await browser.newContext({viewport: {width: 1280, height: 900}});
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__blinks = 0;
      new MutationObserver(list => { for (const m of list) if (m.target.dataset?.blink === 'true') window.__blinks++; }).observe(document, {subtree: true, attributes: true, attributeFilter: ['data-blink']});
    });
    await page.goto(base + '/', {waitUntil: 'networkidle'});
    await page.waitForSelector('.landing svg.companion-figure');
    await page.waitForFunction(() => window.__blinks > 0, null, {timeout: 9000}).catch(() => {});
    ok('the landing mascot blinks', await page.evaluate(() => window.__blinks) > 0);
    ok('the eyes open again after a blink', await page.waitForFunction(() => !document.querySelector('.landing svg.companion-figure .cf-eyes[data-blink=true]'), null, {timeout: 2000}).then(() => true, () => false));
    await ctx.close();
    const calm = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
    const cp = await calm.newPage();
    await cp.addInitScript(() => {
      window.__blinks = 0;
      new MutationObserver(list => { for (const m of list) if (m.target.dataset?.blink === 'true') window.__blinks++; }).observe(document, {subtree: true, attributes: true, attributeFilter: ['data-blink']});
    });
    await cp.goto(base + '/', {waitUntil: 'networkidle'});
    await cp.waitForSelector('.landing svg.companion-figure');
    await cp.waitForTimeout(7000);
    ok('with reduced motion the mascot never blinks', await cp.evaluate(() => window.__blinks) === 0);
    await calm.close();
  }

  // 3. the mission player: look by band, and a mood for each moment
  {
    const ctx = await browser.newContext({viewport: {width: 390, height: 900}});
    await ctx.addCookies([{name: 'kids_session', value: kid.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
    const page = await ctx.newPage();
    await page.goto(base + '/', {waitUntil: 'networkidle'});
    await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
    await page.goto(base + '/app/missions/v2/code.L02.companion-mission', {waitUntil: 'networkidle'});
    await page.waitForSelector('.mv2-top svg.companion-figure', {timeout: 15000});
    const fig = page.locator('.mv2-top svg.companion-figure');
    ok('the mission shows its own companion (Codey)', await fig.getAttribute('data-companion') === 'codey');
    ok('band A gets the young look', await fig.getAttribute('data-look') === 'young');
    ok('at the start the companion is calm', await fig.getAttribute('data-mood') === 'idle');
    await page.getByRole('button', {name: 'Hint'}).click();
    await page.waitForSelector('.mv2-hint');
    ok('after a hint the companion is thinking', await fig.getAttribute('data-mood') === 'thinking');
    if (shots) await page.screenshot({path: `${shots}/player-thinking-390.png`});
    await page.locator('.mv2-choice input[type=radio]').nth(1).check();
    await page.getByRole('button', {name: 'Check'}).click();
    await page.waitForSelector('.mv2-feedback', {timeout: 10000});
    ok('after a wrong answer the companion encourages', await fig.getAttribute('data-mood') === 'encouraging');
    if (shots) await page.screenshot({path: `${shots}/player-encouraging-390.png`});
    await page.locator('.mv2-choice input[type=radio]').first().check();
    await page.getByRole('button', {name: 'Check'}).click();
    await page.waitForSelector('text=Pick again');
    await page.locator('.mv2-choice input[type=radio]').first().check();
    await page.getByRole('button', {name: 'Check'}).click();
    await page.waitForSelector('.mv2-done');
    ok('at the end the companion is happy', await page.locator('.mv2-done svg.companion-figure').getAttribute('data-mood') === 'happy');
    ok('the happy companion has a name to a screen reader through the page, not the drawing', await page.locator('.mv2-done svg.companion-figure').getAttribute('aria-hidden') === 'true');
    if (shots) await page.screenshot({path: `${shots}/player-happy-390.png`});
    ok('the player page does not overflow at 390', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await ctx.close();
  }

  // 4. the child chooses how old the friend looks (owner decision D37: a slider, 6 to 15)
  {
    const ctx = await browser.newContext({viewport: {width: 390, height: 900}});
    await ctx.addCookies([{name: 'kids_session', value: kid.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
    const page = await ctx.newPage();
    await page.goto(base + '/', {waitUntil: 'networkidle'});
    await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
    await page.goto(base + '/app/characters/azouz', {waitUntil: 'networkidle'});
    await page.waitForSelector('[data-testid=look-slider] input[type=range]', {timeout: 15000});
    const range = page.locator('[data-testid=look-slider] input[type=range]');
    ok('the slider goes from 6 to 15', await range.getAttribute('min') === '6' && await range.getAttribute('max') === '15');
    ok('the child is 8 years old: the friend starts young', await page.locator('[data-testid=look-slider] .companion-figure').getAttribute('data-look') === 'young');
    await range.fill('14');
    ok('moving the slider changes the friend at once (14: older)', await page.locator('[data-testid=look-slider] .companion-figure').getAttribute('data-look') === 'older' && /14/.test(await page.locator('.look-age').innerText()));
    await page.waitForFunction(() => true);
    for (let i = 0; i < 30 && !JSON.parse(app.db.prepare('SELECT preferences_json FROM learner_preferences').get().preferences_json).companionLookAge; i++) await page.waitForTimeout(100);
    ok('the choice is saved on the server as a whole number', JSON.parse(app.db.prepare('SELECT preferences_json FROM learner_preferences').get().preferences_json).companionLookAge === 14);
    await page.goto(base + '/app/characters/azouz', {waitUntil: 'networkidle'});
    await page.waitForSelector('[data-testid=look-slider] input[type=range]');
    ok('after a reload the slider still says 14', await page.locator('[data-testid=look-slider] input[type=range]').inputValue() === '14');
    await page.goto(base + '/app/missions/v2/code.L02.companion-mission', {waitUntil: 'networkidle'});
    await page.waitForSelector('.mv2-done svg.companion-figure', {timeout: 15000});
    ok('the mission follows the band of the mission, not the slider (band A: young)', await page.locator('.mv2-done svg.companion-figure').getAttribute('data-look') === 'young');
    const bad = async v => (await fetch(base + '/api/learner/companion', {method: 'PUT', headers: {'Content-Type': 'application/json', Origin: base, Cookie: kid}, body: JSON.stringify({companionId: 'azouz', lookAge: v})})).status;
    ok('a look age outside 6 to 15, or not a whole number, is refused', await bad(5) === 400 && await bad(16) === 400 && await bad(10.5) === 400 && await bad('9') === 400 && await bad(15) === 200);
    await ctx.close();
  }
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log('COMPANIONS: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
