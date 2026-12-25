// VP-16 (steps 16 and 17) in a real browser: a child misses, gets three stages of help, keeps the mistake, finishes, explains it to a grown-up, and tries the card on its day.
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {loadMissionCatalog} from '../server/engines/activities/catalog.mjs';
import {getMission} from '../server/engines/activities/runtime.mjs';
import {answerStep} from './helpers/answer-step.mjs';

loadMissionCatalog();
const mission = getMission('math.L01.s1-learn-1'), first = mission.steps[0], right = mission.keys[first.activity.answer_key_ref].correct_ids[0], wrong = first.activity.payload.options.find(o => o.id !== right).text;
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) pass++; else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
const flags = "('PLAYER_V3','HINT_LADDER','CONFIDENCE_TAP','MISTAKE_CARDS','TEACH_BACK')";
app.db.prepare('UPDATE feature_flags SET enabled=1 WHERE key IN ' + flags).run();
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port, PW = 'Guardian-Password-123';
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, ...(body ? {body: JSON.stringify(body)} : {})});
  return {data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
const post = (path, body, cookie) => call(path, {method: 'POST', body, cookie});
const admin = (await post('/api/auth/login', {email: 'admin@example.test', password: 'Admin-Password-Long-123'})).cookie;
await post('/api/auth/register', {email: 'help@example.test', password: PW, displayName: 'Parent'});
await post('/api/admin/guardians/' + (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians[0].id + '/approve', {attestation: true}, admin);

const makeKid = async lang => {
  const parent = (await post('/api/auth/login', {email: 'help@example.test', password: PW})).cookie; // a new sign-in for each child
  const id = (await post('/api/guardians/learners', {nickname: 'Kid ' + lang, ageYear: 8}, parent)).data.id, cookie = (await post('/api/guardians/learners/' + id + '/enter', {}, parent)).cookie;
  await post('/api/learner/preferences', {language: lang, interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}, cookie);
  await post('/api/placement', {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}, cookie);
  return cookie;
};
const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
const shot = async (page, name) => { if (process.env.SHOTS_DIR) await page.screenshot({path: process.env.SHOTS_DIR + '/' + name + '.jpg', type: 'jpeg', quality: 70}); };
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
try {
  for (const [lang, width] of [['ar', 375], ['en', 1280]]) {
    const T = (ar, en) => (lang === 'ar' ? ar : en), cookie = await makeKid(lang);
    const context = await browser.newContext({viewport: {width, height: 812}});
    await context.addCookies([{name: 'kids_session', value: cookie.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
    await context.addInitScript(l => { try { localStorage.setItem('usamkids-lang', l); } catch { /* the page still opens */ } }, lang);
    const page = await context.newPage();
    page.on('pageerror', e => ok('no error on the page', false, e.message));
    const button = name => page.getByRole('button', {name, exact: true}), stage = s => page.waitForSelector(`.mv3-note[data-stage=${s}]`, {timeout: 8000}).then(() => true, () => false);
    await page.goto(base + '/app/missions/v2/' + mission.id, {waitUntil: 'networkidle'});
    await button(T('ساعدني', 'Help me')).click(); ok(lang + ' stage 1', await stage('idea'));
    await button(T('ساعدني', 'Help me')).click(); ok(lang + ' stage 2', await stage('example'));
    ok(lang + ' the example fits', await fits(page)); await shot(page, 'phase2-help-' + width + '-' + lang);
    await button(T('ساعدني', 'Help me')).click();
    ok(lang + ' the reason waits for a try', await page.getByText(T('جرّب إجابة أولًا، وبعدها نشرحها معًا.', 'Try an answer first, then we explain it together.')).waitFor({timeout: 5000}).then(() => true, () => false));
    await page.getByRole('radio', {name: wrong[lang], exact: true}).check();
    await button(T('متأكد', 'Sure')).click(); await button(T('تحقق', 'Check')).click();
    ok(lang + ' the doubt line', await page.getByText(T('كنت متأكدًا، فهذه الفكرة', 'You were sure, so this idea')).waitFor({timeout: 8000}).then(() => true, () => false));
    await button(T('ساعدني', 'Help me')).click(); ok(lang + ' stage 3', await stage('reason'));
    await page.getByRole('radio', {name: first.activity.payload.options.find(o => o.id === right).text[lang], exact: true}).check();
    await button(T('تحقق', 'Check')).click();
    await button(T('احتفظ بهذه الغلطة وتصحيحها', 'Keep this mistake and its fix')).click();
    ok(lang + ' kept', await page.getByText(T('حفظناها. ستعود إليك بعد أيام.', 'Kept. It comes back to you in a few days.')).waitFor({timeout: 8000}).then(() => true, () => false));
    if (lang === 'en') { // the rest of the mission by its keys (the helper reads English)
      await button('Next').click();
      for (const step of mission.steps.slice(1)) { await page.waitForSelector(`.mv3[data-type=${step.activity.type}]`); await answerStep(page, mission, step); }
      ok('teach a grown-up', await page.waitForSelector('[data-testid=teach-back]', {timeout: 8000}).then(() => true, () => false));
      await button('I explained it').click(); await shot(page, 'phase2-teach-1280-en');
    }
    app.db.prepare('UPDATE mistake_cards SET due=?').run('2020-01-01T00:00:00.000Z');
    await page.goto(base + '/app', {waitUntil: 'networkidle'});
    await page.locator('[data-testid=mistakes-due] a').click();
    await page.waitForSelector('.mistake-card[data-due]', {timeout: 8000});
    ok(lang + ' the cards fit', await fits(page)); await shot(page, 'phase2-mistakes-' + width + '-' + lang);
    await page.locator('.mistake-card .btn.primary').click();
    await page.getByRole('radio', {name: first.activity.payload.options.find(o => o.id === right).text[lang], exact: true}).check();
    await button(T('تحقق', 'Check')).click();
    ok(lang + ' fixed', await page.getByText(T('أصلحتها بنفسك!', 'You fixed it yourself!')).waitFor({timeout: 8000}).then(() => true, () => false));
    await button(T('كل البطاقات', 'All cards')).click();
    await page.waitForSelector('.mistake-card:not([data-due])', {timeout: 8000});
    await page.getByRole('button', {name: T('احذف البطاقة: ', 'Delete the card: ')}).click();
    ok(lang + ' deleted', await page.waitForFunction(() => !document.querySelector('.mistake-card'), null, {timeout: 8000}).then(() => true, () => false));
    await context.close();
  }
} finally { await browser.close(); await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
console.log('HELP AND MISTAKES: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
