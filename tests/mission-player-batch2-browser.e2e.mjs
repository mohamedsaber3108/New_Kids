// T014 (P-34) batch 2: real browser check of the new activity types in the v2 player (band C, 390px).
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {setMissionCatalog} from '../server/engines/activities/runtime.mjs';

const bi = (ar, en) => ({ar, en});
const items = [1, 2, 3].map(n => ({id: 'i' + n, text: bi('عنصر ' + n, 'Item ' + n)}));
const mission = {
  id: 'code.L02.browser-batch2', schema_version: 2, version: 1, domain: 'code', level: 2, band: 'C', kind: 'practice',
  skill_ids: [], title: bi('متصفح', 'Browser'), objective: bi('يتعلم', 'Learn'), companion: 'codey',
  steps: [
    {n: 1, step: 'hook', say: bi('اختر', 'Pick'), activity: {type: 'odd_one_out', payload: {type: 'odd_one_out', stem: bi('أيها مختلف؟', 'Which is the odd one?'), options: [{id: 'o1', text: bi('أ', 'Cat')}, {id: 'o2', text: bi('ب', 'Car')}, {id: 'o3', text: bi('ج', 'Dog')}], multi: false}, answer_key_ref: 'k1', hints: []}},
    {n: 2, step: 'try', say: bi('قدّر', 'Estimate'), activity: {type: 'estimate', payload: {type: 'estimate', stem: bi('قدّر العدد', 'Estimate the number'), tool: {kind: 'estimate_slider', min: 0, max: 100, step: 1}}, answer_key_ref: 'k2', hints: []}},
    {n: 3, step: 'try', say: bi('رتّب', 'Order'), activity: {type: 'timeline', payload: {type: 'timeline', stem: bi('رتّب الأحداث', 'Put the events in order'), items, mode: 'order'}, answer_key_ref: 'k3', hints: []}},
    {n: 4, step: 'try', say: bi('صنّف', 'Sort'), activity: {type: 'categorize_table', payload: {type: 'categorize_table', stem: bi('صنّف', 'Sort them'), items, mode: 'bins', targets: [{id: 'i1', text: bi('أ', 'Left')}, {id: 'i2', text: bi('ب', 'Right')}]}, answer_key_ref: 'k4', hints: []}},
    {n: 5, step: 'make', say: bi('اكتب', 'Write'), activity: {type: 'write_short', payload: {type: 'write_short', stem: bi('اكتب فكرتك', 'Write your idea'), fields: [{id: 'f1', label: bi('فكرتك', 'Your idea'), kind: 'text', max_words: 6}]}, answer_key_ref: 'k5', hints: []}},
  ],
  keys: {k1: {correct_ids: ['o2'], distractor_misconceptions: {o1: 'mc.same'}}, k2: {target: 50, tolerance: 5}, k3: {solution: {order: ['i1', 'i2', 'i3']}}, k4: {solution: {bins: {i1: ['i1'], i2: ['i2', 'i3']}}}, k5: {rubric: ['one idea', 'a reason']}},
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
await call('/api/auth/register', {method: 'POST', body: {email: 'mv2b@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'mv2b@example.test').id;
await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
const g = (await call('/api/auth/login', {method: 'POST', body: {email: 'mv2b@example.test', password: 'Guardian-Password-123'}})).cookie;
const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'MV2 Kid B', ageYear: 12}})).data.id;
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
  await page.goto(base + '/app/missions/v2/code.L02.browser-batch2', {waitUntil: 'networkidle'});
  await page.waitForSelector('.mv2', {timeout: 15000});
  const stem = () => page.locator('.mv2-stem').innerText();
  const check = async () => { await page.getByRole('button', {name: 'Check'}).click(); await page.waitForTimeout(500); };
  ok('odd one out shows its options as radios', await page.locator('input[type=radio]').count() === 3);
  await page.getByLabel('Cat').check(); await check();
  ok('a wrong odd one out keeps the child on the step', (await stem()).includes('odd one'));
  await page.getByLabel('Car').check(); await check();
  ok('the right odd one out advances to the estimate', (await stem()).includes('Estimate the number'));
  const number = page.locator('input[type=number]');
  await number.fill('50');
  ok('estimate: the number input keeps the value and the slider follows', await number.inputValue() === '50' && await page.locator('input[type=range]').inputValue() === '50');
  await check();
  ok('estimate inside the tolerance advances to the timeline', (await stem()).includes('events in order'));
  ok('timeline has keyboard buttons and no drag', await page.getByRole('button', {name: /Move up/}).count() >= 3);
  const listOrder = () => page.locator('.mv2-order li > span:first-child').allInnerTexts();
  const before = await listOrder();
  ok('timeline starts in a shuffled order, not the authored one', before.join(',') !== 'Item 1,Item 2,Item 3', before);
  const want = ['Item 1', 'Item 2', 'Item 3'];
  for (let place = 0; place < want.length; place++) {
    let now = await listOrder();
    while (now.indexOf(want[place]) > place) {
      await page.getByRole('button', {name: 'Move up: ' + want[place]}).click();
      now = await listOrder();
    }
  }
  ok('timeline can be put right with the buttons only', (await listOrder()).join(',') === want.join(','), await listOrder());
  await check();
  ok('the right timeline advances to the sort step', (await stem()).includes('Sort them'));
  const selects = page.locator('select');
  ok('categorize: one select per item, keyboard reachable', await selects.count() === 3);
  const bin = (name, target) => page.locator('label', {hasText: name}).locator('select').selectOption({label: target});
  await bin('Item 1', 'Left');
  await bin('Item 2', 'Right');
  await bin('Item 3', 'Right');
  await check();
  ok('the right sort advances to the writing step', (await stem()).includes('Write your idea'));
  const area = page.locator('textarea');
  ok('write_short has a labelled textarea and the privacy note', await area.count() === 1 && (await page.locator('.mv2-privacy').count()) === 1);
  await area.fill('My idea');
  ok('write_short keeps typed text', await area.inputValue() === 'My idea');
  await check();
  ok('the mission completes after the writing step', await page.locator('.mv2-done').isVisible());
  ok('no horizontal overflow at 390px', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await context.close();
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
  setMissionCatalog([]);
}
console.log(`MISSION PLAYER BATCH 2: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
