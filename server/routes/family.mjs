// VP-1: a child opens their own space on the family device.
//   POST   /api/guardians/family-device             GUARDIAN + password   this phone or tablet becomes a family device (a cookie; the server keeps only its hash)
//   DELETE /api/guardians/family-device             GUARDIAN              every family device of this parent is switched off
//   PUT    /api/guardians/learners/:id/code         GUARDIAN + password   set the 4 digit code of one child (shown as digits or as pictures)
//   DELETE /api/guardians/learners/:id/code         GUARDIAN              remove it
//   GET    /api/family/children                     family device         who is learning? (nickname, age band, whether a code is set; nothing else)
//   POST   /api/family/enter                        family device + code  the child's own session (never the parent area)
//   POST   /api/family/switch                       child session on a family device: back to "who is learning?"
// A wrong code is counted; five in a row lock that child for 15 minutes. A device never gives the parent area: the parent gate and the parent password stay as they are.

const DEVICE_COOKIE = 'kids_family';
const DEVICE_TTL_MS = 90 * 86400000;
const MAX_WRONG = 5;
// Each lock is longer than the one before (15 minutes, 1 hour, 24 hours); a right code or a new code from the parent starts again. A sibling on the same tablet
// can lock a child out, but never more than a few tries a day, and the parent can clear it by setting the code again.
const LOCK_STEPS_MS = [15 * 60000, 3600000, 86400000];
const FAMILY_SESSION_MS = 12 * 3600000;   // a child's session made on a family device is short; the device asks for the code again
const CODE_RE = /^\d{4}$/;

/** A code that is too easy to guess is refused: the same digit four times, or a run up or down. */
export function weakCode(code) {
  if (!CODE_RE.test(code)) return true;
  const d = [...code].map(Number);
  if (d.every(x => x === d[0])) return true;
  const step = d[1] - d[0];
  return Math.abs(step) === 1 && d.every((x, i) => i === 0 || x - d[i - 1] === step);
}

const deviceCookie = (token, secure, maxAgeSeconds) => DEVICE_COOKIE + '=' + token + '; HttpOnly; Path=/; SameSite=Strict; Max-Age=' + maxAgeSeconds + (secure ? '; Secure' : '');

/** h: db, s, method, p, req, res, json, fail, body, limited, audit, now, hash, parseCookies, newSession, passwordHashAsync, passwordMatchesAsync, clientIp, secureCookies, randomBytes */
export async function handleFamilyRoutes(h) {
  const {db, s, method, p, req, res, json, fail, body, limited, audit, now, hash, parseCookies, newSession, passwordHashAsync, passwordMatchesAsync, clientIp, secureCookies, randomBytes, requireRole} = h;
  if (p !== '/api/guardians/family-device' && !/^\/api\/guardians\/learners\/[^/]+\/code$/.test(p) && !p.startsWith('/api/family/')) return false;

  const device = () => {
    const token = parseCookies(req.headers.cookie)[DEVICE_COOKIE];
    if (!token || token.length < 32) return null;
    const row = db.prepare('SELECT token_hash,guardian_id FROM family_devices WHERE token_hash=? AND revoked_at IS NULL AND expires_at>?').get(hash(token), Date.now());
    return row || null;
  };
  const guardianPassword = async (b) => {
    if (typeof b.password !== 'string' || !b.password) return false;
    const u = db.prepare('SELECT password_hash FROM users WHERE id=?').get(s.user_id);
    return !!u && await passwordMatchesAsync(b.password, u.password_hash);
  };

  if (p === '/api/guardians/family-device') {
    if (!requireRole(res, s, ['GUARDIAN'])) return true;
    if (method === 'POST') {
      if (limited('family-setup:' + s.user_id, 5)) return fail(res, 429, 'rate_limited'), true;
      const b = await body(req);
      if (!(await guardianPassword(b || {}))) return fail(res, 403, 'invalid_password'), true;
      const token = randomBytes(32).toString('base64url');
      db.prepare('INSERT INTO family_devices(token_hash,guardian_id,created_at,expires_at) VALUES(?,?,?,?)').run(hash(token), s.user_id, now(), Date.now() + DEVICE_TTL_MS);
      res.setHeader('Set-Cookie', deviceCookie(token, secureCookies, DEVICE_TTL_MS / 1000));
      audit(s.user_id, 'FAMILY_DEVICE_ADDED', 'user', s.user_id);
      return json(res, 201, {ok: true}), true;
    }
    if (method === 'DELETE') {
      db.prepare("UPDATE family_devices SET revoked_at=? WHERE guardian_id=? AND revoked_at IS NULL").run(now(), s.user_id);
      // children signed in on a device are signed out with it (their sessions are not tied to one device, so all the family's child sessions end)
      db.prepare('DELETE FROM sessions WHERE user_id=? AND learner_id IS NOT NULL').run(s.user_id);
      res.setHeader('Set-Cookie', deviceCookie('', secureCookies, 0));
      audit(s.user_id, 'FAMILY_DEVICES_REVOKED', 'user', s.user_id);
      return json(res, 200, {ok: true}), true;
    }
    return false;
  }

  const code = p.match(/^\/api\/guardians\/learners\/([^/]+)\/code$/);
  if (code) {
    if (!requireRole(res, s, ['GUARDIAN'])) return true;
    const child = db.prepare('SELECT id FROM learners WHERE id=? AND guardian_id=?').get(code[1], s.user_id);
    if (!child) return fail(res, 404, 'learner_not_found'), true;
    if (method === 'PUT') {
      if (limited('child-code:' + s.user_id, 10)) return fail(res, 429, 'rate_limited'), true;
      const b = (await body(req)) || {};
      if (!(await guardianPassword(b))) return fail(res, 403, 'invalid_password'), true;
      if (typeof b.code !== 'string' || !CODE_RE.test(b.code)) return fail(res, 400, 'invalid_code'), true;
      if (weakCode(b.code)) return fail(res, 400, 'code_too_easy'), true;
      const kind = b.kind === 'pictures' ? 'pictures' : 'digits';
      const hashed = await passwordHashAsync(b.code);
      db.prepare('INSERT INTO learner_codes(learner_id,code_hash,kind,failed,locked_until,lock_level,set_at) VALUES(?,?,?,0,0,0,?) ON CONFLICT(learner_id) DO UPDATE SET code_hash=excluded.code_hash,kind=excluded.kind,failed=0,locked_until=0,lock_level=0,set_at=excluded.set_at').run(child.id, hashed, kind, now());
      audit(s.user_id, 'CHILD_CODE_SET', 'learner', child.id);
      return json(res, 200, {ok: true, kind}), true;
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM learner_codes WHERE learner_id=?').run(child.id);
      audit(s.user_id, 'CHILD_CODE_REMOVED', 'learner', child.id);
      return json(res, 200, {ok: true}), true;
    }
    return false;
  }

  if (method === 'GET' && p === '/api/family/children') {
    const d = device();
    if (!d) return fail(res, 401, 'family_device_required'), true;
    const children = db.prepare('SELECT l.id,l.nickname,l.age_band AS ageBand,c.kind AS codeKind FROM learners l LEFT JOIN learner_codes c ON c.learner_id=l.id WHERE l.guardian_id=? ORDER BY l.created_at').all(d.guardian_id);
    return json(res, 200, {children: children.map(c => ({id: c.id, nickname: c.nickname, ageBand: c.ageBand, hasCode: !!c.codeKind, codeKind: c.codeKind || null}))}), true;
  }

  if (method === 'POST' && p === '/api/family/enter') {
    const d = device();
    if (!d) return fail(res, 401, 'family_device_required'), true;
    if (limited('family-enter-ip:' + clientIp(req), 30) || limited('family-enter:' + d.token_hash, 30)) return fail(res, 429, 'rate_limited'), true;
    const b = (await body(req)) || {};
    if (typeof b.learnerId !== 'string' || typeof b.code !== 'string' || !CODE_RE.test(b.code)) return fail(res, 400, 'invalid_code'), true;
    const child = db.prepare('SELECT id FROM learners WHERE id=? AND guardian_id=?').get(b.learnerId, d.guardian_id);
    if (!child) return fail(res, 404, 'learner_not_found'), true;
    const exists = db.prepare('SELECT locked_until FROM learner_codes WHERE learner_id=?').get(child.id);
    if (!exists) return fail(res, 409, 'code_not_set'), true;
    if (exists.locked_until > Date.now()) return fail(res, 429, 'code_locked'), true;
    // Every try is counted BEFORE the slow comparison, in one statement, so a burst of parallel tries cannot all see "0 wrong so far".
    const tried = db.prepare('UPDATE learner_codes SET failed=failed+1 WHERE learner_id=? AND locked_until<=? RETURNING code_hash,failed,lock_level').get(child.id, Date.now());
    if (!tried) return fail(res, 429, 'code_locked'), true;
    const lockNow = () => {
      const level = Math.min(tried.lock_level, LOCK_STEPS_MS.length - 1);
      db.prepare('UPDATE learner_codes SET failed=0,locked_until=?,lock_level=lock_level+1 WHERE learner_id=?').run(Date.now() + LOCK_STEPS_MS[level], child.id);
      audit(d.guardian_id, 'CHILD_CODE_LOCKED', 'learner', child.id);
    };
    if (tried.failed > MAX_WRONG) { lockNow(); return fail(res, 429, 'code_locked'), true; }
    if (!(await passwordMatchesAsync(b.code, tried.code_hash))) {
      if (tried.failed >= MAX_WRONG) lockNow();
      return fail(res, 401, 'wrong_code'), true;
    }
    db.prepare('UPDATE learner_codes SET failed=0,locked_until=0,lock_level=0 WHERE learner_id=?').run(child.id);
    const old = parseCookies(req.headers.cookie).kids_session;
    if (old) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(old));
    newSession(res, d.guardian_id, child.id, FAMILY_SESSION_MS);
    audit(d.guardian_id, 'CHILD_SIGNED_IN_FAMILY_DEVICE', 'learner', child.id);
    return json(res, 200, {role: 'LEARNER', learnerId: child.id}), true;
  }

  if (method === 'POST' && p === '/api/family/switch') {
    const d = device();
    if (!d || !s?.learner_id) return fail(res, 401, 'family_device_required'), true;
    const own = db.prepare('SELECT 1 FROM learners WHERE id=? AND guardian_id=?').get(s.learner_id, d.guardian_id);
    if (!own) return fail(res, 403, 'forbidden'), true;
    const old = parseCookies(req.headers.cookie).kids_session;
    if (old) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(old));
    res.setHeader('Set-Cookie', 'kids_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0' + (secureCookies ? '; Secure' : ''));
    return json(res, 200, {ok: true}), true;
  }
  return false;
}
