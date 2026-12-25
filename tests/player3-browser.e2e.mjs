// VP-22 (steps 07 to 11): the mission page of PLAYER_V3 in a real browser. One mission is finished by touch (Arabic, 375), one by mouse with dragging (English) and one by keyboard only (Arabic).
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {setMissionCatalog, loadedMissions} from '../server/engines/activities/runtime.mjs';

const bi = (ar, en) => ({ar, en});
const opt = (id, ar, en) => ({id, text: bi(ar, en)});
const step = (n, type, stem, payload, more = {}) => ({n, step: 'try', activity: {type, payload: {type, stem, ...payload}, answer_key_ref: 'k' + n, hints: more.hints || [], evidence_weight: 'medium'}, ...(more.say ? {say: more.say} : {}), ...(more.visual ? {visual: more.visual} : {}), ...(more.explain ? {explain: more.explain} : {}), ...(more.explain_items ? {explain_items: more.explain_items} : {})});
const words = [opt('a', 'ألف', 'Ant'), opt('b', 'باء', 'Bee'), opt('c', 'جيم', 'Cat')];
const make = id => ({
  id, schema_version: 2, version: 1, domain: 'math', level: 1, band: 'A', kind: 'practice', skill_ids: ['math.L01.s1'], title: bi('مهمة ' + id, 'Mission ' + id), objective: bi('هدف', 'Goal'),
  steps: [
    step(1, 'choose_one', bi('اختر الأول ' + id, 'Pick the first ' + id), {options: words, multi: false}, {hints: [bi('فكّر في البداية', 'Think of the start')], say: bi('أهلًا بك', 'Welcome'), explain: bi('الأول هو ألف. الباقي بعده.', 'The first is Ant. The others come after.'), visual: {type: 'bars', data: {parts: 4, filled: 3}, alt: bi('شريط من 4 أجزاء، 3 منها ملونة', 'A bar of 4 parts, 3 are coloured')}}),
    step(2, 'sort', bi('وزّع', 'Sort them'), {items: words, mode: 'bins', targets: [opt('x', 'صندوق أحمر', 'Red box'), opt('y', 'صندوق أزرق', 'Blue box')]}, {explain: bi('ألف مكانه الأحمر.', 'Ant is red.'), explain_items: {a: bi('ألف أحمر.', 'Ant is a red one.'), b: bi('باء أزرق.', 'Bee is a blue one.'), c: bi('جيم أزرق.', 'Cat is a blue one.')}}),
    step(3, 'match', bi('صِل', 'Match them'), {items: words.slice(0, 2), mode: 'match', targets: [opt('x', 'واحد', 'One'), opt('y', 'اثنان', 'Two')]}),
    step(4, 'order', bi('رتّب', 'Put in order'), {items: [words[2], words[0], words[1]], mode: 'order'}, {explain: bi('نبدأ بألف.', 'Start with Ant.')}),
    step(5, 'sentence_puzzle', bi('ابنِ الجملة', 'Build it'), {palette: words.map((w, i) => ({...w, id: 'i' + (i + 1)})), slots: 2}),
    step(6, 'reflect', bi('كيف كان؟', 'How was it?'), {mode: 'reflect_faces'}),
  ],
  keys: {k1: {correct_ids: ['a']}, k2: {solution: {bins: {x: ['a'], y: ['b', 'c']}}}, k3: {solution: {pairs: [['a', 'x'], ['b', 'y']]}}, k4: {solution: {order: ['a', 'b', 'c']}}, k5: {solution: ['i1', 'i2']}, k6: {rubric: ['any answer']}},
  provenance: {source: 'authored', license: 'owner'}, review: {status: 'published'},
});

let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
setMissionCatalog(['math.L01.touch', 'math.L01.mouse', 'math.L01.keys'].map(make));
if (loadedMissions().length !== 3) { console.log('  FAIL the test missions load'); process.exit(1); }
app.db.prepare("UPDATE feature_flags SET enabled=1 WHERE key='PLAYER_V3'").run();
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, ...(body ? {body: JSON.stringify(body)} : {})});
  return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
const PW = 'Guardian-Password-123';
const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
await call('/api/auth/register', {method: 'POST', body: {email: 'p3@example.test', password: PW, displayName: 'Parent'}});
const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians[0].id;
await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
const g = (await call('/api/auth/login', {method: 'POST', body: {email: 'p3@example.test', password: PW}})).cookie;
const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Kid', ageYear: 8}})).data.id;
const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
await call('/api/learner/preferences', {method: 'POST', cookie: kid, body: {language: 'ar', interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}});
await call('/api/placement', {method: 'POST', cookie: kid, body: {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}});

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
async function open(mission, lang, options = {}, init = null) {
  const context = await browser.newContext({viewport: {width: 375, height: 812}, ...options});
  await context.addCookies([{name: 'kids_session', value: kid.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  await context.addInitScript(l => { try { localStorage.setItem('usamkids-lang', l); } catch { /* the page still opens */ } }, lang);
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.on('pageerror', e => ok('no error on the page', false, e.message));
  await page.goto(base + '/app/missions/v2/' + mission, {waitUntil: 'networkidle'});
  await page.waitForSelector('.mv3', {timeout: 15000});
  return page;
}
const at = async (page, type) => { await page.waitForSelector(`.mv3[data-type=${type}]`, {timeout: 8000}); };
const main = page => page.locator('.mv3-main');
// the server shuffles a list, so each card is moved up until it is in its place
const arrange = async (page, up, names, press) => {
  for (const [i, name] of names.entries()) {
    let j = (await page.locator('.mv3-order-text').allInnerTexts()).indexOf(name);
    while (j > i) { await press(page.getByRole('button', {name: `${up}: ${name}`})); j--; }
  }
};
const card = (page, name) => page.locator('.mv3-card', {hasText: name});

try {
  { // ---- by touch, in Arabic, at 375
    const page = await open('math.L01.touch', 'ar', {hasTouch: true, isMobile: true});
    ok('no site menu and no footer inside a mission', !await page.locator('.site-header').isVisible() && !await page.locator('.footer').isVisible());
    ok('the question and the main button are on the first screen', await page.evaluate(() => ['.mv3-stem', '.mv3-main'].every(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })));
    ok('the picture has a description', (await page.locator('svg.visual').getAttribute('aria-label')).includes('3 منها ملونة'));
    ok('before an answer the button says what is missing', await main(page).getAttribute('aria-disabled') === 'true');
    ok('no voice on the device: no speaker button', await page.getByRole('button', {name: 'اقرأ لي'}).count() === 0);
    await page.locator('.mv2-choice', {hasText: 'باء'}).tap(); await main(page).tap();
    await page.waitForSelector('[data-kind=again]');
    ok('first wrong answer: no reason yet, help is offered', !(await page.locator('[data-kind=again]').innerText()).includes('الأول هو') && await page.getByRole('button', {name: 'ساعدني'}).count() === 1);
    await page.locator('.mv2-choice', {hasText: 'جيم'}).tap(); await main(page).tap();
    await page.waitForSelector('[data-kind=again] p');
    ok('second wrong answer: the whole reason', (await page.locator('[data-kind=again]').innerText()).includes('الباقي بعده'));
    await page.getByRole('button', {name: 'جرّب سؤالًا شبهه'}).tap();
    ok('one like it is another question', (await page.locator('.mv3-stem').innerText()).includes('math.L01.'), await page.locator('.mv3-stem').innerText());
    await page.locator('.mv2-choice', {hasText: 'ألف'}).tap(); await main(page).tap();
    await page.waitForSelector('[data-kind=right]'); await main(page).tap();
    ok('and the child is back at the first question', (await page.locator('.mv3-stem').innerText()).includes('math.L01.touch'));
    await page.locator('.mv2-choice', {hasText: 'ألف'}).tap(); await main(page).tap();
    await page.waitForSelector('[data-kind=right]');
    ok('a right answer says why in one short line and waits for Next', (await page.locator('[data-kind=right]').innerText()).includes('الأول هو ألف.') && !(await page.locator('[data-kind=right]').innerText()).includes('الباقي'));
    await main(page).tap(); await at(page, 'sort');
    ok('no dropdown list', await page.locator('.mv3 select').count() === 0);
    ok('every target is 44 px or more', await page.evaluate(() => [...document.querySelectorAll('.mv3 button')].every(b => { const r = b.getBoundingClientRect(); return r.height >= 44 && r.width >= 44; })));
    for (const [w, box] of [['ألف', 'أزرق'], ['باء', 'أزرق'], ['جيم', 'أزرق']]) { await card(page, w).tap(); await page.locator('.mv3-drop', {hasText: box}).tap(); }
    await main(page).tap(); await page.waitForSelector('[data-kind=again]');
    await card(page, 'ألف').tap(); await page.getByRole('button', {name: 'أرجع البطاقة'}).tap();
    ok('a card can go back', await page.locator('.mv3-tray .mv3-card').count() === 1);
    await card(page, 'ألف').tap(); await page.locator('.mv3-drop', {hasText: 'أحمر'}).tap(); await main(page).tap();
    await page.waitForSelector('[data-kind=right]'); await main(page).tap(); await at(page, 'match');
    await card(page, 'ألف').tap(); await card(page, 'واحد').tap(); await card(page, 'اثنان').tap(); await main(page).tap();
    await page.waitForSelector('[data-kind=right]'); await main(page).tap(); await at(page, 'order');
    await page.reload({waitUntil: 'networkidle'}); await at(page, 'order');
    ok('leaving keeps the place', true);
    await arrange(page, 'حرّك لأعلى', ['ألف', 'باء', 'جيم'], b => b.tap()); await main(page).tap();
    await page.waitForSelector('[data-kind=right]'); await main(page).tap(); await at(page, 'sentence_puzzle');
    await card(page, 'ألف').tap(); await card(page, 'باء').tap(); await main(page).tap();
    await page.waitForSelector('[data-kind=right]'); await main(page).tap(); await at(page, 'reflect');
    await page.locator('.mv2-choice').first().tap(); await main(page).tap();
    await page.waitForSelector('.mv2-done');
    ok('the mission is finished by touch and the site menu is back', await page.locator('.site-header').isVisible());
    await page.context().close();
  }
  { // ---- by mouse, in English, with dragging, a device voice and a lost connection
    const page = await open('math.L01.mouse', 'en', {viewport: {width: 1280, height: 800}}, () => {
      window.__said = [];
      const voices = [{lang: 'ar-EG', localService: false, name: 'far'}, {lang: 'en-US', localService: true, name: 'near'}];
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {value: class { constructor(t) { this.text = t; } }});
      Object.defineProperty(window, 'speechSynthesis', {value: {getVoices: () => voices, speak: u => window.__said.push(u.text), cancel() {}, addEventListener() {}, removeEventListener() {}}});
    });
    const said = () => page.evaluate(() => window.__said);
    ok('nothing is read by itself', (await said()).length === 0);
    await page.getByRole('button', {name: 'Read it to me'}).click();
    await page.locator('.mv2-choice', {hasText: 'Ant'}).click();
    ok('the speaker reads the question, then the choice that is pressed', JSON.stringify(await said()) === JSON.stringify(['Pick the first math.L01.mouse', 'Ant']), await said());
    await page.context().setOffline(true); await main(page).click();
    await page.waitForSelector('[role=alert]');
    ok('a lost connection keeps the answer', await page.locator('.mv2-choice input').first().isChecked() && (await main(page).innerText()) === 'Try again');
    await page.context().setOffline(false); await main(page).click();
    await page.waitForSelector('[data-kind=right]'); await main(page).click(); await at(page, 'sort');
    const drag = async (from, to) => { const a = await from.boundingBox(), b = await to.boundingBox(); await page.mouse.move(a.x + 40, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, {steps: 8}); await page.mouse.up(); };
    for (const [w, box] of [['Ant', 'Red'], ['Bee', 'Blue'], ['Cat', 'Blue']]) await drag(card(page, w), page.locator('.mv3-bin', {hasText: box}));
    await main(page).click(); await page.waitForSelector('[data-kind=right]');
    ok('cards are sorted by dragging', true);
    await main(page).click(); await at(page, 'match');
    await card(page, 'Ant').click(); await card(page, 'One').click(); await card(page, 'Bee').click(); await card(page, 'Bee').click(); await card(page, 'Two').click();
    await main(page).click(); await page.waitForSelector('[data-kind=right]'); await main(page).click(); await at(page, 'order');
    for (const [i, w] of ['Ant', 'Bee', 'Cat'].entries()) if ((await page.locator('.mv3-order-text').allInnerTexts())[i] !== w) await drag(page.locator('.mv3-order li', {hasText: w}), page.locator('.mv3-order li').nth(i));
    ok('a list is ordered by dragging', (await page.locator('.mv3-order-text').allInnerTexts()).join() === 'Ant,Bee,Cat', await page.locator('.mv3-order-text').allInnerTexts());
    await page.context().close();
  }
  { // ---- by keyboard only, in Arabic
    const page = await open('math.L01.keys', 'ar');
    const press = async (locator, key = 'Enter') => { await locator.focus(); await page.keyboard.press(key); };
    await press(page.locator('.mv2-choice input').first(), 'Space'); await press(main(page));
    await page.waitForSelector('[data-kind=right]');
    ok('after a right answer the focus is on Next', await page.evaluate(() => document.activeElement.classList.contains('mv3-main')));
    await page.keyboard.press('Enter'); await at(page, 'sort');
    for (const [w, box] of [['ألف', 0], ['باء', 1], ['جيم', 1]]) { await press(card(page, w)); await page.locator('.mv3-drop').first().focus(); if (box) await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); }
    await press(main(page)); await page.waitForSelector('[data-kind=right]'); await page.keyboard.press('Enter'); await at(page, 'match');
    await press(card(page, 'ألف')); await press(card(page, 'واحد')); await press(card(page, 'اثنان')); await press(main(page));
    await page.waitForSelector('[data-kind=right]'); await page.keyboard.press('Enter'); await at(page, 'order');
    await arrange(page, 'حرّك لأعلى', ['ألف', 'باء', 'جيم'], b => press(b)); await press(main(page));
    await page.waitForSelector('[data-kind=right]'); await page.keyboard.press('Enter'); await at(page, 'sentence_puzzle');
    await press(card(page, 'ألف')); await press(card(page, 'باء')); await press(main(page));
    await page.waitForSelector('[data-kind=right]'); await page.keyboard.press('Enter'); await at(page, 'reflect');
    await press(page.locator('.mv2-choice input').first(), 'Space'); await press(main(page)); await page.waitForSelector('.mv2-done');
    ok('the mission is finished by keyboard only', true);
    await page.context().close();
  }
} catch (e) { ok('the run reached its end', false, e.message.slice(0, 400)); } finally { await browser.close(); app.server.close(); }
console.log(`PLAYER V3: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
