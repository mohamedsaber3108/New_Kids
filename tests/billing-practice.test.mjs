// VP-3: a free family (with payments open) gets 10 new practice items a day. With payments off, or with a paid plan, there is no cap.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startAdminApp} from './admin-test-kit.mjs';
import {REQUIRED_SEEDS} from '../server/engines/generators/generator-registry.mjs';
import {ENV, ORIGIN, mockGateway} from './helpers/mock-mpgs.mjs';

const SKILL = 'math.L05.s2', GEN = 'gen.math.mult_arrays';
const next = (t, who) => t.call('/api/learner/practice/next?skill=' + SKILL, {cookie: who.learner});

function today(t, kid, count) {
  const at = new Date().toISOString(), day = Math.floor(Date.now() / 86400000);
  for (let i = 0; i < count; i++) {
    t.app.db.prepare('INSERT INTO practice_items(token,learner_id,skill_id,generator_id,generator_version,seed,target,difficulty,day_index,counter,public_hash,layout_hash,created_at,answered_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(('f' + i).padStart(32, '0'), kid.learnerId, SKILL, GEN, 1, 'seed' + i, 1000, 1000, day, 100 + i, 'h' + i, 'l' + i, at, at);
  }
}

test('free family: 10 new items a day, then a calm 403 with the limit; paid or payments off: no cap', async () => {
  const t = await startAdminApp({publicOrigin: ORIGIN, fetchImpl: mockGateway().fetchImpl, paymentsEnv: ENV});
  try {
    t.flag('GENERATED_PRACTICE', true);
    t.app.generators.recordPropertyRun(GEN, {version: 1, seeds: REQUIRED_SEEDS, passed: true}, 'runner');
    t.app.generators.setEnabled(GEN, true, {actor: 'owner', reason: 'tests are green, go'});
    const kid = t.mintLearner();
    today(t, kid, 10);
    assert.equal((await next(t, kid)).status, 200, 'payments off: no cap');
    t.app.db.prepare('UPDATE practice_items SET answered_at=created_at WHERE answered_at IS NULL').run();   // the item just given is answered; an open item is always given again
    t.flag('PAYMENTS_ENABLED', true);
    const capped = await next(t, kid);
    assert.equal(capped.status, 403); assert.equal(capped.data.error, 'daily_limit'); assert.equal(capped.data.limit, 10);
    // a paid period lifts the cap
    const guardianId = kid.guardianId;
    const at = new Date().toISOString(), end = new Date(Date.now() + 20 * 86400000).toISOString();
    t.app.db.prepare("INSERT INTO orders(id,guardian_id,plan_id,period,amount_minor,currency,status,provider,created_at,updated_at) VALUES('ORD000000000000000000000001',?,?,?,?,?,?,?,?,?)").run(guardianId, 'CHILD', 'MONTH', 19900, 'EGP', 'PAID', 'mpgs', at, at);
    t.app.db.prepare("INSERT INTO plan_grants(id,guardian_id,plan_id,order_id,starts_at,ends_at,status,created_at) VALUES('g1',?,?,?,?,?,?,?)").run(guardianId, 'CHILD', 'ORD000000000000000000000001', at, end, 'ACTIVE', at);
    assert.equal((await next(t, kid)).status, 200, 'paid: no cap');
  } finally { await t.stop(); }
});
