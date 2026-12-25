// node --test reference/reference.test.mjs   (Node 22 or later)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {minorToDecimal, convertFromUsd, priceFor, familyTotal, rateDecision} from './money.mjs';
import {valueOf, missionGate, publishProblems, publicFeatures} from './entitlements.mjs';
import {checkScope} from '../../../docs/execution/v6/tools/scope-check.mjs';
import {up} from './migration.reference.mjs';

const read = f => JSON.parse(readFileSync(new URL('../../../docs/execution/v6/data/' + f, import.meta.url), 'utf8'));
const seed = read('plans.seed.json'), markets = read('markets.seed.json');
const plan = id => seed.plans.find(p => p.id === id), market = c => markets.countries.find(x => x.code === c);

test('decimals follow the currency', () => {
  assert.equal(minorToDecimal(29900), '299.00'); assert.equal(minorToDecimal(5), '0.05');
  assert.equal(minorToDecimal(900, 0), '900'); assert.equal(minorToDecimal(4250, 3), '4.250');
  assert.throws(() => minorToDecimal(1.5));
});
test('Egypt has its own price and is never converted', () => {
  assert.deepEqual(priceFor(plan('PRO'), market('EG'), 50), {currency: 'EGP', exponent: 2, month: 29900, year: 299000, source: 'EGYPT'});
  assert.equal(priceFor(plan('PLUS'), market('EG'), 50), null);
  assert.throws(() => convertFromUsd(599, market('EG'), 50));
});
test('India is converted from dollars: an Egyptian price change changes nothing', () => {
  const before = priceFor(plan('PRO'), market('IN'), 91.7);
  assert.equal(before.currency, 'INR'); assert.equal(before.month, 54900); assert.equal(before.year, 549000);
  assert.deepEqual(priceFor({...plan('PRO'), egp: {month: 99900, year: 999000}}, market('IN'), 91.7), before);
  assert.notDeepEqual(priceFor({...plan('PRO'), usd: {month: 699, year: 6990}}, market('IN'), 91.7), before);
});
test('no rate means dollars, and Plus is sold only in its six countries', () => {
  assert.equal(priceFor(plan('PRO'), market('SA'), null).currency, 'USD');
  assert.equal(priceFor(plan('PLUS'), market('SA'), 3.75), null);
  assert.deepEqual(markets.countries.filter(c => c.plus).map(c => c.code).sort(), [...plan('PLUS').markets].sort());
});
test('every market gives a whole, positive price close to the dollar price', () => {
  const rates = {INR: 91.7, PKR: 281, BDT: 124, IDR: 18300, NGN: 1410, KES: 132, MYR: 4.17, SAR: 3.75, AED: 3.67, JOD: 0.709, MAD: 9.2, TRY: 43, GBP: 0.75, EUR: 0.86, JPY: 155, PHP: 59, THB: 32, SGD: 1.29, AUD: 1.5, ZAR: 17};   // example numbers for the test only
  for (const m of markets.countries.filter(x => !['EGP', 'USD'].includes(x.currency))) for (const p of ['PRO', 'MAX']) {
    const q = priceFor(plan(p), m, rates[m.currency]);
    assert.ok(Number.isSafeInteger(q.month) && q.month > 0, m.code);
    const back = q.month / 10 ** m.exponent / rates[m.currency] * 100;
    assert.ok(Math.abs(back / plan(p).usd.month - 1) < 0.08, `${m.code} ${p}: ${back.toFixed(0)}`);
  }
});
test('siblings: the dearest child pays all, the others get the discount', () => {
  assert.equal(familyTotal([29900, 29900], 40, 100).total, 29900 + 17900);
  const mixed = familyTotal([29900, 49900, 29900], 40, 100);
  assert.deepEqual(mixed.lines.map(l => l.amount), [17900, 49900, 17900]);
  assert.equal(familyTotal([29900], 40).total, 29900);
});
test('a strange rate waits for a person', () => {
  const o = {applyDrift: 5, maxJump: 20};
  assert.equal(rateDecision(90, 91, o), 'KEEP'); assert.equal(rateDecision(90, 96, o), 'APPLY');
  assert.equal(rateDecision(90, 900, o), 'REVIEW'); assert.equal(rateDecision(90, 0, o), 'REJECT'); assert.equal(rateDecision(null, 90, o), 'REVIEW');
});

const ctx = (planId, more = {}) => ({published: seed, bought: seed, planId, chosen: [], plansForSale: ['PRO', 'MAX'], paymentsEnabled: true, ...more});
test('worlds: free sees level 1, Pro opens two chosen worlds, Max opens all', () => {
  const m = (domain, level) => ({domain, level});
  assert.equal(missionGate(m('ai', 1), ctx('FREE')).ok, true);
  assert.deepEqual(missionGate(m('ai', 2), ctx('FREE')), {ok: false, reason: 'PLAN', needs: 'PRO'});
  assert.equal(missionGate(m('ai', 9), ctx('PRO', {chosen: ['ai', 'eng']})).ok, true);
  assert.deepEqual(missionGate(m('math', 9), ctx('PRO', {chosen: ['ai', 'eng']})), {ok: false, reason: 'PLAN', needs: 'MAX'});
  assert.equal(missionGate(m('math', 9), ctx('PRO', {chosen: ['ai']})).reason, 'CHOOSE_WORLD');
  assert.equal(missionGate(m('math', 24), ctx('MAX')).ok, true);
  assert.equal(missionGate(m('math', 9), ctx('FREE', {finished: true})).ok, true, 'finished work stays open');
  assert.equal(missionGate(m('math'), ctx('PRO')).ok, false, 'fail closed');
  assert.equal(missionGate(m('math', 24), ctx('FREE', {paymentsEnabled: false})).ok, true);
});
test('the free level follows the age: a free child who starts at 13 opens 1 and 13, and nothing between or above', () => {
  const m = (domain, level) => ({domain, level});
  const older = ctx('FREE', {start: {ai: 13}});
  for (const [level, ok] of [[1, true], [2, false], [12, false], [13, true], [14, false]]) assert.equal(missionGate(m('ai', level), older).ok, ok, 'level ' + level);
  assert.equal(missionGate(m('math', 13), older).ok, false, 'the start of one world opens nothing in another');
  assert.equal(missionGate(m('ai', 2), ctx('FREE', {start: {ai: 0.5}})).ok, false, 'a broken start level falls back to 1');
});

test('the owner turns 2 worlds into 3: every Pro family gets it. Down to 1: the paid period keeps 2', () => {
  const edit = n => ({...seed, features: seed.features.map(f => f.key === 'worlds_open' ? {...f, values: {...f.values, PRO: n}} : f)});
  assert.equal(valueOf('worlds_open', ctx('PRO', {published: edit(3)})), 3);
  assert.equal(valueOf('worlds_open', ctx('PRO', {published: edit(1)})), 2);
  assert.deepEqual(publishProblems(edit(3)), []);
});
test('the seed may be published; safety cannot be sold; a dearer plan never gives less', () => {
  assert.deepEqual(publishProblems(seed), []);
  const bad = structuredClone(seed);
  bad.features.find(f => f.key === 'safety_limits').values.FREE = false;
  assert.ok(publishProblems(bad).includes('locked_feature_differs:safety_limits'));
  const less = structuredClone(seed); less.features.find(f => f.key === 'worlds_open').values.MAX = 1;
  assert.ok(publishProblems(less).includes('gives_less:worlds_open:MAX'));
  assert.ok(publicFeatures(seed).every(f => f.status === 'LIVE'));
  assert.equal(valueOf('nothing', ctx('MAX')), null);
});

function oldDb() {   // the tables of migration 30, cut to what the rebuild needs
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys=ON');
  db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY); CREATE TABLE learners(id TEXT PRIMARY KEY, guardian_id TEXT REFERENCES users(id));
  CREATE TABLE plans(id TEXT PRIMARY KEY CHECK(id IN ('FREE','CHILD','FAMILY')), name_ar TEXT NOT NULL, name_en TEXT NOT NULL, price_month_minor INTEGER NOT NULL, price_year_minor INTEGER NOT NULL, max_children INTEGER NOT NULL, levels_open INTEGER, practice_per_day INTEGER, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT);
  CREATE TABLE orders(id TEXT PRIMARY KEY, guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, plan_id TEXT NOT NULL REFERENCES plans(id), period TEXT NOT NULL, amount_minor INTEGER NOT NULL, currency TEXT NOT NULL CHECK(currency='EGP'), status TEXT NOT NULL, provider TEXT NOT NULL, gateway_session_id TEXT, gateway_txn_id TEXT, captured_minor INTEGER, refund_txn_id TEXT, receipt_sent INTEGER NOT NULL DEFAULT 0, refund_reason TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, paid_at TEXT, refunded_at TEXT);
  CREATE TABLE plan_grants(id TEXT PRIMARY KEY, guardian_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, plan_id TEXT NOT NULL REFERENCES plans(id), order_id TEXT NOT NULL UNIQUE REFERENCES orders(id), starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ACTIVE', reminded_7 INTEGER NOT NULL DEFAULT 0, reminded_1 INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  INSERT INTO users VALUES('g1'); INSERT INTO learners VALUES('k1','g1'),('k2','g1');
  INSERT INTO plans VALUES('FREE','مجاني','Free',0,0,4,1,10,1,1,'t','m'),('CHILD','طفل','Child',19900,199000,1,NULL,NULL,1,2,'t','m'),('FAMILY','عائلة','Family',29900,299000,4,NULL,NULL,1,3,'t','m');
  INSERT INTO orders(id,guardian_id,plan_id,period,amount_minor,currency,status,provider,created_at,updated_at) VALUES('o1','g1','FAMILY','YEAR',299000,'EGP','PAID','mpgs','t','t');
  INSERT INTO plan_grants(id,guardian_id,plan_id,order_id,starts_at,ends_at,created_at) VALUES('p1','g1','FAMILY','o1','2026-12-01','2027-12-01','t');`);
  return db;
}
test('the rebuild keeps every order and paid period, and opens the new plans and currencies', () => {
  const db = oldDb(); up(db, seed);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 1);
  assert.deepEqual({...db.prepare('SELECT plan_id,learner_id,ends_at FROM plan_grants').get()}, {plan_id: 'FAMILY', learner_id: null, ends_at: '2027-12-01'});
  assert.deepEqual(db.prepare('SELECT id FROM plans WHERE legacy=0 ORDER BY sort').all().map(r => r.id), ['FREE', 'PLUS', 'PRO', 'MAX']);
  db.exec("INSERT INTO orders(id,guardian_id,plan_id,period,amount_minor,currency,country,status,provider,created_at,updated_at) VALUES('o2','g1',NULL,'MONTH',958,'USD','IN','PAID','mpgs','t','t')");
  db.exec("INSERT INTO order_items VALUES('o2','k1','PRO',599,0,599),('o2','k2','PRO',599,240,359)");
  const g = db.prepare("INSERT INTO plan_grants(id,guardian_id,learner_id,plan_id,order_id,catalog_version,starts_at,ends_at,created_at) VALUES(?,'g1',?,'PRO','o2',1,'a','b','t')");
  g.run('p2', 'k1'); g.run('p3', 'k2');
  assert.throws(() => g.run('p4', 'k2'), /UNIQUE/, 'one order never opens two periods for one child');
  assert.throws(() => db.exec("INSERT INTO plan_grants(id,guardian_id,plan_id,order_id,starts_at,ends_at,created_at) VALUES('x','g1','GOLD','o2','a','b','t')"), /FOREIGN KEY/);
  assert.throws(() => db.exec("INSERT INTO catalog_versions(status,body_json,created_at) VALUES('PUBLISHED','{}','t')"), /UNIQUE/);
});
test('a failed rebuild leaves the old tables as they were', () => {
  const db = oldDb();
  assert.throws(() => up(db, {plans: [{id: 'bad'}]}));
  assert.equal(db.prepare("SELECT price_month_minor p FROM plans WHERE id='CHILD'").get().p, 19900);
});

test('scope check: a step cannot grow, lose a test or edit the kit', () => {
  const step = {step: '08', allow: ['src/mission-player-v2/**', 'src/type-targets.css']};
  const run = (changes, ex) => checkScope(step, changes, ex).problems.length;
  assert.equal(run([{status: 'M', path: 'src/mission-player-v2/index.jsx'}, {status: 'A', path: 'tests/a.test.mjs', patch: "+test('x', () => {"}, {status: 'M', path: 'docs/execution/KIT_TRACKER.md'}]), 0);
  assert.equal(run([{status: 'M', path: 'server/app.mjs'}]), 1);
  assert.equal(run([{status: 'M', path: 'server/app.mjs'}], [{step: '08', path: 'server/app.mjs', reason: 'the route list needs one new line'}]), 0);
  assert.equal(run([{status: 'M', path: 'server/app.mjs'}], [{step: '08', path: 'server/app.mjs', reason: 'needed'}]), 1, 'a reason must say something');
  assert.equal(run([{status: 'D', path: 'tests/a.test.mjs'}]), 1);
  assert.equal(run([{status: 'M', path: 'tests/a.test.mjs', patch: "+test." + "skip('x', () => {"}]), 1);
  assert.equal(run([{status: 'M', path: 'docs/execution/v6/data/steps.json'}]), 1, 'a step cannot widen its own list');
  assert.equal(run([{status: 'M', path: 'deploy/run.sh'}], [{step: '08', path: 'deploy/run.sh', reason: 'a long enough reason here'}]), 1);
});
