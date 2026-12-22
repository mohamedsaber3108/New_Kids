import React, {useEffect, useRef, useState} from 'react';
import {Star, Sun, Moon, Heart, Cat, Fish, Bird, Apple, Rocket, Flower2, Delete, Users, KeyRound, Smartphone, ArrowLeft} from 'lucide-react';
import {api} from './api';

// VP-1: "who is learning?" on the family device, and the parent's setup for it.
// A code is four digits. A picture code is the same four digits shown as pictures: a child who cannot read numbers yet taps four pictures.

const PICTURES = [
  [Star, 'نجمة', 'star'], [Sun, 'شمس', 'sun'], [Moon, 'قمر', 'moon'], [Heart, 'قلب', 'heart'], [Cat, 'قطة', 'cat'],
  [Fish, 'سمكة', 'fish'], [Bird, 'عصفور', 'bird'], [Apple, 'تفاحة', 'apple'], [Rocket, 'صاروخ', 'rocket'], [Flower2, 'وردة', 'flower'],
];
const ERROR_TEXT = (tr) => ({
  wrong_code: tr('الرمز غير صحيح. جرّب مرة أخرى.', 'That code is not right. Try again.'),
  code_locked: tr('جرّبت كثيرًا. انتظر قليلًا ثم حاول، أو اطلب من ولي أمرك.', 'Too many tries. Wait a little, then try again, or ask a parent.'),
  code_not_set: tr('لم يضع ولي أمرك رمزًا بعد. اطلب منه ذلك.', 'A parent has not set a code yet. Ask them to.'),
  family_device_required: tr('هذا الجهاز لم يُجهَّز بعد. اطلب من ولي أمرك أن يسجّل الدخول ويجهّزه.', 'This device is not set up yet. Ask a parent to sign in and set it up.'),
  rate_limited: tr('محاولات كثيرة. انتظر قليلًا.', 'Too many tries. Wait a moment.'),
  invalid_password: tr('كلمة السر غير صحيحة.', 'The password is not right.'),
  code_too_easy: tr('الرمز سهل التخمين. اختر رمزًا آخر.', 'That code is too easy to guess. Choose another.'),
  invalid_code: tr('اكتب أربعة أرقام.', 'Type four digits.'),
});

function CodePad({kind, tr, lang, value, onChange, disabled}) {
  const press = d => { if (!disabled && value.length < 4) onChange(value + d); };
  const picture = kind === 'pictures';
  return <div className="code-pad">
    <div className="code-dots" role="img" aria-label={tr(`أدخلت ${value.length} من 4`, `${value.length} of 4 entered`)}>
      {[0, 1, 2, 3].map(i => <span key={i} className={'code-dot' + (i < value.length ? ' is-full' : '')} aria-hidden="true"/>)}
    </div>
    <div className="code-keys" role="group" aria-label={tr('لوحة الرمز', 'Code pad')}>
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(d => {
        const [Icon, ar, en] = PICTURES[d];
        return <button key={d} type="button" className="code-key" disabled={disabled} onClick={() => press(String(d))} aria-label={picture ? (lang === 'ar' ? ar : en) : String(d)}>
          {picture ? <Icon size={32} aria-hidden="true"/> : d}
        </button>;
      })}
      <button type="button" className="code-key code-erase" disabled={disabled || !value} onClick={() => onChange(value.slice(0, -1))} aria-label={tr('امسح', 'Erase')}><Delete size={28} aria-hidden="true"/></button>
    </div>
  </div>;
}

/** /who: the family device. Pick your name, then your code. */
export function WhoPage({tr, lang, nav, onAuth, hydrate}) {
  const [kids, setKids] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = ERROR_TEXT(tr);
  const heading = useRef(null);
  useEffect(() => {
    let live = true;
    api('/family/children').then(r => { if (live) setKids(r.children); }).catch(e => { if (live) { setKids([]); setError(e.message); } });
    return () => { live = false; };
  }, []);
  useEffect(() => { heading.current?.focus(); }, [picked, kids]);
  useEffect(() => {
    if (!picked || code.length !== 4 || busy) return;
    setBusy(true); setError('');
    api('/family/enter', {method: 'POST', body: {learnerId: picked.id, code}})
      .then(async () => { const me = await api('/auth/me'); onAuth(me); await hydrate(me.learnerId); nav('/app'); })
      .catch(e => { setError(e.message); setCode(''); })
      .finally(() => setBusy(false));
  }, [code]);
  return <div className="auth-wrap who-page"><div className="auth-card">
    <div className="auth-icon" aria-hidden="true"><Users size={29}/></div>
    {!picked && <>
      <h1 ref={heading} tabIndex={-1}>{tr('من سيتعلّم الآن؟', 'Who is learning?')}</h1>
      {kids === null && <p role="status">{tr('لحظة…', 'One moment…')}</p>}
      {error && <p className="form-message" role="alert">{errors[error] || tr('حدث خطأ. حاول مرة أخرى.', 'Something went wrong. Try again.')}</p>}
      {kids && kids.length === 0 && !error && <p>{tr('لا يوجد أطفال بعد. اطلب من ولي أمرك أن يضيف ملفك.', 'No children yet. Ask a parent to add your profile.')}</p>}
      {kids && kids.length > 0 && <ul className="who-list">{kids.map(k => <li key={k.id}>
        <button type="button" className="who-card" onClick={() => { setPicked(k); setCode(''); setError(''); }} disabled={!k.hasCode} data-testid="who-child">
          <span className="who-avatar" aria-hidden="true">{[...k.nickname][0]}</span>
          <strong>{k.nickname}</strong>
          {!k.hasCode && <small>{tr('اطلب من ولي أمرك وضع رمز', 'Ask a parent to set a code')}</small>}
        </button></li>)}</ul>}
      <p className="auth-note"><button type="button" className="text-link" onClick={() => nav('/login')}>{tr('أنا ولي أمر', 'I am a parent')}</button></p>
    </>}
    {picked && <>
      <h1 ref={heading} tabIndex={-1}>{tr('أهلًا', 'Hello')} {picked.nickname}</h1>
      <p id="who-hint">{picked.codeKind === 'pictures' ? tr('اضغط على صورك الأربع.', 'Tap your four pictures.') : tr('اكتب رمزك المكوّن من أربعة أرقام.', 'Type your four digit code.')}</p>
      {error && <p className="form-message" role="alert" data-testid="who-error">{errors[error] || tr('حدث خطأ. حاول مرة أخرى.', 'Something went wrong. Try again.')}</p>}
      <CodePad kind={picked.codeKind} tr={tr} lang={lang} value={code} onChange={setCode} disabled={busy}/>
      <button type="button" className="btn outline" onClick={() => { setPicked(null); setCode(''); setError(''); }}><ArrowLeft size={18} aria-hidden="true"/>{tr('رجوع', 'Back')}</button>
    </>}
  </div></div>;
}

/** In the parent's dashboard: make this device a family device, and set one code per child. Every step asks for the parent's password again. */
export function FamilyDevicePanel({tr, kids}) {
  const [password, setPassword] = useState('');
  const [open, setOpen] = useState(null);       // a child id whose code is being set
  const [code, setCode] = useState('');
  const [kind, setKind] = useState('digits');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = ERROR_TEXT(tr);
  const run = async (fn, done) => { setBusy(true); setError(''); setMsg(''); try { await fn(); setMsg(done); setPassword(''); } catch (e) { setError(errors[e.message] || tr('حدث خطأ. حاول مرة أخرى.', 'Something went wrong. Try again.')); } finally { setBusy(false); } };
  if (!kids || !kids.length) return null;
  return <section className="white-panel family-device" aria-labelledby="family-device-title">
    <Smartphone size={28} aria-hidden="true"/>
    <h2 id="family-device-title">{tr('جهاز العائلة', 'Family device')}</h2>
    <p>{tr('جهّز هذا الجهاز ليختار كل طفل اسمه ويكتب رمزه. منطقة الأهل تبقى بكلمة سرك.', 'Set up this device so each child picks their name and types their code. The parent area stays behind your password.')}</p>
    <label>{tr('كلمة سرك', 'Your password')}<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)}/></label>
    <div className="family-actions">
      <button type="button" className="btn primary" disabled={busy || !password} onClick={() => run(() => api('/guardians/family-device', {method: 'POST', body: {password}}), tr('جُهّز هذا الجهاز. افتح /who ليبدأ الأطفال.', 'This device is ready. Open /who so the children can start.'))}>{tr('جهّز هذا الجهاز', 'Set up this device')}</button>
      <button type="button" className="btn outline" disabled={busy} onClick={() => run(() => api('/guardians/family-device', {method: 'DELETE'}), tr('أُوقفت كل أجهزة العائلة.', 'All family devices are switched off.'))}>{tr('أوقف كل الأجهزة', 'Switch off all devices')}</button>
    </div>
    <ul className="who-list">{kids.map(k => <li key={k.id}>
      <button type="button" className="who-card" aria-expanded={open === k.id} onClick={() => { setOpen(open === k.id ? null : k.id); setCode(''); }}>
        <span className="who-avatar" aria-hidden="true">{[...k.nickname][0]}</span><strong>{k.nickname}</strong><KeyRound size={18} aria-hidden="true"/><small>{tr('ضع رمزًا', 'Set a code')}</small>
      </button>
      {open === k.id && <div className="family-code">
        <label>{tr('الرمز (أربعة أرقام)', 'Code (four digits)')}<input inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}/></label>
        <label>{tr('كيف يظهر للطفل', 'How the child sees it')}<select value={kind} onChange={e => setKind(e.target.value)}><option value="digits">{tr('أرقام', 'Digits')}</option><option value="pictures">{tr('صور', 'Pictures')}</option></select></label>
        <button type="button" className="btn primary" disabled={busy || code.length !== 4 || !password} onClick={() => run(() => api('/guardians/learners/' + k.id + '/code', {method: 'PUT', body: {code, kind, password}}), tr('حُفظ الرمز.', 'The code is saved.')).then(() => setOpen(null))}>{tr('احفظ الرمز', 'Save the code')}</button>
        <button type="button" className="btn outline" disabled={busy} onClick={() => run(() => api('/guardians/learners/' + k.id + '/code', {method: 'DELETE'}), tr('أُزيل الرمز.', 'The code is removed.'))}>{tr('أزل الرمز', 'Remove the code')}</button>
      </div>}
    </li>)}</ul>
    {error && <p className="form-message" role="alert">{error}</p>}
    <p className="catalog-note" role="status" aria-live="polite">{msg}</p>
  </section>;
}

/** Shown inside the add-child form when the flag CHILD_CONSENT_STEP is on: a tick box and the password again. */
export function ConsentFields({tr, onChange}) {
  const [on, setOn] = useState(null);
  const [consent, setConsent] = useState(false);
  const [password, setPassword] = useState('');
  useEffect(() => { let live = true; api('/config').then(c => { if (live) setOn(!!c.childConsentStep); }).catch(() => { if (live) setOn(false); }); return () => { live = false; }; }, []);
  useEffect(() => { onChange(on ? {consent, password} : {}); }, [on, consent, password]);
  if (!on) return null;
  return <fieldset className="consent-fields">
    <legend>{tr('إقرار ولي الأمر', 'Parent consent')}</legend>
    <label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/> {tr('أنا ولي أمر هذا الطفل وأوافق على إنشاء ملفه.', 'I am this child’s parent or guardian and I agree to make their profile.')}</label>
    <label>{tr('اكتب كلمة سرك للتأكيد', 'Type your password to confirm')}<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)}/></label>
  </fieldset>;
}
