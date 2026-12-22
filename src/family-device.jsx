import React, {useEffect, useRef, useState} from 'react';
import {Star, Sun, Moon, Heart, Cat, Fish, Bird, Apple, Rocket, Flower2, Delete, Users, KeyRound, Smartphone, ArrowLeft} from 'lucide-react';
import {api} from './api';

// VP-1: "who is learning?" on the family device, and the parent's setup for it.
// A code is four digits. A picture code is the same four digits shown as pictures: a child who cannot read numbers yet taps four pictures.
// The pad keeps the same order in Arabic and English (1 2 3 on top), so a code is the same under both.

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

function CodePad({kind, tr, lang, value, onChange, disabled, padRef}) {
  const press = d => { if (!disabled && value.length < 4) onChange(value + d); };
  const picture = kind === 'pictures';
  return <div className="code-pad" ref={padRef}>
    <div className="code-dots" dir="ltr" aria-hidden="true">
      {[0, 1, 2, 3].map(i => <span key={i} className={'code-dot' + (i < value.length ? ' is-full' : '')}/>)}
    </div>
    <span className="visually-hidden" role="status" aria-live="polite">{tr(`أدخلت ${value.length} من 4`, `${value.length} of 4 entered`)}</span>
    <div className="code-keys" dir="ltr" role="group" aria-label={tr('لوحة الرمز', 'Code pad')}>
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(d => {
        const [Icon, ar, en] = PICTURES[d];
        return <button key={d} type="button" className="code-key" aria-disabled={disabled || undefined} onClick={() => press(String(d))} aria-label={picture ? (lang === 'ar' ? ar : en) : String(d)}>
          {picture ? <Icon size={32} aria-hidden="true"/> : d}
        </button>;
      })}
      <button type="button" className="code-key code-erase" aria-disabled={disabled || !value || undefined} onClick={() => { if (!disabled && value) onChange(value.slice(0, -1)); }} aria-label={tr('امسح', 'Erase')}><Delete size={28} aria-hidden="true"/></button>
    </div>
  </div>;
}

/** What each digit looks like in a picture code, so a parent can tell the child "sun, moon, fish, apple". */
function PictureLegend({tr, lang, code}) {
  return <div className="picture-legend" role="group" aria-label={tr('الصور التي تقابل الأرقام', 'The picture for each digit')}>
    {PICTURES.map(([Icon, ar, en], d) => <span key={d} className={'legend-item' + (code.includes(String(d)) ? ' is-used' : '')}><Icon size={24} aria-hidden="true"/><small dir="ltr">{d}</small><span className="visually-hidden">{lang === 'ar' ? ar : en}</span></span>)}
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
  const pad = useRef(null);
  useEffect(() => {
    let live = true;
    api('/family/children').then(r => { if (live) setKids(r.children); }).catch(e => { if (live) { setKids([]); setError(e.message); } });
    return () => { live = false; };
  }, []);
  useEffect(() => { heading.current?.focus(); }, [picked, kids]);
  // after a wrong code the focus goes back to the pad, not to the page
  useEffect(() => { if (error && picked) pad.current?.querySelector('.code-key')?.focus(); }, [error]);
  // a real keyboard: digits and Backspace work without tabbing to a key
  useEffect(() => {
    if (!picked) return undefined;
    const key = e => {
      if (busy || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); setCode(c => (c.length < 4 ? c + e.key : c)); }
      else if (e.key === 'Backspace') { e.preventDefault(); setCode(c => c.slice(0, -1)); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [picked, busy]);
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
        <button type="button" className="who-card" aria-disabled={!k.hasCode || undefined} onClick={() => { if (!k.hasCode) return; setPicked(k); setCode(''); setError(''); }} data-testid="who-child">
          <span className="who-avatar" aria-hidden="true">{[...k.nickname][0]}</span>
          <strong><bdi>{k.nickname}</bdi></strong>
          {!k.hasCode && <span className="who-hint"><KeyRound size={20} aria-hidden="true"/>{tr('اطلب من ولي أمرك وضع رمز لك', 'Ask a parent to set a code for you')}</span>}
        </button></li>)}</ul>}
      <p className="auth-note"><button type="button" className="text-link" onClick={() => nav('/login')}>{tr('أنا ولي أمر', 'I am a parent')}</button></p>
    </>}
    {picked && <>
      <h1 ref={heading} tabIndex={-1}>{tr('أهلًا', 'Hello')} <bdi>{picked.nickname}</bdi></h1>
      <p id="who-hint">{picked.codeKind === 'pictures' ? tr('اضغط على صورك الأربع.', 'Tap your four pictures.') : tr('اكتب رمزك المكوّن من أربعة أرقام.', 'Type your four digit code.')}</p>
      {error && <p className="form-message" role="alert" data-testid="who-error">{errors[error] || tr('حدث خطأ. حاول مرة أخرى.', 'Something went wrong. Try again.')}</p>}
      <CodePad kind={picked.codeKind} tr={tr} lang={lang} value={code} onChange={setCode} disabled={busy} padRef={pad}/>
      <button type="button" className="btn outline" onClick={() => { setPicked(null); setCode(''); setError(''); }}><ArrowLeft size={18} aria-hidden="true" className="flip-rtl"/>{tr('رجوع', 'Back')}</button>
    </>}
  </div></div>;
}

/** In the parent's dashboard: make this device a family device, and set one code per child. Setting up and codes ask for the parent's password. */
export function FamilyDevicePanel({tr, lang, nav, kids}) {
  const [password, setPassword] = useState('');
  const [open, setOpen] = useState(null);       // a child id whose code is being set
  const [code, setCode] = useState('');
  const [kind, setKind] = useState('digits');
  const [msg, setMsg] = useState('');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = ERROR_TEXT(tr);
  const run = async (fn, done, then) => { setBusy(true); setError(''); setMsg(''); try { await fn(); setMsg(done); if (then) then(); } catch (e) { setError(errors[e.message] || tr('حدث خطأ. حاول مرة أخرى.', 'Something went wrong. Try again.')); } finally { setBusy(false); } };
  if (!kids || !kids.length) return null;
  const message = <p className="catalog-note" role="status" aria-live="polite">{msg}</p>;
  const problem = error && <p className="form-message" role="alert">{error}</p>;
  return <section className="white-panel family-device" aria-labelledby="family-device-title">
    <Smartphone size={28} aria-hidden="true"/>
    <h2 id="family-device-title">{tr('جهاز العائلة', 'Family device')}</h2>
    <p>{tr('جهّز هذا الجهاز ليختار كل طفل اسمه ويكتب رمزه. منطقة الأهل تبقى بكلمة سرك. تجهيز الجهاز ووضع الرمز يطلبان كلمة سرك.', 'Set up this device so each child picks their name and types their code. The parent area stays behind your password. Setting up the device and setting a code ask for your password.')}</p>
    <label htmlFor="family-password">{tr('كلمة سرك (لتجهيز الجهاز ولوضع رمز)', 'Your password (to set up the device and to set a code)')}</label>
    <input id="family-password" name="family-confirm" type="password" autoComplete="off" value={password} onChange={e => setPassword(e.target.value)}/>
    <div className="family-actions">
      <button type="button" className="btn primary" disabled={busy || !password} onClick={() => run(() => api('/guardians/family-device', {method: 'POST', body: {password}}), tr('جُهّز هذا الجهاز. يستطيع الأطفال الآن فتح صفحة «من سيتعلّم الآن؟».', 'This device is ready. The children can now open the page “Who is learning?”.'), () => setReady(true))}>{tr('جهّز هذا الجهاز', 'Set up this device')}</button>
      <button type="button" className="btn outline" disabled={busy} onClick={() => { if (confirm(tr('سيخرج كل الأطفال من هذه الأجهزة. هل أنت متأكد؟', 'This signs every child out of the family devices. Continue?'))) run(() => api('/guardians/family-device', {method: 'DELETE'}), tr('أُوقفت كل أجهزة العائلة.', 'All family devices are switched off.'), () => setReady(false)); }}>{tr('أوقف كل الأجهزة', 'Switch off all devices')}</button>
    </div>
    {problem}{message}
    {ready && <p><button type="button" className="btn outline" onClick={() => nav('/who')}>{tr('افتح صفحة «من سيتعلّم الآن؟»', 'Open the page “Who is learning?”')}</button></p>}
    <ul className="who-list">{kids.map(k => <li key={k.id}>
      <button type="button" className="who-card" aria-expanded={open === k.id} onClick={() => { setOpen(open === k.id ? null : k.id); setCode(''); }}>
        <span className="who-avatar" aria-hidden="true">{[...k.nickname][0]}</span><strong><bdi>{k.nickname}</bdi></strong><span className="who-hint"><KeyRound size={20} aria-hidden="true"/>{tr('ضع رمزًا', 'Set a code')}</span>
      </button>
      {open === k.id && <div className="family-code">
        <label>{tr('الرمز (أربعة أرقام)', 'Code (four digits)')}<input inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}/></label>
        <label>{tr('كيف يظهر للطفل', 'How the child sees it')}<select value={kind} onChange={e => setKind(e.target.value)}><option value="digits">{tr('أرقام', 'Digits')}</option><option value="pictures">{tr('صور', 'Pictures')}</option></select></label>
        {kind === 'pictures' && <PictureLegend tr={tr} lang={lang} code={code}/>}
        <button type="button" className="btn primary" disabled={busy || code.length !== 4 || !password} onClick={() => run(() => api('/guardians/learners/' + k.id + '/code', {method: 'PUT', body: {code, kind, password}}), tr('حُفظ الرمز.', 'The code is saved.'), () => setOpen(null))}>{tr('احفظ الرمز', 'Save the code')}</button>
        <button type="button" className="btn outline" disabled={busy} onClick={() => run(() => api('/guardians/learners/' + k.id + '/code', {method: 'DELETE'}), tr('أُزيل الرمز.', 'The code is removed.'))}>{tr('أزل الرمز', 'Remove the code')}</button>
      </div>}
    </li>)}</ul>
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
