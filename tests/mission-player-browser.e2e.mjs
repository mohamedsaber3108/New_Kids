// T014 (P-34): real browser check of the v2 player: choose, type, skip reflection, complete.
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';
import {setMissionCatalog} from '../server/engines/activities/runtime.mjs';

const mission = {
  id: 'code.L02.browser-mission', schema_version: 2, version: 1, domain: 'code', level: 2, band: 'A', kind: 'practice',
  skill_ids: [], title: {ar: 'متصفح', en: 'Browser'}, objective: {ar: 'يتعلم', en: 'Learn'}, companion: 'codey',
  steps: [
    {n: 1, step: 'hook', say: {ar: 'اختر', en: 'Pick'}, activity: {type: 'choose_one', payload: {type: 'choose_one', stem: {ar: 'اختر الإجابة', en: 'Pick the answer'}, options: [{id: 'o1', text: {ar: 'صح', en: 'Right'}}, {id: 'o2', text: {ar: 'خطأ', en: 'Wrong'}}], multi: false}, answer_key_ref: 'k1', hints: [{ar: 'فكّر', en: 'Think'}]}},
    {n: 2, step: 'try', say: {ar: 'صح أم خطأ', en: 'True or false'}, activity: {type: 'true_false_why', payload: {type: 'true_false_why', stem: {ar: 'هل هذا صحيح؟', en: 'Is it true?'}, options: [{id: 'true', text: {ar: 'صح', en: 'True'}}, {id: 'false', text: {ar: 'خطأ', en: 'False'}}], multi: false, why_options: [{id: 'w1', text: {ar: 'لأنه صحيح', en: 'Because it is right'}}, {id: 'w2', text: {ar: 'لأنه سهل', en: 'Because it is easy'}}]}, answer_key_ref: 'k2'}},
    {n: 3, step: 'try', say: {ar: 'رتّب', en: 'Order'}, activity: {type: 'order', payload: {type: 'order', stem: {ar: 'رتّب الأرقام', en: 'Put the numbers in order'}, items: [{id: 'i1', text: {ar: 'واحد', en: 'One'}}, {id: 'i2', text: {ar: 'اثنان', en: 'Two'}}, {id: 'i3', text: {ar: 'ثلاثة', en: 'Three'}}], mode: 'order'}, answer_key_ref: 'k3'}},
    {n: 4, step: 'try', say: {ar: 'املأ', en: 'Fill'}, activity: {type: 'cloze', payload: {type: 'cloze', stem: {ar: 'اكتب الكلمة', en: 'Type the word'}, fields: [{id: 'f1', label: {ar: 'الكلمة', en: 'Word'}, kind: 'text'}]}, answer_key_ref: 'k4'}},
    {n: 5, step: 'reflect', say: {ar: 'تأمل', en: 'Reflect'}, activity: {type: 'reflect', payload: {type: 'reflect', stem: {ar: 'ماذا تعلمت؟', en: 'What did you learn?'}, mode: 'reflect_text'}, answer_key_ref: 'k5'}},
  ],
  keys: {k1: {correct_ids: ['o1']}, k2: {answer: true, correct_why_id: 'w1'}, k3: {solution: {order: ['i1', 'i2', 'i3']}}, k4: {blanks: {f1: 'Paris'}}, k5: {rubric: ['anything']}},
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
await call('/api/auth/register', {method: 'POST', body: {email: 'mv2@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'mv2@example.test').id;
await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
const g = (await call('/api/auth/login', {method: 'POST', body: {email: 'mv2@example.test', password: 'Guardian-Password-123'}})).cookie;
const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'MV2 Kid', ageYear: 12}})).data.id;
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
  await page.goto(base + '/app/missions/v2/code.L02.browser-mission', {waitUntil: 'networkidle'});
  await page.waitForSelector('.mv2', {timeout: 15000});
  ok('the stem is shown', (await page.locator('.mv2-stem').innerText()).includes('Pick the answer'));
  ok('band A step has no textarea', await page.locator('textarea').count() === 0);
  await page.getByRole('button', {name: 'Hint'}).click();
  await page.waitForSelector('.mv2-hint');
  ok('hint is shown and the hint button is gone at the last rung', (await page.locator('.mv2-hint').innerText()).includes('Think') && await page.getByRole('button', {name: 'Hint'}).count() === 0);
  await page.reload({waitUntil: 'networkidle'});
  await page.waitForSelector('.mv2');
  ok('hint text is restored after reload', (await page.locator('.mv2-hint').innerText()).includes('Think'));
  await page.locator('.mv2-choice input[type=radio]').nth(1).check();
  await page.getByRole('button', {name: 'Check'}).click();
  await page.waitForSelector('.mv2-feedback, .mv2-error', {timeout: 10000});
  ok('wrong answer keeps the child on the same step', (await page.locator('.mv2-stem').innerText()).includes('Pick the answer') && await page.locator('.mv2-progress').innerText().then(t => t.includes('1 /')));
  await page.locator('.mv2-choice input[type=radio]').first().check();
  await page.getByRole('button', {name: 'Check'}).click();
  await page.waitForSelector('text=Is it true?');
  ok('choose_one answer shape is accepted and advances', await page.locator('.mv2-stem').innerText() === 'Is it true?');
  await page.locator('input[name=tf]').first().check();
  await page.locator('input[name=true_false_why_reason]').first().check();
  await page.getByRole('button', {name: 'Check'}).click();
  await page.waitForSelector('text=Put the numbers in order');
  ok('true_false_why reason is accepted', (await page.locator('.mv2-stem').innerText()) === 'Put the numbers in order');
  for (const [i, target] of ['One', 'Two', 'Three'].entries()) {
    let j = (await page.locator('.mv2-order li > span:first-child').allInnerTexts()).indexOf(target);
    while (j > i) { await page.getByRole('button', {name: 'Move up: ' + target}).click(); j--; }
  }
  await page.getByRole('button', {name: 'Check'}).click();
  await page.waitForSelector('text=Type the word');
  ok('order answer shape is accepted and advances', (await page.locator('.mv2-stem').innerText()) === 'Type the word');
  const field = page.locator('.mv2-fields input').first();
  await field.fill('Paris');
  ok('cloze input keeps typed text', await field.inputValue() === 'Paris', await field.inputValue());
  await page.getByRole('button', {name: 'Check'}).click();
  await page.waitForSelector('text=What did you learn?');
  ok('band A reflect shows faces and no textarea', await page.locator('textarea').count() === 0 && await page.locator('input[name=reflect_face]').count() === 3);
  await page.getByRole('button', {name: 'Skip for now'}).click();
  await page.getByRole('button', {name: 'Check'}).click();
  await page.waitForSelector('.mv2-done', {timeout: 15000});
  ok('reflection can be skipped and the mission completes', await page.locator('.mv2-done').isVisible() && (await page.locator('.mv2-done h2').innerText()).includes('Mission complete'));
  await context.close();
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
  setMissionCatalog([]);
}
console.log(`MISSION PLAYER: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
