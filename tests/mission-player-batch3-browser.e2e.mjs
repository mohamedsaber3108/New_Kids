// T014 (P-34) batch 3: real browser check of the puzzle types in the v2 player (band C, 390px).
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {setMissionCatalog} from '../server/engines/activities/runtime.mjs';

const bi = (ar, en) => ({ar, en});
const piece = (n, en) => ({id: 'i' + n, text: bi('قطعة ' + n, en)});
const mission = {
  id: 'code.L02.browser-batch3', schema_version: 2, version: 1, domain: 'code', level: 2, band: 'C', kind: 'practice',
  skill_ids: [], title: bi('متصفح', 'Browser'), objective: bi('يتعلم', 'Learn'), companion: 'codey',
  steps: [
    {n: 1, step: 'hook', say: bi('ركّب', 'Build'), activity: {type: 'sentence_puzzle', payload: {type: 'sentence_puzzle', stem: bi('ركّب الجملة', 'Build the sentence'), palette: [piece(1, 'The'), piece(2, 'cat'), piece(3, 'sleeps'), piece(4, 'purple')], slots: 3}, answer_key_ref: 'k1', hints: [bi('فكّر', 'Think')]}},
    {n: 2, step: 'try', say: bi('رتّب', 'Order'), activity: {type: 'parsons', payload: {type: 'parsons', stem: bi('رتّب الأسطر', 'Order the lines'), items: [piece(1, 'x = 2'), piece(2, 'y = x + 1'), piece(3, 'print(y)')], mode: 'order'}, answer_key_ref: 'k2', hints: [bi('فكّر', 'Think')]}},
    {n: 3, step: 'try', say: bi('ركّب', 'Equation'), activity: {type: 'equation_build', payload: {type: 'equation_build', stem: bi('ركّب معادلة', 'Build an equation'), palette: [piece(1, '2'), piece(2, '+'), piece(3, '3'), piece(4, '='), piece(5, '5')], slots: 5}, answer_key_ref: 'k4', hints: [bi('فكّر', 'Think')]}},
    {n: 4, step: 'try', say: bi('أكمل', 'Pattern'), activity: {type: 'pattern_build', payload: {type: 'pattern_build', stem: bi('أكمل النمط', 'Complete the pattern'), palette: [piece(1, 'red'), piece(2, 'blue'), piece(3, 'green')], slots: 2}, answer_key_ref: 'k5', hints: [bi('فكّر', 'Think')]}},
    {n: 5, step: 'try', say: bi('توقع', 'Predict'), activity: {type: 'predict_output', payload: {type: 'predict_output', stem: bi('ماذا يطبع؟', 'What does it print?'), surface: 'python', starter: 'x = 2\ny = x + 1\nprint(y)', visible_tests: [{input: 'x = 5', expected: '6'}]}, answer_key_ref: 'k3', hints: [bi('فكّر', 'Think')]}},
  ],
  keys: {k1: {solution: ['i1', 'i2', 'i3'], distractor_ids: ['i4']}, k2: {solution: {order: ['i1', 'i2', 'i3']}}, k3: {hidden_tests: [{expected: '3'}]}, k4: {solution: ['i1', 'i2', 'i3', 'i4', 'i5']}, k5: {solution: ['i1', 'i2']}},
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
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
await call('/api/auth/register', {method: 'POST', body: {email: 'mv2c@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'mv2c@example.test').id;
await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
const g = (await call('/api/auth/login', {method: 'POST', body: {email: 'mv2c@example.test', password: 'Guardian-Password-123'}})).cookie;
const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'MV2 Kid C', ageYear: 12}})).data.id;
const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
await call('/api/learner/preferences', {method: 'POST', cookie: kid, body: {language: 'en', interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}});
await call('/api/placement', {method: 'POST', cookie: kid, body: {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}});
const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  const context = await browser.newContext({viewport: {width: 390, height: 900}});
  await context.addCookies([{name: 'kids_session', value: kid.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  const page = await context.newPage();
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await page.goto(base + '/app/missions/v2/code.L02.browser-batch3', {waitUntil: 'networkidle'});
  await page.waitForSelector('.mv2', {timeout: 15000});
  const stem = () => page.locator('.mv2-stem').innerText();
  const check = async () => { await page.getByRole('button', {name: 'Check'}).click(); await page.waitForTimeout(500); };
  const slot = (n, label) => page.locator('label', {hasText: 'Slot ' + n + ' /'}).locator('select').selectOption({label});
  ok('the sentence puzzle has one select per slot', await page.locator('select').count() === 3);
  ok('the pieces are not offered in the solved order', (await page.locator('select').first().locator('option').allInnerTexts()).slice(1).join(',') !== 'The,cat,sleeps');
  await slot(1, 'purple'); await slot(2, 'cat'); await slot(3, 'sleeps'); await check();
  ok('a wrong piece keeps the child on the step', (await stem()).includes('Build the sentence'));
  await slot(1, 'The');
  const second = await page.locator('label', {hasText: 'Slot 2 /'}).locator('select option').allInnerTexts();
  ok('a piece already placed is not offered twice', !(await page.locator('label', {hasText: 'Slot 2 /'}).locator('select option').allInnerTexts()).includes('The') && second.includes('cat'));
  await check();
  ok('the right sentence advances to the code order step', (await stem()).includes('Order the lines'));
  const listOrder = () => page.locator('.mv2-order li > span:first-child').allInnerTexts();
  const want = ['x = 2', 'y = x + 1', 'print(y)'];
  for (let place = 0; place < want.length; place++) {
    let now = await listOrder();
    while (now.indexOf(want[place]) > place) { await page.getByRole('button', {name: 'Move up: ' + want[place]}).click(); now = await listOrder(); }
  }
  ok('code lines can be ordered with the buttons only', (await listOrder()).join('|') === want.join('|'), await listOrder());
  await check();
  ok('the right order advances to the equation', (await stem()).includes('Build an equation'));
  const eqSlot = (n, label) => page.locator('label', {hasText: 'Slot ' + n + ' /'}).locator('select').selectOption({label});
  for (const [n, label] of [[1, '5'], [2, '='], [3, '2'], [4, '+'], [5, '3']]) await eqSlot(n, label);
  await check();
  ok('5 = 2 + 3 is accepted although the key lists 2 + 3 = 5', (await stem()).includes('Complete the pattern'));
  await eqSlot(1, 'red'); await eqSlot(2, 'blue'); await check();
  ok('the pattern step advances to the prediction', (await stem()).includes('What does it print?'));
  ok('the code is shown as text and nothing is run', (await page.locator('pre').innerText()).includes('print(y)') && (await page.getByText('Nothing is run').count()) === 1);
  ok('a visible example shows its input and never its expected output', (await page.locator('ul').innerText()).includes('x = 5') && !(await page.locator('.mv2').innerText()).includes('-> 6'));
  const box = page.locator('textarea');
  await box.fill('4'); await check();
  ok('a wrong prediction keeps the child on the step', (await stem()).includes('What does it print?'));
  await box.fill('3'); await check();
  ok('the mission completes after the right prediction', await page.locator('.mv2-done').isVisible());
  ok('no horizontal overflow at 390px', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await context.close();
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
  setMissionCatalog([]);
}
console.log(`MISSION PLAYER BATCH 3: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
