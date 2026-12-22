// VP-10: a child plays the built missions in a real browser, from the first step to "Mission complete", answering every step with the right answer found
// in the mission's own keys. Every mission file in server/content/missions-v2/ is played (English at 1280 px), and the first step of one mission is checked in
// Arabic at 390 px (no overflow, right to left). Run with: node tests/vp10-play-browser.e2e.mjs [maxMissions]
import {readdirSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {loadMissionCatalog} from '../server/engines/activities/catalog.mjs';

loadMissionCatalog();
const dir = new URL('../server/content/missions-v2/', import.meta.url);
const files = readdirSync(dir).filter(n => /^[a-z]+\.L\d\d\.json$/.test(n)).sort();
const limit = Number(process.argv[2]) || Infinity;
const stride = Number(process.argv[3]) || 1;   // node tests/vp10-play-browser.e2e.mjs 1000 4: every 4th mission (a quick check that still covers every world)
const missions = files.flatMap(n => JSON.parse(readFileSync(new URL(n, dir), 'utf8'))).filter((_, i) => i % stride === 0).slice(0, limit);

const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
  return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
await call('/api/auth/register', {method: 'POST', body: {email: 'vp10@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'vp10@example.test').id;
await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
const parent = async () => (await call('/api/auth/login', {method: 'POST', body: {email: 'vp10@example.test', password: 'Guardian-Password-123'}})).cookie;
const makeKid = async nickname => {
  const g = await parent();
  const learner = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname, ageYear: 8}})).data.id;
  const cookie = (await call('/api/guardians/learners/' + learner + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
  await call('/api/learner/preferences', {method: 'POST', cookie, body: {language: 'en', interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}});
  await call('/api/placement', {method: 'POST', cookie, body: {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}});
  return cookie;
};
const kid = await makeKid('Play Kid');
const kidAr = await makeKid('Arabic Kid');


const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
const text = o => o.text.en;
async function answerStep(page, mission, step) {
  const {type, payload, answer_key_ref: ref} = step.activity, key = mission.keys[ref];
  if (type === 'choose_one' || type === 'odd_one_out') {
    const opt = payload.options.find(o => o.id === key.correct_ids[0]);
    await page.getByRole('radio', {name: text(opt), exact: true}).check();
  } else if (type === 'true_false_why') {
    await page.locator('input[name=tf]').nth(key.answer ? 0 : 1).check();
    const why = payload.why_options.find(w => w.id === key.correct_why_id);
    await page.getByRole('radio', {name: text(why), exact: true}).check();
  } else if (type === 'order') {
    const byId = Object.fromEntries(payload.items.map(i => [i.id, text(i)]));
    for (const [i, id] of key.solution.order.entries()) {
      const name = byId[id];
      let j = (await page.locator('.mv2-order li > span:first-child').allInnerTexts()).indexOf(name);
      while (j > i) { await page.getByRole('button', {name: 'Move up: ' + name, exact: true}).click(); j--; }
    }
  } else if (type === 'sort') {
    const target = Object.fromEntries(payload.targets.map(t => [t.id, text(t)]));
    for (const [bin, ids] of Object.entries(key.solution.bins)) for (const id of ids) {
      const item = payload.items.find(i => i.id === id);
      // some item texts are the start of another item's text ("Repeat 5 move"), so pick the label whose own text is exactly the item
      const labels = page.locator('label').filter({has: page.locator('select')});
      const n = await labels.count();
      let hit = -1;
      for (let i = 0; i < n && hit < 0; i++) {
        const own = await labels.nth(i).evaluate(el => [...el.childNodes].filter(c => c.nodeType === 3 || (c.nodeType === 1 && c.tagName !== 'SELECT')).map(c => c.textContent).join('').trim());
        if (own === text(item)) hit = i;
      }
      await (hit >= 0 ? labels.nth(hit) : page.locator('label').filter({hasText: text(item)})).locator('select').first().selectOption({label: target[bin]});
    }
  } else if (type === 'reflect') {
    await page.getByRole('button', {name: 'Skip for now'}).click();
  } else throw new Error('no player for ' + type);
  await page.getByRole('button', {name: 'Check', exact: true}).click();
}

try {
  const context = await browser.newContext({viewport: {width: 1280, height: 900}});
  await context.addCookies([{name: 'kids_session', value: kid.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  const page = await context.newPage();
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  let played = 0;
  for (const mission of missions) {
    // the server allows 60 answers a minute for one child; a new child every 8 missions keeps the test under it
    if (played > 0 && played % 8 === 0) { const next = await makeKid('Play Kid ' + played); await context.clearCookies(); await context.addCookies([{name: 'kids_session', value: next.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]); }
    played += 1;
    await page.goto(base + '/app/missions/v2/' + mission.id, {waitUntil: 'networkidle'});
    await page.waitForSelector('.mv2', {timeout: 15000});
    for (const [i, step] of mission.steps.entries()) {
      const stemBefore = await page.locator('.mv2-stem').innerText();
      try { await answerStep(page, mission, step); } catch (e) { ok(mission.id + ' step ' + step.n + ' answerable in the browser', false, String(e.message).split('\n')[0]); break; }
      if (i < mission.steps.length - 1) {
        try { await page.waitForFunction(before => document.querySelector('.mv2-stem')?.innerText !== before || document.querySelector('.mv2-done'), stemBefore, {timeout: 10000}); } catch { ok(mission.id + ' step ' + step.n + ' advances after the right answer', false, {stem: stemBefore, shown: (await page.locator('.mv2-feedback, .mv2-error').allInnerTexts()).join(' | ').slice(0, 200)}); break; }
      }
    }
    const done = await page.waitForSelector('.mv2-done', {timeout: 10000}).then(() => true).catch(() => false);
    ok(mission.id + ' completes', done);
  }
  console.log(`  played ${missions.length} missions`);
  // Arabic at 390 px: the first step of the first mission, right to left, no overflow
  const arabic = await browser.newContext({viewport: {width: 390, height: 844}});
  await arabic.addCookies([{name: 'kids_session', value: kidAr.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  const ap = await arabic.newPage();
  await ap.goto(base + '/', {waitUntil: 'networkidle'});
  await ap.evaluate(() => localStorage.setItem('usamkids-lang', 'ar'));
  await ap.goto(base + '/app/missions/v2/' + missions[0].id, {waitUntil: 'networkidle'});
  await ap.waitForSelector('.mv2', {timeout: 15000});
  ok('ar 390: the stem is Arabic and nothing overflows', /[\u0600-\u06FF]/.test(await ap.locator('.mv2-stem').innerText()) && await ap.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  if (process.env.SHOTS_DIR) await ap.screenshot({path: process.env.SHOTS_DIR + '/mission-ar-390.png'});
  const hit = await ap.evaluate(() => { const b = document.querySelector('.mv2-choice, .mv2-order'); return !!b; });
  ok('ar 390: the choices are shown', hit);
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log('VP-10 PLAY: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
