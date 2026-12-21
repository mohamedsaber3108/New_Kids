// T017 (P-67): alerts. They show in the panel always; they go to staff by email only when ADMIN_ALERT_EMAILS is ON and a provider exists.
// An alert holds a fixed kind code and a few fixed params (an engine id, an item id, a number). Never child text, never a free message,
// so the same alert is safe in the panel, in the audit trail and in an email. Email goes to staff accounts only, never to guardians or children.
import {randomUUID} from 'node:crypto';
import {dayStart} from './engine-room.mjs';

const problem = code => Object.assign(new Error(code), {code});

/** kind -> severity. The email text for each kind is in server/providers/email.mjs (ALERT_TEXT); a test keeps both lists equal. */
export const ALERT_KINDS = Object.freeze({
  error_spike: 'warning',
  cost_over_cap: 'critical',
  item_needs_review: 'info',
  voice_rerender: 'info',
  engine_paused_auto: 'warning',
  automation_failed: 'warning',
  // GAP-T014: the distress screen made an urgent report for the moderator desk (the alert holds no text and no child)
  urgent_report: 'critical',
});

/** Editable thresholds: key -> {default, min, max, unit}. */
export const THRESHOLDS = Object.freeze({
  error_spike_count: {default: 5, min: 1, max: 1000, unit: 'errors'},
  error_spike_window_min: {default: 60, min: 5, max: 1440, unit: 'minutes'},
  cost_day_usd: {default: 20, min: 0, max: 10000, unit: 'usd (0 = off)'},
});

const PARAM_KEY = /^[a-z][a-z0-9_]{0,29}$/;
const PARAM_TEXT = /^[A-Za-z0-9_.:-]{1,60}$/;
const STAFF_EMAIL_ROLES = "('OWNER','SUPER_ADMIN','ADMIN')";
const EMAIL_WINDOW_MS = 24 * 3600 * 1000;

function cleanParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (!PARAM_KEY.test(k)) throw problem('invalid_alert');
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && PARAM_TEXT.test(v)) out[k] = v;
    else throw problem('invalid_alert');
  }
  return out;
}

/** createAlerts({db, audit, now, room, emailSender, publicOrigin, flagOn, log}) */
export function createAlerts({db, audit, now = () => new Date().toISOString(), room, emailSender = null, publicOrigin = '', flagOn = () => false, log = () => {}}) {
  const api = {
    thresholds() {
      const rows = new Map(db.prepare('SELECT key, value FROM alert_thresholds').all().map(r => [r.key, r.value]));
      return Object.fromEntries(Object.entries(THRESHOLDS).map(([key, t]) => [key, {value: rows.has(key) ? rows.get(key) : t.default, default: t.default, min: t.min, max: t.max, unit: t.unit}]));
    },
    threshold: key => api.thresholds()[key].value,

    setThreshold(key, value, actor) {
      if (typeof key !== 'string' || !Object.hasOwn(THRESHOLDS, key)) throw problem('not_found');
      const t = THRESHOLDS[key];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < t.min || value > t.max) throw problem('invalid_threshold');
      db.prepare('INSERT INTO alert_thresholds(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(key, value, actor, now());
      audit(actor, 'ALERT_THRESHOLD_SET:' + key, 'alert_threshold', key);
      return api.thresholds()[key];
    },

    /** One open alert per dedupe key: a second raise while the first is not acknowledged does nothing. */
    raise({kind, engineId = null, params = {}, dedupeKey}) {
      if (!Object.hasOwn(ALERT_KINDS, kind)) throw problem('invalid_alert');
      const clean = cleanParams(params), key = String(dedupeKey || kind + ':' + (engineId || '-'));
      if (!PARAM_TEXT.test(key)) throw problem('invalid_alert');
      const id = 'alert-' + randomUUID();
      const done = db.prepare('INSERT OR IGNORE INTO alerts(id,kind,severity,engine_id,params_json,dedupe_key,created_at) VALUES(?,?,?,?,?,?,?)').run(id, kind, ALERT_KINDS[kind], engineId, JSON.stringify(clean), key, now());
      return {created: done.changes === 1, id: done.changes === 1 ? id : null};
    },

    list({open = true} = {}) {
      return db.prepare(`SELECT id,kind,severity,engine_id,params_json,created_at,acked_at,acked_by,email_status FROM alerts ${open ? 'WHERE acked_at IS NULL' : ''} ORDER BY created_at DESC LIMIT 100`).all()
        .map(r => ({id: r.id, kind: r.kind, severity: r.severity, engineId: r.engine_id, params: JSON.parse(r.params_json), createdAt: r.created_at, ackedAt: r.acked_at, ackedBy: r.acked_by, emailStatus: r.email_status}));
    },
    openCount: () => db.prepare('SELECT count(*) AS n FROM alerts WHERE acked_at IS NULL').get().n,

    ack(id, actor) {
      const done = db.prepare('UPDATE alerts SET acked_at=?, acked_by=? WHERE id=? AND acked_at IS NULL').run(now(), actor, id);
      if (!done.changes) throw problem('not_found');
      audit(actor, 'ALERT_ACKED', 'alert', id);
      return {id};
    },

    /** Built-in checks with the editable thresholds. Returns how many alerts were created. */
    evaluate() {
      let created = 0;
      const t = api.thresholds(), at = Date.parse(now());
      const windowMs = t.error_spike_window_min.value * 60000;
      for (const id of room.list()) {
        const n = room.errorsSince(id, at - windowMs);
        if (n >= t.error_spike_count.value && api.raise({kind: 'error_spike', engineId: id, params: {errors: n, window_min: t.error_spike_window_min.value}, dedupeKey: 'error_spike:' + id}).created) created++;
      }
      const cap = t.cost_day_usd.value, spent = room.ledger.spentAllToday();
      if (cap > 0 && spent >= cap && api.raise({kind: 'cost_over_cap', params: {spent_usd: spent, cap_usd: cap}, dedupeKey: 'cost_day:' + dayStart(at).slice(0, 10)}).created) created++;
      return created;
    },

    /** Staff accounts that may receive an alert email. Guardians, learners and moderators are never listed. */
    recipients: () => db.prepare(`SELECT u.email FROM users u LEFT JOIN staff_roles r ON r.user_id=u.id WHERE u.role='ADMIN' AND COALESCE(r.role,'ADMIN') IN ${STAFF_EMAIL_ROLES} ORDER BY u.created_at LIMIT 10`).all().map(r => r.email),

    /** Sends the alerts of the last 24 hours that were not sent yet. A failure is recorded on the alert and never thrown. */
    async deliverPending() {
      if (!flagOn('ADMIN_ALERT_EMAILS')) return {sent: 0, failed: 0, skipped: true};
      const since = new Date(Date.parse(now()) - EMAIL_WINDOW_MS).toISOString();
      const rows = db.prepare('SELECT id, kind FROM alerts WHERE email_status IS NULL AND created_at>=? ORDER BY created_at LIMIT 20').all(since);
      let sent = 0, failed = 0;
      for (const row of rows) {
        // No provider or public address yet: leave the alert unsent, so it still goes out (within 24 hours) once they exist.
        const to = api.recipients();
        if (!emailSender || !publicOrigin || !to.length) continue;
        // Claim the alert first: a second overlapping run finds it taken and sends nothing.
        if (db.prepare("UPDATE alerts SET email_status='sending' WHERE id=? AND email_status IS NULL").run(row.id).changes !== 1) continue;
        let ok = 0;
        for (const address of to) {
          try { await emailSender({to: address, alertKind: row.kind, alertUrl: publicOrigin.replace(/\/$/, '') + '/admin/control/live'}); ok++; } catch { log({level: 'error', msg: 'alert_email_failed', kind: row.kind}); }
        }
        db.prepare('UPDATE alerts SET email_status=? WHERE id=?').run(ok > 0 ? 'sent' : 'failed', row.id);
        if (ok > 0) sent++; else failed++;
      }
      return {sent, failed, skipped: false};
    },
  };
  return api;
}
