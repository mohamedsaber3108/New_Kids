// Email provider layer for USAM_New (verification + password recovery).
// No third-party SDKs: each adapter calls the provider's documented HTTPS API with fetch.
//
// Contract: createEmailSender(config, {db, log, fetchImpl}) returns either null (delivery
// disabled -> the API honestly answers "unavailable") or an async sender({to,verificationUrl}
// | {to,resetUrl}). The sender resolves ONLY when the provider confirmed acceptance (2xx);
// otherwise it throws. Every attempt is recorded in email_deliveries with a SHA-256 of the
// recipient (never the address, never the link).
import {createHash,randomUUID} from 'node:crypto';

export const EMAIL_PROVIDERS = ['webhook','postmark','sendgrid'];

const subject = {
  'email-verification': 'USAM Kids — أكّد بريدك الإلكتروني | Confirm your email',
  'password-reset': 'USAM Kids — إعادة تعيين كلمة المرور | Reset your password',
  'staff-alert': 'USAM Kids — تنبيه للفريق | Staff alert',
  'guardian-notice': 'USAM Kids — رسالة مهمة | An important note',
};

// T017: fixed text for each alert kind (server/engines/admin/alerts.mjs keeps the same kinds). No data from the system goes into an alert email.
export const ALERT_TEXT = Object.freeze({
  error_spike: ['ارتفاع في أخطاء أحد المحركات.', 'An engine has a spike of errors.'],
  cost_over_cap: ['تجاوزت التكلفة اليومية الحد.', 'Daily cost passed the limit.'],
  item_needs_review: ['بند يحتاج مراجعة بعد انخفاض نجاحه.', 'An item needs review after a drop in success.'],
  voice_rerender: ['نص صوتي تغيّر ويحتاج إعادة تصنيع.', 'Voice text changed and needs a re-render.'],
  engine_paused_auto: ['أُوقف محرك تلقائيًا.', 'An engine was paused automatically.'],
  automation_failed: ['فشلت قاعدة أتمتة.', 'An automation rule failed.'],
  urgent_report: ['بلاغ عاجل ينتظر مكتب المراجعة.', 'An urgent report is waiting at the review desk.'],
});

// VP-3: fixed text for the notices about a paid plan. No amount, no name, no card detail: the parent opens the payments page to read the details.
export const PLAN_NOTICE = Object.freeze({
  payment_receipt: {subject: 'USAM Kids — إيصال الدفع | Payment receipt', lines: ['وصلنا دفعك لخطة USAM Kids. افتح صفحة المدفوعات لترى الإيصال.', 'We received your payment for a USAM Kids plan. Open the payments page to see the receipt.', 'هذه رسالة تلقائية. | This is an automatic message.']},
  plan_ending_7: {subject: 'USAM Kids — خطتك تنتهي بعد 7 أيام | Your plan ends in 7 days', lines: ['تنتهي خطتك في USAM Kids بعد 7 أيام. لن نجدد الاشتراك تلقائيًا.', 'Your USAM Kids plan ends in 7 days. We do not renew it automatically.', 'افتح صفحة المدفوعات إذا أردت تمديدها. | Open the payments page if you want to extend it.']},
  plan_ending_1: {subject: 'USAM Kids — خطتك تنتهي غدًا | Your plan ends tomorrow', lines: ['تنتهي خطتك في USAM Kids غدًا. لن نجدد الاشتراك تلقائيًا.', 'Your USAM Kids plan ends tomorrow. We do not renew it automatically.', 'افتح صفحة المدفوعات إذا أردت تمديدها. | Open the payments page if you want to extend it.']},
});

/** Bilingual (Arabic first) plain-text + HTML bodies. Links are escaped for HTML. */
export function renderEmail(template, url, kind = null) {
  const escaped = String(url).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const alertLines = ALERT_TEXT[kind] || ['حدث تنبيه جديد في لوحة التحكم.', 'There is a new alert in the control center.'];
  const lines = template === 'guardian-notice' && PLAN_NOTICE[kind]
    ? PLAN_NOTICE[kind].lines
    : template === 'guardian-notice'
    // GAP-T014: fixed text. It names no child, quotes nothing the child wrote, and says nothing about what was found.
    ? ['قد يحتاج طفلك إلى حديث هادئ معك اليوم. افتح لوحة ولي الأمر لمزيد من التفاصيل.',
       'Your child may need a calm talk with you today. Open the guardian dashboard to read more.',
       'خط نجدة الطفل في مصر: 16000. | Child Helpline in Egypt: 16000.']
    : template === 'staff-alert'
    ? [alertLines[0], alertLines[1], 'افتح لوحة التحكم لمعرفة التفاصيل. | Open the control center for details.']
    : template === 'password-reset'
    ? ['طلبنا إعادة تعيين كلمة المرور لحسابك في USAM Kids. الرابط صالح لمدة 15 دقيقة ولمرة واحدة.',
       'A password reset was requested for your USAM Kids account. The link works once and expires in 15 minutes.',
       'إذا لم تطلب ذلك، تجاهل هذه الرسالة. | If you did not request this, ignore this email.']
    : ['شكرًا لتسجيلك في USAM Kids. أكّد بريدك لتتمكن من إنشاء ملفات أطفالك. الرابط صالح ليوم واحد.',
       'Thanks for joining USAM Kids. Confirm your email to create your children\u2019s profiles. The link works once and expires in 24 hours.',
       'إذا لم تُنشئ هذا الحساب، تجاهل هذه الرسالة. | If you did not create this account, ignore this email.'];
  return {
    subject: (template === 'guardian-notice' && PLAN_NOTICE[kind]?.subject) || subject[template],
    text: [lines[0], lines[1], '', url, '', lines[2]].join('\n'),
    html: `<div dir="rtl" lang="ar"><p>${lines[0]}</p></div><div dir="ltr" lang="en"><p>${lines[1]}</p></div><p><a href="${escaped}">${escaped}</a></p><p style="color:#666">${lines[2]}</p>`,
  };
}

/** Build the provider-specific HTTP request. Pure, so request shapes are unit-testable. */
export function buildRequest(provider, settings, {to, template, url, kind = null}) {
  const mail = renderEmail(template, url, kind);
  if (provider === 'webhook') {
    // Backwards-compatible contract documented in README: {to, template, verificationUrl|resetUrl}.
    const body = template === 'guardian-notice' ? {to, template, noticeUrl: url, noticeKind: kind} : template === 'staff-alert' ? {to, template, alertUrl: url, alertKind: kind} : template === 'password-reset' ? {to, template, resetUrl: url} : {to, template, verificationUrl: url};
    return {url: settings.url, headers: {'Content-Type':'application/json', ...(settings.token ? {Authorization:'Bearer '+settings.token} : {})}, body: {...body, subject: mail.subject, text: mail.text, html: mail.html}};
  }
  if (provider === 'postmark') {
    return {url: 'https://api.postmarkapp.com/email', headers: {'Content-Type':'application/json', Accept:'application/json', 'X-Postmark-Server-Token': settings.token},
      body: {From: settings.from, To: to, Subject: mail.subject, TextBody: mail.text, HtmlBody: mail.html, MessageStream: 'outbound', Tag: template}};
  }
  if (provider === 'sendgrid') {
    return {url: 'https://api.sendgrid.com/v3/mail/send', headers: {'Content-Type':'application/json', Authorization: 'Bearer ' + settings.token},
      body: {personalizations: [{to: [{email: to}]}], from: {email: settings.from}, subject: mail.subject,
        content: [{type:'text/plain', value: mail.text}, {type:'text/html', value: mail.html}], categories: [template]}};
  }
  throw new Error('unknown_email_provider');
}

/** Validate email settings; returns a list of human-readable errors (empty = valid). */
export function validateEmailSettings(settings) {
  if (!settings) return [];
  const errors = [];
  if (!EMAIL_PROVIDERS.includes(settings.provider)) errors.push('EMAIL_PROVIDER must be one of ' + EMAIL_PROVIDERS.join(', '));
  if (settings.provider === 'webhook') {
    try { if (new URL(settings.url).protocol !== 'https:') errors.push('EMAIL_WEBHOOK_URL must use HTTPS'); } catch { errors.push('EMAIL_WEBHOOK_URL must be a valid URL'); }
  } else if (EMAIL_PROVIDERS.includes(settings.provider)) {
    if (!settings.token) errors.push('EMAIL_API_TOKEN is required for ' + settings.provider);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.from || '')) errors.push('EMAIL_FROM must be a valid sender address for ' + settings.provider);
  }
  return errors;
}

export function createEmailSender(settings, {db = null, log = () => {}, fetchImpl = fetch, retries = 2, timeoutMs = 8000, backoffMs = 400} = {}) {
  if (!settings) return null;
  const record = (row) => {
    if (!db) return;
    try {
      db.prepare('INSERT INTO email_deliveries(id,template,recipient_hash,provider,status,attempts,error,provider_message_id,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
        .run(randomUUID(), row.template, createHash('sha256').update(String(row.to).toLowerCase()).digest('hex'), settings.provider, row.status, row.attempts, row.error || null, row.messageId || null, new Date().toISOString());
    } catch (e) { log({level:'error', msg:'email_delivery_log_failed', detail: e.message}); }
  };
  return async function send({to, verificationUrl, resetUrl, alertUrl, alertKind, noticeUrl, noticeKind}) {
    const template = noticeUrl ? 'guardian-notice' : alertUrl ? 'staff-alert' : resetUrl ? 'password-reset' : 'email-verification';
    const request = buildRequest(settings.provider, settings, {to, template, url: noticeUrl || alertUrl || resetUrl || verificationUrl, kind: noticeKind || alertKind || null});
    let lastError = 'unknown', made = 0;
    for (let attempt = 1; attempt <= retries + 1; attempt++) {
      made = attempt;
      try {
        const response = await fetchImpl(request.url, {method:'POST', headers: request.headers, body: JSON.stringify(request.body), signal: AbortSignal.timeout(timeoutMs)});
        if (response.ok) {
          let messageId = null;
          try { const data = await response.json(); messageId = data?.MessageID || data?.id || null; } catch {}
          messageId = messageId || response.headers?.get?.('x-message-id') || null;
          record({to, template, status:'SENT', attempts: attempt, messageId});
          log({level:'info', msg:'email_sent', provider: settings.provider, template, attempts: attempt});
          return {provider: settings.provider, attempts: attempt, messageId};
        }
        lastError = 'http_' + response.status;
        // 4xx (except 429) is a configuration/content problem: retrying will not help.
        if (response.status < 500 && response.status !== 429) break;
      } catch (e) { lastError = e?.name === 'TimeoutError' ? 'timeout' : 'network_error'; }
      if (attempt <= retries) await new Promise(r => setTimeout(r, backoffMs * attempt));
    }
    record({to, template, status:'FAILED', attempts: made, error: lastError});
    log({level:'error', msg:'email_failed', provider: settings.provider, template, error: lastError});
    throw new Error('email_delivery_failed');
  };
}
