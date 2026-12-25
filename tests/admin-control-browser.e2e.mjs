// T016 (P-63): real browser check of the control center: 14 sections by role, Ctrl+K palette, keyboard path, the vault page
// (a saved value is never shown), AR/EN with RTL, 390px and 1280px.
import {randomBytes} from 'node:crypto';
import {chromium} from 'playwright';
import {createApp} from '../server/app.mjs';

const PW = 'Admin-Password-Long-123';
const SECRET = 'sk-live-BrowserSecret998877';
const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: PW, vaultKey: randomBytes(32)});
await new Promise(r => app.server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + app.server.address().port;
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
  return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + ' -> ' + JSON.stringify(detail)); } };
const hash = app.db.prepare("SELECT password_hash FROM users WHERE email='admin@example.test'").get().password_hash;
const staff = async role => {
  const email = 'staff-' + role.toLowerCase() + '@example.test';
  app.db.prepare('INSERT OR IGNORE INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('u-' + role, 'ADMIN', email, hash, role, new Date().toISOString());
  app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run('u-' + role, role, 'x', new Date().toISOString());
  return (await call('/api/auth/login', {method: 'POST', body: {email, password: PW}})).cookie;
};
const moderatorSession = async () => {
  app.db.prepare('INSERT OR IGNORE INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('u-mod', 'MODERATOR', 'mod-ui@example.test', hash, 'Mod', new Date().toISOString());
  return (await call('/api/auth/login', {method: 'POST', body: {email: 'mod-ui@example.test', password: PW}})).cookie;
};
const owner = await staff('OWNER'), adminRole = await staff('ADMIN'), lead = await staff('CONTENT_LEAD');

const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
const open = async (cookie, {lang = 'en', width = 1280, reducedMotion = 'no-preference'} = {}) => {
  const ctx = await browser.newContext({viewport: {width, height: 900}, reducedMotion});
  await ctx.addCookies([{name: 'kids_session', value: cookie.split('=')[1], url: base, httpOnly: true, sameSite: 'Lax'}]);
  const page = await ctx.newPage();
  await page.goto(base + '/', {waitUntil: 'networkidle'});
  await page.evaluate(l => localStorage.setItem('usamkids-lang', l), lang);
  return {ctx, page};
};
try {
  // ---- the owner ----
  let {ctx, page} = await open(owner);
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.admin-control .ctl-nav', {timeout: 15000});
  ok('the sidebar lists the 14 sections', await page.locator('.ctl-nav ol > li').count() === 14);
  ok('every section of the owner that has a page is a button, the others say what they wait for', await page.locator('.ctl-nav ol > li button.ctl-section').count() === 11 && (await page.locator('.ctl-nav .is-off small').first().innerText()).includes('soon P-64'));
  ok('the role is shown', (await page.locator('.ctl-main').innerText()).includes('OWNER'));
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[cmdk-input]', {timeout: 5000});
  ok('Ctrl+K opens the palette with the search box focused', await page.evaluate(() => document.activeElement?.hasAttribute('cmdk-input')));
  await page.keyboard.type('Providers');
  ok('the palette filters by name', await page.locator('[cmdk-item]').count() === 1 && (await page.locator('[cmdk-item]').innerText()).includes('Providers'));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.ctl-table', {timeout: 10000});
  ok('Enter opens the vault page', page.url().endsWith('/admin/control/secrets'));
  ok('the palette is closed after choosing', await page.locator('[cmdk-input]').count() === 0);
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[cmdk-input]');
  const insidePalette = () => page.evaluate(() => !!document.activeElement?.closest('.ctl-palette'));
  let trapped = true;
  for (let i = 0; i < 6; i++) { await page.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab'); trapped = trapped && await insidePalette(); }
  ok('Tab and Shift+Tab stay inside the open palette', trapped);
  await page.keyboard.press('Escape');
  ok('Escape closes the palette', await page.locator('[cmdk-input]').count() === 0);

  // the vault page: confirm identity, save a value, never see it again
  ok('saving is blocked until the identity is confirmed', await page.getByRole('button', {name: 'Save'}).isDisabled());
  await page.locator('input[type=password]').first().fill(PW);
  await page.getByRole('button', {name: 'Confirm'}).click();
  await page.waitForSelector('text=Identity confirmed', {timeout: 10000});
  await page.getByLabel('Name', {exact: true}).fill('api_key');
  await page.getByLabel('Value', {exact: true}).fill(SECRET);
  await page.getByRole('button', {name: 'Save'}).click();
  await page.waitForSelector('.ctl-table tbody tr td:has-text("api_key")', {timeout: 10000});
  const text = await page.locator('body').innerText();
  ok('the saved value shows its last 4 characters only', text.includes('…' + SECRET.slice(-4)) && !text.includes(SECRET) && !text.includes('BrowserSecret'));
  ok('the value box is empty after saving', await page.getByLabel('Value', {exact: true}).inputValue() === '');
  await page.reload({waitUntil: 'networkidle'});
  ok('after a reload the value is still not in the page or in the page source', !(await page.content()).includes('BrowserSecret998877'));
  ok('every table action has an accessible name with the secret name', await page.getByRole('button', {name: /Test connection ai api_key v1/}).count() === 1);
  await page.getByRole('button', {name: /Test connection ai api_key v1/}).click();
  await page.waitForSelector('text=no test for this provider', {timeout: 10000});
  ok('a provider without a test says so', await page.locator('text=no test for this provider').count() === 1);
  ok('no horizontal overflow at 1280', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await ctx.close();

  // ---- the keyboard only path and reduced motion ----
  ({ctx, page} = await open(owner, {reducedMotion: 'reduce'}));
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-nav');
  await page.locator('.ctl-search').focus();
  await page.keyboard.press('Tab');
  ok('Tab moves from the search button to the first section', await page.evaluate(() => document.activeElement?.classList.contains('ctl-section')));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  ok('Enter on a section goes to its page (the live overview is the first section)', page.url().endsWith('/admin/control/live'));
  await ctx.close();

  // ---- the control flags (a separate top-role session, so the vault page above still starts without a step-up) ----
  {
    const second = await staff('SUPER_ADMIN');
    ({ctx, page} = await open(second));
    await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
    await page.waitForSelector('.ctl-flags', {timeout: 15000});
  ok('control flags: nineteen switches, all off, and they are locked until the identity is confirmed', await page.locator('.ctl-flags li').count() === 19 && await page.locator('.ctl-flags [role=switch][aria-checked=true]').count() === 0 && await page.locator('.ctl-flags [role=switch]').first().isDisabled());
  await page.locator('.ctl-main input[type=password]').first().fill(PW);
  await page.getByRole('button', {name: 'Confirm'}).click();
  await page.waitForSelector('text=Identity confirmed', {timeout: 10000});
  page.once('dialog', d => d.accept());
  await page.getByRole('switch', {name: 'Run automation rules by themselves'}).click();
  await page.waitForSelector('[role=switch][aria-checked=true]', {timeout: 10000});
  ok('control flags: a switch turns a flag on after the step-up and a confirmation', app.db.prepare("SELECT enabled FROM feature_flags WHERE key='AUTOMATION_ENABLED'").get().enabled === 1);
  app.db.prepare("UPDATE feature_flags SET enabled=0 WHERE key='AUTOMATION_ENABLED'").run();
    await ctx.close();
  }

  // ---- T017: live overview, engine room, automation ----
  ({ctx, page} = await open(owner));
  const seedKid = () => { const at = new Date().toISOString(), gid = 'g-live', lid = 'l-live'; app.db.prepare('INSERT OR IGNORE INTO users(id,role,email,password_hash,display_name,guardian_approved_at,created_at) VALUES(?,?,?,?,?,?,?)').run(gid, 'GUARDIAN', 'live@example.test', 'x', 'Live Parent', at, at); app.db.prepare('INSERT OR IGNORE INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES(?,?,?,?,?,?)').run(lid, gid, 'LiveNickname', '10-12', 10, at); app.db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,duration_ms,dedupe_key) VALUES(?,?,?,'answered','mission','m1',60000,?)").run('ev-' + Math.random(), lid, at, 'd-' + Math.random()); };
  seedKid();
  app.db.prepare("INSERT INTO alerts(id,kind,severity,engine_id,params_json,dedupe_key,created_at) VALUES('alert-11111111','error_spike','warning','E23','{\"errors\":6}','ui1',?)").run(new Date().toISOString());
  await page.goto(base + '/admin/control/live', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-stats', {timeout: 15000});
  ok('live overview: eight numbers and the chart', await page.locator('.ctl-stat').count() === 8 && await page.locator('svg[role=img]').count() === 1);
  ok('live overview: a group under five shows no number', (await page.locator('.ctl-stat', {hasText: 'Active children now'}).innerText()).includes('Fewer than 5'));
  ok('live overview: no child name or id in the page', !(await page.content()).includes('LiveNickname') && !(await page.content()).includes('l-live') && !(await page.content()).includes('Live Parent'));
  ok('live overview: the alert is listed in words', (await page.locator('.ctl-alerts').innerText()).includes('spike of errors'));
  await page.getByRole('button', {name: /Acknowledge alert/}).click();
  await page.waitForSelector('text=No open alerts', {timeout: 10000});
  ok('live overview: acknowledging removes the alert', await page.locator('.ctl-alert').count() === 0);
  await page.getByRole('spinbutton', {name: 'Errors that raise an alert'}).fill('9');
  await page.getByRole('button', {name: /Save Errors that raise an alert/}).click();
  await page.waitForSelector('text=The threshold is saved', {timeout: 10000});
  ok('live overview: a threshold can be changed', app.db.prepare("SELECT value FROM alert_thresholds WHERE key='error_spike_count'").get().value === 9);
  ok('live overview: no horizontal overflow at 1280', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  await page.goto(base + '/admin/control/engines', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-engines', {timeout: 15000});
  ok('engine room: a card for each of the 35 engines', await page.locator('.ctl-engine').count() === 35);
  await page.locator('.ctl-engine-btn', {hasText: 'Live Socratic tutor'}).focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.ctl-detail', {timeout: 10000});
  ok('engine room: the keyboard opens the detail with the documented fallback and the enforced note', (await page.locator('.ctl-detail').innerText()).includes('approved hint ladder') && (await page.locator('.ctl-detail').innerText()).includes('Applied now in the app'));
  ok('engine room: pause needs a reason first', await page.getByRole('button', {name: 'Pause'}).isDisabled());
  await page.getByLabel('Reason (written to the audit log)').fill('drill from the browser test');
  await page.getByRole('button', {name: 'Pause'}).click();
  await page.waitForSelector('text=The engine is paused', {timeout: 10000});
  ok('engine room: the engine is paused in the database and on the card', app.db.prepare("SELECT enabled FROM engine_state WHERE engine_id='E17'").get().enabled === 0 && (await page.locator('.ctl-engine.is-paused').count()) === 1);
  await page.getByLabel('Reason (written to the audit log)').fill('drill finished in the browser');
  await page.getByRole('button', {name: 'Resume'}).click();
  await page.waitForSelector('text=The engine is running again', {timeout: 10000});
  ok('engine room: resume works', app.db.prepare("SELECT enabled FROM engine_state WHERE engine_id='E17'").get().enabled === 1);
  await page.getByLabel('Reason (written to the audit log)').fill('first config in the browser');
  await page.getByLabel(/Errors in one hour that pause it/).fill('4');
  await page.getByRole('button', {name: 'Save a new version'}).click();
  await page.waitForSelector('text=A new config version is saved', {timeout: 10000});
  ok('engine room: a config version is saved and listed', app.db.prepare("SELECT count(*) AS n FROM engine_config_versions WHERE engine_id='E17'").get().n === 1 && await page.locator('.ctl-history li').count() === 1);
  ok('engine room: no horizontal overflow at 1280', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  await page.goto(base + '/admin/control/automation', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-rules', {timeout: 15000});
  await page.getByLabel('Name', {exact: true}).fill('Spike watch UI');
  await page.getByRole('button', {name: 'Make the rule'}).click();
  await page.waitForSelector('.ctl-rule', {timeout: 10000});
  ok('automation: the rule is made and cannot be switched on before a try-out', await page.getByRole('button', {name: /Switch on the rule/}).isDisabled());
  await page.getByRole('button', {name: /Try the rule without doing anything/}).click();
  await page.waitForSelector('.ctl-dry', {timeout: 10000});
  ok('automation: the dry-run reports and changes nothing', (await page.locator('.ctl-dry').innerText()).includes('Try-out result') && app.db.prepare('SELECT count(*) AS n FROM alerts WHERE acked_at IS NULL').get().n === 0);
  await page.getByRole('button', {name: /Switch on the rule/}).click();
  await page.waitForSelector('text=The rule is on', {timeout: 10000});
  ok('automation: after the try-out the rule can be switched on', app.db.prepare('SELECT enabled FROM automation_rules').get().enabled === 1);
  ok('automation: no horizontal overflow at 1280', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await ctx.close();

  // ---- T018: the generator registry and the coverage gate ----
  ({ctx, page} = await open(owner));
  await page.goto(base + '/admin/control/generators', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-matrix', {timeout: 15000});
  ok('generators: a matrix of 7 domains and 4 bands, every cell red while no generator is switched on', await page.locator('.ctl-matrix tbody tr').count() === 7 && await page.locator('.ctl-matrix td.is-red').count() === 28 && await page.locator('.ctl-matrix td.is-green').count() === 0);
  ok('generators: the 11 shipped generators are listed, all off and not run, and the totals say 0 of 168', await page.locator('table.ctl-table:has(caption:text("Generators")) tbody tr').count() === 11 && (await page.locator('.ctl-main').innerText()).includes('gen.math.place_value') && !(await page.locator('.ctl-main').innerText()).includes('No generator is registered yet') && await page.locator('table.ctl-table:has(caption:text("Generators")) tbody button', {hasText: 'Switch on'}).first().isDisabled() && (await page.locator('[role=status]', {hasText: 'Green levels'}).innerText()).includes('0 / 168'));
  ok('generators: the gate of a level lists its missing skills and types', (await page.locator('.ctl-gate').innerText()).includes('a batch is refused') && (await page.locator('.ctl-gate').innerText()).includes('math.L01.s1'));
  await page.getByLabel(/Level/).fill('7');
  await page.getByLabel('Domain').selectOption('life');
  await page.waitForFunction(() => document.querySelector('.ctl-gate')?.innerText.includes('situation'), null, {timeout: 10000});
  ok('generators: another level and domain shows its own mandatory types (situation x2 for life)', (await page.locator('.ctl-gate').innerText()).includes('situation ×2'));
  ok('generators: no horizontal overflow at 1280', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await ctx.close();

  // ---- ADMIN: no vault, no prices ----
  ({ctx, page} = await open(adminRole));
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-nav');
  ok('ADMIN: the providers and plans sections are not available for this role', (await page.locator('.ctl-nav li', {hasText: 'Providers and keys'}).innerText()).includes('not for your role') && (await page.locator('.ctl-nav li', {hasText: 'Plans and prices'}).innerText()).includes('not for your role'));
  await page.goto(base + '/admin/control/secrets', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-main');
  await page.waitForTimeout(500);
  ok('ADMIN: opening the vault page directly shows a refusal and no table rows', (await page.locator('.ctl-main [role=alert]').first().innerText()).length > 0 && await page.locator('.ctl-table tbody tr td:has-text("api_key")').count() === 0);
  await ctx.close();

  // ---- a moderator reaches the security page (own two-factor) and nothing else of the control center ----
  ({ctx, page} = await open(await moderatorSession()));
  await page.goto(base + '/admin/control/security', {waitUntil: 'networkidle'});
  await page.waitForSelector('text=My account security', {timeout: 15000});
  ok('MODERATOR: the security page opens and offers to start two-factor', await page.getByRole('button', {name: 'Start'}).count() === 1 && await page.getByLabel('Password').count() >= 1);
  await page.goto(base + '/admin/control/secrets', {waitUntil: 'networkidle'});
  ok('MODERATOR: the vault page is not available', await page.locator('.ctl-table').count() === 0);
  await ctx.close();

  // ---- CONTENT_LEAD sees only content sections ----
  ({ctx, page} = await open(lead));
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-nav');
  ok('CONTENT_LEAD: only the content sections, the generator registry and the overview are open', await page.locator('.ctl-nav ol > li button.ctl-section').count() === 3);
  await ctx.close();

  // ---- Arabic, RTL, 390px ----
  ({ctx, page} = await open(owner, {lang: 'ar', width: 390}));
  await page.goto(base + '/admin/control', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-nav');
  ok('Arabic labels and right to left', (await page.locator('.ctl-nav ol > li').first().innerText()).includes('النظرة العامة') && await page.evaluate(() => getComputedStyle(document.querySelector('.admin-control')).direction === 'rtl'));
  ok('no horizontal overflow at 390', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.goto(base + '/admin/control/engines', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-engines', {timeout: 15000});
  await page.locator('.ctl-engine-btn').first().click();
  await page.waitForSelector('.ctl-detail');
  ok('engine room in Arabic at 390: right to left and no horizontal overflow', await page.evaluate(() => getComputedStyle(document.querySelector('.admin-control')).direction === 'rtl' && document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.goto(base + '/admin/control/live', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-stats');
  ok('live overview in Arabic at 390: no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.goto(base + '/admin/control/generators', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-matrix');
  ok('generators in Arabic at 390: right to left and no horizontal overflow', await page.evaluate(() => getComputedStyle(document.querySelector('.admin-control')).direction === 'rtl' && document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.goto(base + '/admin/control/automation', {waitUntil: 'networkidle'});
  await page.waitForSelector('.ctl-rules');
  ok('automation in Arabic at 390: no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await ctx.close();
} finally {
  await browser.close();
  await new Promise(r => app.server.close(() => { app.db.close(); r(); }));
}
console.log(`ADMIN CONTROL: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
