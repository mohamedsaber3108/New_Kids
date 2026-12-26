// T016 (P-63): the admin control center. Sidebar of 14 sections, a Ctrl+K command palette (cmdk), the two-factor page and the secrets vault.
// A stored secret is never shown: the page can write a value, then it shows the last 4 characters only.
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Command} from 'cmdk';
import {api} from '../api.js';
import {Live} from './live.jsx';
import {Engines} from './engines.jsx';
import {Automation} from './automation.jsx';
import {Generators} from './generators.jsx';
import {Plans} from './plans.jsx';
import './admin-control.css';

const ERRORS = {
  step_up_required: ['أكّد هويتك أولًا (كلمة السر والرمز) من الصفحة الرئيسية للوحة التحكم.', 'Confirm your identity first (password and code) on the Home page of the control center.'],
  vault_not_configured: ['الخزنة غير مفعّلة: لم يُضبط مفتاح الخادم.', 'The vault is off: the server key is not set.'],
  two_factor_not_configured: ['المصادقة الثنائية غير مفعّلة: لم يُضبط مفتاح الخادم.', 'Two-factor is off: the server key is not set.'],
  invalid_code: ['الرمز غير صحيح أو استُخدم من قبل. انتظر الرمز التالي.', 'The code is wrong or was already used. Wait for the next code.'],
  two_factor_locked: ['محاولات خاطئة كثيرة. انتظر قليلًا ثم جرّب.', 'Too many wrong tries. Wait a little, then try again.'],
  two_factor_setup_required: ['فعّل المصادقة الثنائية أولًا.', 'Set up two-factor first.'],
  staff_not_found: ['لم نجد هذا الحساب.', 'We could not find this account.'],
  sign_in_required: ['انتهت الجلسة. سجّل الدخول مرة أخرى.', 'Your session ended. Please sign in again.'],
  invalid_plan: ['القيم غير صحيحة. اكتب الأسعار بأرقام 0-9 وعدد الأطفال بين 1 و10.', 'These values are not right. Type prices with the digits 0-9 and children from 1 to 10.'],
  free_plan_stays_free: ['الباقة المجانية تبقى مجانية ومعروضة.', 'The Free plan stays free and on sale.'],
  paid_plan_needs_a_price: ['الباقة المدفوعة تحتاج سعرًا أكبر من صفر.', 'A paid plan needs a price above zero.'],
  plan_not_found: ['لم نجد هذه الباقة.', 'We could not find this plan.'],
  order_not_refundable: ['لا يمكن استرداد هذا الطلب.', 'This order cannot be refunded.'],
  reason_required: ['اكتب سببًا من 3 أحرف على الأقل.', 'Write a reason of at least 3 characters.'],
  refund_in_progress: ['استرداد هذا الطلب قيد التنفيذ. انتظر دقيقة ثم حاول.', 'A refund for this order is already in progress. Wait a minute, then try again.'],
  gateway_refused: ['رفض البنك الاسترداد. لم يتغير شيء.', 'The bank refused the refund. Nothing changed.'],
  gateway_unavailable: ['تعذّر الوصول إلى البنك. حاول بعد قليل.', 'We could not reach the bank. Try again in a moment.'],
  invalid_provider: ['اختر مزودًا من القائمة.', 'Choose a provider from the list.'],
  not_found: ['لم نجد هذا العنصر.', 'We could not find this item.'],
  confirm_required: ['يلزم تأكيد هذا الإجراء.', 'This action needs your confirmation.'],
  code_required: ['اكتب الرمز من التطبيق.', 'Enter the code from the app.'],
  api_unavailable: ['الخادم غير متاح الآن. جرّب بعد قليل.', 'The server is not available right now. Try again soon.'],
  invalid_credentials: ['كلمة السر غير صحيحة.', 'The password is not correct.'],
  exists: ['توجد قيمة لهذا الاسم. اختر "استبدال".', 'A value exists for this name. Choose "Replace".'],
  no_active_secret: ['لا توجد قيمة حالية لاستبدالها.', 'There is no current value to replace.'],
  test_required: ['اختبر القيمة الجديدة أولًا، أو أكّد التفعيل بلا اختبار.', 'Test the new value first, or confirm activation without a test.'],
  test_failed: ['فشل الاختبار، لا يمكن التفعيل.', 'The test failed, it cannot be activated.'],
  not_pending: ['هذه القيمة ليست بانتظار التفعيل.', 'This value is not waiting to be activated.'],
  not_restorable: ['انتهت مهلة الـ 24 ساعة لهذه القيمة.', 'The 24 hour window for this value is over.'],
  already_enrolled: ['المصادقة الثنائية مفعّلة بالفعل.', 'Two-factor is already on.'],
  two_factor_required: ['المصادقة الثنائية مطلوبة ولا يمكن إيقافها.', 'Two-factor is required and cannot be switched off.'],
  invalid_value: ['القيمة قصيرة أو طويلة أو فيها سطر جديد.', 'The value is too short, too long or has a new line.'],
  invalid_name: ['الاسم: حروف صغيرة وأرقام و - _ . فقط.', 'Name: lower case letters, digits and - _ . only.'],
  rate_limited: ['محاولات كثيرة، انتظر قليلًا.', 'Too many tries, wait a moment.'],
  forbidden: ['هذا الإجراء ليس لدورك.', 'This action is not for your role.'],
  reason_required: ['اكتب سببًا من 5 أحرف على الأقل.', 'Write a reason of at least 5 characters.'],
  invalid_config: ['قيمة إعداد غير صحيحة.', 'A config value is not valid.'],
  unknown_template: ['قالب غير معروف.', 'Unknown template.'],
  invalid_params: ['قيمة غير صحيحة في القاعدة.', 'A value in the rule is not valid.'],
  invalid_interval: ['المدة بين 5 و1440 دقيقة.', 'The interval is 5 to 1440 minutes.'],
  invalid_threshold: ['العتبة خارج المدى المسموح.', 'The threshold is outside the allowed range.'],
  too_many_rules: ['وصلت للحد الأقصى من القواعد.', 'You reached the maximum number of rules.'],
  dry_run_required: ['جرّب القاعدة بلا تنفيذ بعد آخر تعديل أولًا.', 'Dry-run the rule after the last edit first.'],
  dry_run_failed: ['فشلت تجربة القاعدة.', 'The dry-run failed.'],
  not_enabled: ['القاعدة غير مفعّلة.', 'The rule is not switched on.'],
  automation_disabled: ['الأتمتة متوقفة: شغّل العلم AUTOMATION_ENABLED أولًا.', 'Automation is off: turn the AUTOMATION_ENABLED flag on first.'],
  tests_required: ['شغّل اختبار الخصائص (10 آلاف بذرة) لنسخة المولّد الحالية أولًا.', 'Run the property test (10,000 seeds) for the current version of the generator first.'],
  invalid_level: ['محور أو مستوى غير صحيح.', 'The domain or level is not valid.'],
  invalid_alert: ['قيمة تنبيه غير صحيحة.', 'An alert value is not valid.'],
  invalid_flag: ['قيمة العلم غير صحيحة.', 'The flag value is not valid.'],
};
const PROVIDERS = ['ai', 'email', 'payments', 'voice', 'storage', 'other'];

export function AdminControl({tr, lang, nav, path}) {
  const view = {'/admin/control/secrets': 'secrets', '/admin/control/security': 'security', '/admin/control/live': 'live', '/admin/control/engines': 'engines', '/admin/control/automation': 'automation', '/admin/control/generators': 'generators', '/admin/control/plans': 'plans'}[path.replace(/\/$/, '')] || 'home';
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const opener = useRef(null);
  const inputRef = useRef(null);
  const paletteRef = useRef(null);
  useEffect(() => { if (paletteOpen) inputRef.current?.focus(); }, [paletteOpen]);
  const say = code => { const m = ERRORS[code]; return m ? tr(m[0], m[1]) : tr('حدث خطأ غير متوقع', 'Something unexpected happened'); };
  const refresh = () => api('/admin/security/status').then(setStatus).catch(e => setError(say(e.message)));
  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    const onKey = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(open => { if (!open) opener.current = document.activeElement; return !open; }); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (!paletteOpen) return undefined;
    const onEsc = e => {
      if (e.key === 'Escape') { setPaletteOpen(false); setTimeout(() => opener.current?.focus?.(), 0); return; }
      // Keep Tab inside the palette: the page behind it is not reachable while it is open.
      if (e.key === 'Tab') {
        const box = paletteRef.current;
        const stops = box ? [...box.querySelectorAll('input,button,[cmdk-item],[tabindex]:not([tabindex="-1"])')] : [];
        if (!stops.length) { e.preventDefault(); return; }
        const at = stops.indexOf(document.activeElement);
        e.preventDefault();
        stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [paletteOpen]);
  const closePalette = () => { setPaletteOpen(false); setTimeout(() => opener.current?.focus?.(), 0); };
  const sections = status?.sections || [];
  const go = target => { closePalette(); nav(target); };
  const label = x => (lang === 'ar' ? x.ar : x.en);
  const items = useMemo(() => [
    ...sections.filter(x => x.allowed && x.ready).map(x => ({id: x.id, text: label(x), path: x.path})),
    {id: 'security', text: tr('الأمان والمصادقة الثنائية', 'Security and two-factor'), path: '/admin/control/security'},
    {id: 'home', text: tr('مركز التحكم', 'Control center'), path: '/admin/control'},
  ], [sections, lang]);

  return <div className="app-content admin-control">
    <h1>{tr('مركز التحكم', 'Control center')}</h1>
    {error && <div role="alert" className="form-error">{error}</div>}
    <div className="ctl-layout">
      <nav className="ctl-nav" aria-label={tr('أقسام اللوحة', 'Control center sections')}>
        <button type="button" className="btn outline ctl-search" onClick={() => { opener.current = document.activeElement; setPaletteOpen(true); }} aria-keyshortcuts="Control+K">{tr('بحث سريع', 'Quick search')} <kbd>Ctrl K</kbd></button>
        <ol>
          {sections.map(x => <li key={x.id}>
            {x.allowed && x.ready
              ? <button type="button" className="ctl-section" aria-current={path === x.path ? 'page' : undefined} onClick={() => nav(x.path)}>{label(x)}</button>
              : <span className="ctl-section is-off" aria-disabled="true">{label(x)} <small>{!x.allowed ? tr('ليس لدورك', 'not for your role') : tr('قريبًا', 'soon') + ' ' + x.soon}</small></span>}
          </li>)}
        </ol>
        <button type="button" className="ctl-section" aria-current={path === '/admin/content/dashboard' ? 'page' : undefined} onClick={() => nav('/admin/content/dashboard')}>{tr('مهمات المحتوى','Mission catalog')}</button>
        <button type="button" className="ctl-section" aria-current={view === 'security' ? 'page' : undefined} onClick={() => nav('/admin/control/security')}>{tr('أمان حسابي', 'My account security')}</button>
      </nav>
      <section className="ctl-main">
        {!status ? <p>{tr('جارٍ التحميل…', 'Loading…')}</p>
          : view === 'secrets' ? <Secrets tr={tr} lang={lang} say={say} status={status} refresh={refresh}/>
          : view === 'security' ? <Security tr={tr} say={say} status={status} refresh={refresh}/>
          : view === 'live' ? <Live tr={tr} say={say} status={status}/>
          : view === 'engines' ? <Engines tr={tr} say={say}/>
          : view === 'automation' ? <Automation tr={tr} say={say}/>
          : view === 'generators' ? <Generators tr={tr} say={say}/>
          : view === 'plans' ? <Plans tr={tr} lang={lang} say={say}/>
          : <Home tr={tr} say={say} status={status} refresh={refresh} nav={nav} label={label}/>}
      </section>
    </div>
    {paletteOpen && <div className="ctl-palette-shade" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) closePalette(); }}>
      <div className="ctl-palette" ref={paletteRef} role="dialog" aria-modal="true" aria-label={tr('بحث سريع', 'Quick search')}>
        <Command label={tr('بحث سريع', 'Quick search')}>
          <Command.Input ref={inputRef} placeholder={tr('اكتب اسم قسم…', 'Type a section name…')} aria-label={tr('ابحث', 'Search')}/>
          <Command.List>
            <Command.Empty>{tr('لا نتائج', 'No results')}</Command.Empty>
            {items.map(x => <Command.Item key={x.id} value={x.text} onSelect={() => go(x.path)}>{x.text}</Command.Item>)}
          </Command.List>
        </Command>
      </div>
    </div>}
  </div>;
}

const FLAGS = {
  STAFF_2FA_REQUIRED: ['إلزام المصادقة الثنائية للطاقم', 'Require two-factor for staff'],
  ADMIN_STEP_UP_REQUIRED: ['إلزام تأكيد الهوية لتغيير الأدوار', 'Require step-up for role changes'],
  ADMIN_SHORT_SESSIONS: ['جلسات الطاقم ساعتان', 'Staff sessions last 2 hours'],
  AUTOMATION_ENABLED: ['تشغيل قواعد الأتمتة تلقائيًا', 'Run automation rules by themselves'],
  ADMIN_ALERTS_ENABLED: ['فحص عتبات التنبيه تلقائيًا', 'Check alert thresholds automatically'],
  ADMIN_ALERT_EMAILS: ['إرسال التنبيهات بالبريد للطاقم', 'Send alerts by email to staff'],
  GENERATED_PRACTICE: ['تمارين مولّدة للأطفال', 'Generated practice for children'],
  DISTRESS_SCREEN: ['قراءة كلمات الضيق في كتابة الطفل', 'Read a child\u2019s writing for words of distress'],
  GUARDIAN_MANUAL_APPROVAL: ['موافقة يدوية على كل ولي أمر جديد (بدل التحقق بالبريد)', 'A staff member approves every new parent by hand (instead of the email link)'],
  PAYMENTS_ENABLED: ['فتح الدفع والباقات (الأسرة المجانية تلعب المستوى 1 فقط)', 'Open payments and plans (a free family plays level 1 only)'],
  CHILD_CONSENT_STEP: ['إقرار ولي الأمر وكلمة السر عند إضافة طفل', 'The parent ticks a box and types the password again to add a child'],
  HINT_LADDER: ['مساعدة على 3 مراحل داخل المهمة (تحتاج شاشة المهمة الجديدة)', 'Help in three stages inside a mission (needs the new mission page)'],
  CONFIDENCE_TAP: ['سؤال اختياري: متأكد قد إيه؟', 'An optional question: how sure are you?'],
  MISTAKE_CARDS: ['كروت غلطاتي: يحتفظ الطفل بالغلطة وتصحيحها ويراجعها', 'My mistake cards: a child keeps a mistake and its fix, and reviews it'],
  AZOUZ_MISTAKE: ['غلطة عزوز: لعبة يكتشف فيها الطفل الغلطة (تحتاج التدريب المولّد)', "Azouz's mistake: a game to find it (needs generated practice)"],
  TEACH_BACK: ['احكيها لحد كبير بعد المهمة', 'Teach a grown-up after a mission'],
  PLAYER_V3: ['شاشة المهمة الجديدة: لمس ورسومات وشرح بعد كل إجابة', 'The new mission page: touch, pictures and a reason after every answer'],
  CMS_FOUR_EYES: ['مراجع ثانٍ إلزامي قبل نشر المحتوى', 'A second person must review content before it is published'],
};

/** The eight control center flags. Only a top role sees this; a change needs a fresh step-up. */
function Flags({tr, say, status, refresh}) {
  const [flags, setFlags] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/admin/control-flags').then(d => setFlags(d.flags)).catch(e => setError(say(e.message)));
  useEffect(() => { load(); }, []);
  const set = async (key, enabled) => {
    if (busy) return;
    if (!window.confirm(enabled ? tr('تشغيل هذا العلم يغيّر سلوك الإنتاج. متابعة؟', 'Turning this flag on changes production behaviour. Continue?') : tr('إيقاف هذا العلم. متابعة؟', 'Turn this flag off. Continue?'))) return;
    setBusy(true); setError('');
    try { await api('/admin/control-flags/' + key, {method: 'PATCH', body: {enabled}}); await load(); await refresh(); } catch (e) { setError(say(e.message)); } finally { setBusy(false); }
  };
  return <section className="ctl-stack" aria-label={tr('أعلام مركز التحكم', 'Control center flags')}>
    <h2>{tr('أعلام مركز التحكم', 'Control center flags')}</h2>
    <p className="ctl-note">{tr('كلها متوقفة افتراضيًا، ولا يتغير شيء حتى تشغّلها. التغيير يحتاج تأكيد الهوية.', 'All are off by default and nothing changes until you turn one on. A change needs a fresh identity check.')}</p>
    {error && <p role="alert" className="form-error">{error}</p>}
    <StepUp tr={tr} say={say} status={status} refresh={refresh}/>
    <ul className="ctl-flags">
      {(flags || []).map(x => <li key={x.key}>
        <span>{tr(...(FLAGS[x.key] || [x.key, x.key]))} <small className="ctl-note"><bdi dir="ltr">{x.key}</bdi></small></span>
        <button type="button" className="btn outline" role="switch" aria-checked={x.enabled} disabled={busy || !status.stepUp.active} onClick={() => set(x.key, !x.enabled)} aria-label={tr(...(FLAGS[x.key] || [x.key, x.key]))}>{x.enabled ? tr('مفعّل', 'On') : tr('متوقف', 'Off')}</button>
      </li>)}
    </ul>
  </section>;
}

function Home({tr, say, status, refresh, nav, label}) {
  return <div>
    <p>{tr('دورك: ', 'Your role: ')}<strong dir="ltr">{status.staffRole}</strong></p>
    {status.twoFactor.required && !status.twoFactor.enrolled && <p role="alert" className="form-error">{tr('المصادقة الثنائية مطلوبة. فعّلها من "أمان حسابي".', 'Two-factor is required. Turn it on in "My account security".')}</p>}
    {['OWNER', 'SUPER_ADMIN'].includes(status.staffRole) && <Flags tr={tr} say={say} status={status} refresh={refresh}/>}
    <ul className="ctl-cards">
      {status.sections.map(x => <li key={x.id} className={x.allowed && x.ready ? 'is-on' : 'is-off'}>
        <h2>{label(x)}</h2>
        {x.allowed && x.ready ? <button type="button" className="btn outline" onClick={() => nav(x.path)}>{tr('افتح', 'Open')}</button>
          : <p className="ctl-note">{!x.allowed ? tr('ليس لدورك.', 'Not for your role.') : tr('قريبًا مع ', 'Coming with ') + x.soon}</p>}
      </li>)}
    </ul>
  </div>;
}

function StepUp({tr, say, status, refresh}) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (status.stepUp.active) return <p role="status" className="ctl-note">{tr('هويتك مؤكدة حتى ', 'Identity confirmed until ')}<bdi dir="ltr">{new Date(status.stepUp.until).toLocaleTimeString()}</bdi></p>;
  const submit = async e => {
    e.preventDefault(); if (busy) return; setBusy(true); setError('');
    try { await api('/admin/security/step-up', {method: 'POST', body: {password, ...(status.twoFactor.enrolled ? {code} : {})}}); setPassword(''); setCode(''); await refresh(); } catch (err) { setError(say(err.message)); } finally { setBusy(false); }
  };
  return <form className="ctl-form" onSubmit={submit}>
    <h3>{tr('تأكيد الهوية', 'Confirm your identity')}</h3>
    <label>{tr('كلمة السر', 'Password')}<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required/></label>
    {status.twoFactor.enrolled && <label>{tr('رمز التطبيق', 'App code')}<input dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value)} required/></label>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="btn primary" disabled={busy}>{tr('أكّد', 'Confirm')}</button>
  </form>;
}

function Security({tr, say, status, refresh}) {
  const [made, setMade] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const start = async e => { e.preventDefault(); if (busy) return; setBusy(true); setError(''); try { setMade(await api('/admin/security/totp/setup', {method: 'POST', body: {password}})); setPassword(''); } catch (err) { setError(say(err.message)); } finally { setBusy(false); } };
  const confirm = async e => { e.preventDefault(); if (busy) return; setBusy(true); setError(''); try { await api('/admin/security/totp/confirm', {method: 'POST', body: {code}}); setMade(null); setCode(''); setDone(tr('تم تفعيل المصادقة الثنائية.', 'Two-factor is on.')); await refresh(); } catch (err) { setError(say(err.message)); } finally { setBusy(false); } };
  return <div className="ctl-stack">
    <h2>{tr('أمان حسابي', 'My account security')}</h2>
    {done && <p role="status" className="form-success">{done}</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <p>{tr('المصادقة الثنائية: ', 'Two-factor: ')}<strong>{status.twoFactor.enrolled ? tr('مفعّلة', 'on') : tr('غير مفعّلة', 'off')}</strong>{status.twoFactor.required ? ' · ' + tr('مطلوبة', 'required') : ''}</p>
    {!status.twoFactor.available && <p className="ctl-note">{tr('غير متاحة: لم يُضبط مفتاح الخادم.', 'Not available: the server key is not set.')}</p>}
    {status.twoFactor.available && !status.twoFactor.enrolled && !made && <form className="ctl-form" onSubmit={start}>
      <label>{tr('كلمة السر', 'Password')}<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required/></label>
      <button className="btn primary" disabled={busy}>{tr('ابدأ التفعيل', 'Start')}</button>
    </form>}
    {made && <form className="ctl-form" onSubmit={confirm}>
      <p>{tr('أضف هذا المفتاح إلى تطبيق المصادقة. يظهر مرة واحدة فقط.', 'Add this key to your authenticator app. It is shown one time only.')}</p>
      <code dir="ltr" className="ctl-secret">{made.secret}</code>
      <label>{tr('رابط التطبيق', 'App link')}<input dir="ltr" readOnly value={made.otpauthUri}/></label>
      <label>{tr('الرمز المكوّن من 6 أرقام', '6 digit code')}<input dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value)} required/></label>
      <button className="btn primary" disabled={busy}>{tr('أكّد', 'Confirm')}</button>
    </form>}
    <StepUp tr={tr} say={say} status={status} refresh={refresh}/>
  </div>;
}

function Secrets({tr, lang, say, status, refresh}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({provider: 'ai', name: '', value: '', replace: false});
  const [busy, setBusy] = useState(false);
  const load = () => api('/admin/secrets').then(setData).catch(e => setError(say(e.message)));
  useEffect(() => { load(); }, []);
  const act = async fn => { if (busy) return; setBusy(true); setError(''); setNotice(''); try { await fn(); await load(); await refresh(); } catch (e) { setError(say(e.message)); } finally { setBusy(false); } };
  const submit = e => { e.preventDefault(); act(async () => { await api(form.replace ? '/admin/secrets/rotate' : '/admin/secrets', {method: 'POST', body: {provider: form.provider, name: form.name, value: form.value}}); setForm({...form, value: ''}); setNotice(tr('حُفظت القيمة. لن تظهر مرة أخرى.', 'The value is saved. It will not be shown again.')); }); };
  const post = (id, what, body = {}) => act(async () => { const out = await api('/admin/secrets/' + id + '/' + what, {method: 'POST', body}); if (what === 'test') setNotice(out.ok === true ? tr('نجح الاختبار.', 'The test passed.') : out.ok === false ? tr('فشل الاختبار.', 'The test failed.') : tr('لا يوجد اختبار لهذا المزود.', 'There is no test for this provider.')); });
  const statusWord = {ACTIVE: tr('نشط', 'Active'), PENDING: tr('بانتظار التفعيل', 'Waiting'), RETIRING: tr('موقوف 24 ساعة', 'Off, kept 24 hours'), DISABLED: tr('معطّل', 'Disabled')};
  return <div className="ctl-stack">
    <h2>{tr('المزودون والمفاتيح', 'Providers and keys')}</h2>
    <p className="ctl-note">{tr('القيم تُكتب ولا تُقرأ. نعرض آخر 4 أحرف فقط.', 'Values are written, never read. Only the last 4 characters are shown.')}</p>
    {data && !data.vaultAvailable && <p role="alert" className="form-error">{say('vault_not_configured')}</p>}
    {data && data.degraded?.length > 0 && <p role="alert" className="form-error">{tr('تعذّرت قراءة هذه القيم بالمفتاح الحالي: ', 'These values cannot be read with the current server key: ')}<bdi dir="ltr">{data.degraded.join(', ')}</bdi></p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    {notice && <p role="status" className="form-success">{notice}</p>}
    <StepUp tr={tr} say={say} status={status} refresh={refresh}/>
    <div className="ctl-table-wrap">
      <table className="ctl-table">
        <caption className="sr-only">{tr('القيم المحفوظة', 'Stored values')}</caption>
        <thead><tr><th scope="col">{tr('المزود', 'Provider')}</th><th scope="col">{tr('الاسم', 'Name')}</th><th scope="col">{tr('النسخة', 'Version')}</th><th scope="col">{tr('آخر 4', 'Last 4')}</th><th scope="col">{tr('الحالة', 'Status')}</th><th scope="col">{tr('إجراءات', 'Actions')}</th></tr></thead>
        <tbody>
          {(data?.secrets || []).map(x => <tr key={x.id}>
            <td>{x.provider}</td><td dir="ltr">{x.name}</td><td>v{x.version}</td><td dir="ltr">…{x.last4}</td>
            <td>{statusWord[x.status]}{x.last_test_ok === 1 ? ' ✓' : x.last_test_ok === 0 ? ' ✗' : ''}</td>
            <td className="ctl-actions">
              <button type="button" className="btn outline" disabled={busy} onClick={() => post(x.id, 'test')} aria-label={tr('اختبر الاتصال ', 'Test connection ') + x.provider + ' ' + x.name + ' v' + x.version}>{tr('اختبر', 'Test')}</button>
              {x.status === 'PENDING' && <button type="button" className="btn outline" disabled={busy} onClick={() => { if (x.last_test_ok === null && !window.confirm(tr('لم يُختبر هذا المفتاح. هل تفعّله بلا اختبار؟', 'This value was not tested. Activate it without a test?'))) return; post(x.id, 'activate', {untested: x.last_test_ok === null}); }} aria-label={tr('فعّل ', 'Activate ') + x.name + ' v' + x.version}>{x.last_test_ok === null ? tr('فعّل بلا اختبار', 'Activate untested') : tr('فعّل', 'Activate')}</button>}
              {x.status === 'RETIRING' && <button type="button" className="btn outline" disabled={busy} onClick={() => post(x.id, 'restore')} aria-label={tr('أعد ', 'Restore ') + x.name + ' v' + x.version}>{tr('أعد', 'Restore')}</button>}
              {x.status !== 'DISABLED' && <button type="button" className="btn outline" disabled={busy} onClick={() => { if (x.status === 'ACTIVE' && !window.confirm(tr('هذه القيمة تعمل الآن. التعطيل يوقف المزود ويمسح القيمة. متابعة؟', 'This value is in use. Disabling stops the provider and erases the value. Continue?'))) return; post(x.id, 'disable', {confirm: x.status === 'ACTIVE'}); }} aria-label={tr('عطّل ', 'Disable ') + x.name + ' v' + x.version}>{tr('عطّل', 'Disable')}</button>}
            </td>
          </tr>)}
          {data && data.secrets.length === 0 && <tr><td colSpan={6}>{tr('لا توجد قيم بعد.', 'No values yet.')}</td></tr>}
        </tbody>
      </table>
    </div>
    <form className="ctl-form" onSubmit={submit}>
      <h3>{form.replace ? tr('استبدال قيمة', 'Replace a value') : tr('إضافة قيمة', 'Add a value')}</h3>
      <label>{tr('المزود', 'Provider')}<select value={form.provider} onChange={e => setForm({...form, provider: e.target.value})}>{PROVIDERS.map(p => <option key={p} value={p}>{p}</option>)}</select></label>
      <label>{tr('الاسم', 'Name')}<input dir="ltr" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="api_key" required/></label>
      <label>{tr('القيمة', 'Value')}<input dir="ltr" type="password" autoComplete="off" value={form.value} onChange={e => setForm({...form, value: e.target.value})} required/></label>
      <label className="ctl-check"><input type="checkbox" checked={form.replace} onChange={e => setForm({...form, replace: e.target.checked})}/>{tr('استبدال قيمة موجودة (تنتظر الاختبار والتفعيل)', 'Replace an existing value (it waits for a test and activation)')}</label>
      <button className="btn primary" disabled={busy || !status.stepUp.active}>{tr('احفظ', 'Save')}</button>
      {!status.stepUp.active && <p className="ctl-note">{tr('أكّد هويتك أعلاه أولًا.', 'Confirm your identity above first.')}</p>}
    </form>
  </div>;
}
