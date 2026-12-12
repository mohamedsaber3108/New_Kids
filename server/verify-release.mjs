// Post-deploy check, run INSIDE the API container so the admin password never leaves it:
//   docker compose exec -T usam-kids-api node server/verify-release.mjs
// Reads ADMIN_EMAIL, ADMIN_PASSWORD and PUBLIC_ORIGIN from the container environment. It only reads (and signs in and out).
// It checks the new routes of T001 to T004, that every new feature flag is still OFF, and that the old routes still answer.
// Exit 0 = the release is healthy. Exit 1 = roll back.
import {fileURLToPath} from 'node:url';
import {SKILLS} from './content/skills.seed.mjs';
import {LEVELS, WORLDS} from './content/curriculum/levels.mjs';

export async function verifyRelease({base, origin = '', email, password, expectBands = false, requireAdmin = false}) {
  const results = [];
  const warnings = [];
  const ok = (name, cond, detail) => { results.push({name, ok: !!cond, detail: cond ? '' : String(detail ?? '').slice(0, 200)}); };
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' && origin ? {Origin: origin} : {}), ...(cookie ? {Cookie: cookie} : {})},
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return {status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0]};
  };

  const health = await call('/api/health');
  ok('API health', health.status === 200 && health.data?.service === 'usam-kids-api', health.status);
  const ready = await call('/api/health/ready');
  ok('API and database ready', ready.status === 200 && ready.data?.ready === true, ready.status);
  const config = await call('/api/config');
  ok('config answers', config.status === 200 && typeof config.data?.voicePlayback === 'boolean', config.status);
  ok('flag EXPERIENCE_BANDS is ' + (expectBands ? 'ON' : 'OFF'), config.data?.experienceBands === expectBands, JSON.stringify(config.data));
  const catalog = await call('/api/catalog');
  ok('catalog still has the five worlds and their missions', catalog.status === 200 && catalog.data?.worlds?.length === 5 && catalog.data?.missions?.length >= 23, catalog.status);
  ok('catalog sends no answer keys', !/"answer"\s*:/.test(JSON.stringify(catalog.data?.missions ?? [])), 'an answer key is in the catalog');
  ok('signed-out callers are refused on the new routes', (await call('/api/skills/map')).status === 401 && (await call('/api/curriculum/levels')).status === 401 && (await call('/api/admin/curriculum/coverage')).status === 401, 'a new route is open');

  ok('learner presentation refuses signed-out callers', (await call('/api/learner/presentation')).status === 401, 'route is open');

  // Admin sign-in is a warning unless VERIFY_REQUIRE_ADMIN=1: a changed admin password must not roll back a healthy release.
  const adminCheck = (name, cond, detail) => (requireAdmin ? ok(name, cond, detail) : (cond || warnings.push(name + ': ' + String(detail).slice(0, 120))));
  if (!email || !password) {
    adminCheck('admin sign-in', false, 'ADMIN_EMAIL or ADMIN_PASSWORD is not set in the container');
  } else {
    const login = await call('/api/auth/login', {method: 'POST', body: {email, password}});
    adminCheck('admin sign-in', login.status === 200 && !!login.cookie, login.status);
    if (login.cookie) {
      const cookie = login.cookie;
      const skills = await call('/api/skills/map', {cookie});
      ok('skill map: all shipped skills, no child state for an admin', skills.status === 200 && skills.data?.skills?.length === SKILLS.length && skills.data.skills.every(s => !('state' in s)) && skills.data?.mapping?.quality === 'approximate', skills.status);
      const levels = await call('/api/curriculum/levels', {cookie});
      ok('levels: every shipped level and world', levels.status === 200 && levels.data?.levels?.length === LEVELS.length && levels.data?.worlds?.length === WORLDS.length, levels.status);
      const coverage = await call('/api/admin/curriculum/coverage', {cookie});
      ok('coverage: one row per level', coverage.status === 200 && coverage.data?.rows?.length === LEVELS.length, coverage.status);
      const events = await call('/api/admin/analytics/events-summary', {cookie});
      ok('events summary answers with no totals', events.status === 200 && Array.isArray(events.data?.groups) && !('totalEvents' in events.data), events.status);
      const ops = await call('/api/admin/operations', {cookie});
      const flag = ops.data?.flags?.find(f => f.key === 'EXPERIENCE_BANDS');
      ok('admin sees the flag EXPERIENCE_BANDS as ' + (expectBands ? 'on' : 'off'), ops.status === 200 && flag && !!flag.enabled === expectBands, JSON.stringify(flag));
      const out = await call('/api/auth/logout', {method: 'POST', cookie, body: {}});
      ok('admin sign-out', out.status === 200 || out.status === 204, out.status);
    }
  }
  return {ok: results.every(r => r.ok), results, warnings};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = process.env.PORT || '3001';
  const r = await verifyRelease({base: `http://127.0.0.1:${port}`, origin: process.env.PUBLIC_ORIGIN || '', email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, expectBands: process.env.EXPECT_BANDS === 'on', requireAdmin: process.env.VERIFY_REQUIRE_ADMIN === '1'});
  for (const x of r.results) console.log((x.ok ? '  PASS ' : '  FAIL ') + x.name + (x.ok ? '' : ' -> ' + x.detail));
  for (const w of r.warnings) console.log('  WARN ' + w);
  console.log(r.ok ? `VERIFY RESULT: ${r.results.length} passed, 0 failed` : `VERIFY RESULT: ${r.results.filter(x => x.ok).length} passed, ${r.results.filter(x => !x.ok).length} failed`);
  process.exit(r.ok ? 0 : 1);
}
