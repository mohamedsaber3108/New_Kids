// T015 (P-22): real browser check of the admin CMS. An API-created draft is opened, edited and moved through review in the browser,
// and the learner preview is checked without answer keys. A guardian cannot open the page.
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';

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
await call('/api/auth/register', {method: 'POST', body: {email: 'cmsb@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'cmsb@example.test').id;
await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
const guardian = (await call('/api/auth/login', {method: 'POST', body: {email: 'cmsb@example.test', password: 'Guardian-Password-123'}})).cookie;
await call('/api/admin/content', {method: 'POST', cookie: admin, body: {id: 'browser-draft', kind: 'activity', titleAr: 'مسودة', titleEn: 'Browser draft', payload: {type: 'choose_one', questions: [{en: 'Q', answer: 1}]}}});

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
try {
  const adminCtx = await browser.newContext({viewport: {width: 1280, height: 900}});
  await adminCtx.addCookies([{name: 'kids_session', value: admin.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  const page = await adminCtx.newPage();
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(() => localStorage.setItem('usamkids-lang', 'en'));
  await page.goto(base + '/admin/content', {waitUntil: 'networkidle'});
  await page.waitForSelector('.admin-cms', {timeout: 15000});
  await page.getByRole('button', {name: /Browser draft/}).click();
  await page.waitForSelector('.cms-form');
  ok('the item opens with its status and version', (await page.locator('.cms-editor > p').first().innerText()).match(/Draft|مسودة/) && (await page.locator('.cms-editor > p').first().innerText()).includes('v1'));
  await page.locator('.cms-form label:has-text("English title") input').fill('Edited in the browser');
  await page.getByRole('button', {name: 'Save draft'}).click();
  await page.waitForSelector('.form-success');
  const stored = app.db.prepare("SELECT title_en FROM content_items WHERE id='browser-draft'").get();
  ok('the edit is saved on the server', stored.title_en === 'Edited in the browser', stored);
  await page.getByRole('button', {name: /Pedagogy review|مراجعة تربوية/}).click();
  await page.waitForFunction(() => /Pedagogy review|مراجعة تربوية/.test(document.querySelector('.cms-editor > p')?.textContent || ''));
  ok('status names are words, not raw codes', !(await page.locator('.admin-cms').innerText()).includes('PEDAGOGY_REVIEW'));
  ok('the workflow moves to pedagogy review', app.db.prepare("SELECT status FROM content_items WHERE id='browser-draft'").get().status === 'PEDAGOGY_REVIEW');
  ok('a reviewed item can no longer be saved as a draft', await page.getByRole('button', {name: 'Save draft'}).isDisabled());
  await page.getByRole('button', {name: 'Preview', exact: true}).click();
  await page.waitForSelector('.cms-preview pre');
  const previewText = await page.locator('.cms-preview pre').innerText();
  ok('the learner preview has no answer key', previewText.includes('"questions"') && !previewText.includes('"answer"'), previewText);
  ok('no horizontal overflow at 1280', await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  await adminCtx.close();

  const guardianCtx = await browser.newContext({viewport: {width: 390, height: 900}});
  await guardianCtx.addCookies([{name: 'kids_session', value: guardian.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  const gp = await guardianCtx.newPage();
  const cmsStatuses = [];
  gp.on('response', r => { if (r.url().includes('/api/admin/content')) cmsStatuses.push(r.status()); });
  await gp.goto(base + '/admin/content', {waitUntil: 'networkidle'});
  await gp.waitForTimeout(800);
  ok('a guardian does not get the CMS', await gp.locator('.admin-cms').count() === 0);
  ok('a guardian sees a refusal page instead', await gp.locator('.empty h1, .empty, [role=alert]').count() > 0 && await gp.locator('.admin-cms, textarea').count() === 0);
  ok('a guardian never gets CMS data from the API', !cmsStatuses.includes(200));
  await guardianCtx.close();
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log(`CMS: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
