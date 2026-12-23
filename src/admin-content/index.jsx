// VP-8: for the owner and the content team. A dashboard of what exists (by world, level, band, kind, activity type and status, and the gaps)
// and a preview that plays any mission as a child of any band, with no child account. The preview scores on the server and forgets.
import React, {useEffect, useState} from 'react';
import {api} from '../api.js';
import {MissionPlayerV2} from '../mission-player-v2/index.jsx';
import {DOMAIN_NAME, SLOT_NAME} from '../catalog.jsx';
import {WorldIcon} from '../ui/WorldIcon.jsx';
import './admin-content.css';

const DOMAINS = ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life'];
const BANDS = ['A', 'B', 'C', 'D'];
const AGES = {A: '7-8', B: '9-10', C: '11-12', D: '13-15'};
const STATUS_NAME = {planned: ['مخططة', 'Planned'], draft: ['مسودة', 'Draft'], reviewed: ['تمت مراجعتها', 'Reviewed'], published: ['منشورة', 'Published']};

export function Tabs({tr, nav, current}) {
  return <nav className="ac-tabs" aria-label={tr('محتوى', 'Content')}>
    {[['/admin/content', tr('المحرر', 'Editor')], ['/admin/content/dashboard', tr('لوحة المحتوى', 'Content dashboard')], ['/admin/content/preview', tr('معاينة كطفل', 'Preview as a child')]].map(([path, label]) =>
      <button key={path} type="button" className="ac-tab" aria-current={current === path ? 'page' : undefined} onClick={() => nav(path)}>{label}</button>)}
  </nav>;
}

function Bar({value, max, label}) {
  return <span className="ac-bar" role="progressbar" aria-valuemin="0" aria-valuemax={max} aria-valuenow={value} aria-label={label}><i style={{width: (max ? Math.round(value / max * 100) : 0) + '%'}}/></span>;
}


/** VP-9: the demo family (flag DEMO_FAMILY): one parent, four children, one in each band. The password shows once. */
function DemoFamily({tr}) {
  const [info, setInfo] = useState(null);
  const [shown, setShown] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    api('/admin/demo-family').then(x => { if (alive) setInfo(x); }).catch(() => { if (alive) setError(tr('تعذّر تحميل العائلة التجريبية.', 'The demo family could not be loaded.')); });
    return () => { alive = false; };
  }, []);
  async function make() {
    setBusy(true); setError('');
    try { const r = await api('/admin/demo-family', {method: 'POST', body: {}}); setShown(r.password); setInfo({enabled: true, exists: r.exists, email: r.email, children: r.children}); }
    catch (e) { setError(e.message === 'not_found' ? tr('العلم DEMO_FAMILY مغلق. افتحه من مركز التحكم أولًا.', 'The flag DEMO_FAMILY is off. Turn it on in the control center first.') : tr('تعذّر إنشاء العائلة.', 'The family could not be made.')); }
    finally { setBusy(false); }
  }
  if (!info && !error) return null;
  return <section className="ac-demo" aria-labelledby="demo-title" data-testid="demo-family">
    <h2 id="demo-title">{tr('العائلة التجريبية', 'Demo family')}</h2>
    <p className="ac-note">{tr('ولي أمر واحد وأربعة أطفال، واحد في كل فئة عمرية، لتجرّب كل شيء على الموقع. لا تستقبل رسائل.', 'One parent and four children, one in each band, to try everything on the site. It cannot receive mail.')}</p>
    {error && <p role="alert" className="form-error">{error}</p>}
    {info && <>
      <p>{tr('البريد', 'Email')}: <code dir="ltr">{info.email}</code> · {info.exists ? tr('موجودة', 'exists') : tr('غير موجودة بعد', 'not made yet')} · {info.enabled ? tr('العلم مفتوح', 'flag on') : tr('العلم مغلق', 'flag off')}</p>
      {info.children.length > 0 && <ul className="ac-chips" data-testid="demo-children">{info.children.map(c => <li key={c.id}><span>{c.nickname}</span> <strong>{c.band}</strong></li>)}</ul>}
      <button type="button" className="btn outline" disabled={busy || !info.enabled} onClick={make}>{tr('اصنع العائلة أو غيّر كلمة سرّها', 'Make or reset the demo family')}</button>
      {shown && <p role="status" className="ac-password" data-testid="demo-password">{tr('كلمة السر (تظهر مرة واحدة):', 'Password (shown once):')} <code dir="ltr">{shown}</code></p>}
    </>}
  </section>;
}

export function ContentDashboard({tr, lang, nav}) {
  const [d, setD] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    api('/admin/curriculum/dashboard').then(x => { if (alive) setD(x); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  const name = x => tr(...(DOMAIN_NAME[x] || [x, x]));
  const status = s => tr(...(STATUS_NAME[s] || [s, s]));
  const slot = s => tr(...(SLOT_NAME[s] || [s, s]));
  return <div className="app-content admin-content" data-testid="content-dashboard">
    <h1>{tr('لوحة المحتوى', 'Content dashboard')}</h1>
    <Tabs tr={tr} nav={nav} current="/admin/content/dashboard"/>
    {failed && <p role="alert" className="form-error">{tr('تعذّر تحميل اللوحة.', 'The dashboard could not be loaded.')}</p>}
    {!d && !failed && <p role="status">{tr('جارٍ التحميل…', 'Loading…')}</p>}
    {d && <>
      <ul className="ac-cards">
        <li data-testid="dash-published"><strong><bdi dir="ltr">{d.published} / {d.total}</bdi></strong><small>{tr('مهمة منشورة وقابلة للعب', 'missions published and playable')}</small><Bar value={d.published} max={d.total} label={tr('منشورة', 'Published')}/></li>
        <li data-testid="dash-steps"><strong><bdi dir="ltr">{d.steps}</bdi></strong><small>{tr('خطوة نشاط في المهمات المنشورة', 'activity steps in the published missions')}</small></li>
        <li data-testid="dash-gaps"><strong><bdi dir="ltr">{d.gaps.levelsEmpty} / {d.gaps.levelsTotal}</bdi></strong><small>{tr('مستوى بلا أي مهمة منشورة', 'levels with no published mission')}</small></li>
      </ul>

      <DemoFamily tr={tr}/>

      <h2>{tr('حسب الحالة', 'By status')}</h2>
      <ul className="ac-chips" data-testid="dash-status">{Object.entries(d.byStatus).map(([k, n]) => <li key={k}><span>{status(k)}</span> <strong><bdi dir="ltr">{n}</bdi></strong></li>)}</ul>

      <h2>{tr('حسب العالم', 'By world')}</h2>
      <div className="ac-scroll"><table className="ac-table" data-testid="dash-worlds">
        <caption className="sr-only">{tr('العوالم', 'Worlds')}</caption>
        <thead><tr><th scope="col">{tr('العالم', 'World')}</th><th scope="col">{tr('منشورة', 'Published')}</th><th scope="col">{tr('مراجَعة', 'Reviewed')}</th><th scope="col">{tr('مسودة', 'Draft')}</th><th scope="col">{tr('مخططة', 'Planned')}</th><th scope="col">{tr('مستويات كاملة', 'Complete levels')}</th><th scope="col">{tr('المستوى التالي بلا مهام', 'Next empty level')}</th></tr></thead>
        <tbody>{d.worlds.map(w => <tr key={w.domain} data-domain={w.domain}>
          <th scope="row"><span className="ac-world"><WorldIcon id={w.domain} size={28}/>{name(w.domain)}</span></th>
          <td>{w.published}</td><td>{w.reviewed}</td><td>{w.draft}</td><td>{w.planned}</td>
          <td><bdi dir="ltr">{w.levelsComplete} / {w.levels}</bdi></td>
          <td>{w.nextLevel ? <button type="button" className="text-link" onClick={() => nav('/admin/content/preview?world=' + w.domain + '&level=' + Math.max(1, w.nextLevel - 1))}>{tr('المستوى', 'Level')} {w.nextLevel}</button> : tr('لا يوجد', 'none')}</td>
        </tr>)}</tbody>
      </table></div>

      <h2>{tr('حسب الفئة العمرية', 'By band')}</h2>
      <ul className="ac-chips" data-testid="dash-bands">{BANDS.filter(b => d.byBand[b]).map(b => <li key={b}><span>{tr('من', 'Ages')} {AGES[b]}</span> <strong><bdi dir="ltr">{d.byBand[b].published} / {d.byBand[b].total}</bdi></strong></li>)}</ul>

      <h2>{tr('حسب نوع المهمة', 'By kind of mission')}</h2>
      <ul className="ac-chips" data-testid="dash-kinds">{Object.entries(d.byKind).map(([k, v]) => <li key={k}><span>{slot(k)}</span> <strong><bdi dir="ltr">{v.published} / {v.total}</bdi></strong></li>)}</ul>

      <h2>{tr('حسب نوع النشاط', 'By activity type')}</h2>
      <ul className="ac-chips" data-testid="dash-types">{Object.entries(d.byActivityType).sort((a, b) => b[1] - a[1]).map(([k, n]) => <li key={k}><span dir="ltr">{k}</span> <strong><bdi dir="ltr">{n}</bdi></strong></li>)}</ul>
    </>}
  </div>;
}

export function PreviewAsChild({tr, lang, nav}) {
  const query = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  const [world, setWorld] = useState(DOMAINS.includes(query.get('world')) ? query.get('world') : 'ai');
  const [level, setLevel] = useState(Math.min(24, Math.max(1, Number(query.get('level')) || 1)));
  const [band, setBand] = useState(BANDS.includes(query.get('band')) ? query.get('band') : '');
  const [list, setList] = useState(null);
  const [mission, setMission] = useState(query.get('mission') || null);
  useEffect(() => {
    let alive = true;
    setList(null);
    api('/curriculum/catalog/' + world + '/' + level).then(r => { if (alive) setList(r.missions); }).catch(() => { if (alive) setList([]); });
    return () => { alive = false; };
  }, [world, level]);
  const playable = (list || []).filter(m => m.playable && m.contentId);
  const title = m => (lang === 'ar' ? m.titleAr : m.titleEn) || m.titleEn || m.titleAr;
  const slot = k => tr(...(SLOT_NAME[k] || [k, k]));
  return <div className="app-content admin-content" data-testid="preview-as-child">
    <h1>{tr('معاينة كطفل', 'Preview as a child')}</h1>
    <Tabs tr={tr} nav={nav} current="/admin/content/preview"/>
    <p className="ac-note">{tr('العب أي مهمة منشورة كما يراها الطفل، لأي فئة عمرية، دون حساب طفل. لا يُحفظ شيء.', 'Play any published mission the way a child sees it, for any band, with no child account. Nothing is saved.')}</p>
    <div className="ac-pick">
      <label>{tr('العالم', 'World')}<select value={world} onChange={e => { setWorld(e.target.value); setMission(null); }}>{DOMAINS.map(d => <option key={d} value={d}>{tr(...DOMAIN_NAME[d])}</option>)}</select></label>
      <label>{tr('المستوى', 'Level')}<select value={level} onChange={e => { setLevel(Number(e.target.value)); setMission(null); }}>{Array.from({length: 24}, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}</select></label>
      <label>{tr('الفئة العمرية', 'Band')}<select value={band} onChange={e => setBand(e.target.value)}><option value="">{tr('كما في المهمة', 'As authored')}</option>{BANDS.map(b => <option key={b} value={b}>{b} · {AGES[b]}</option>)}</select></label>
    </div>
    {!list ? <p role="status">{tr('جارٍ التحميل…', 'Loading…')}</p>
      : !playable.length ? <p data-testid="preview-none">{tr('لا توجد مهمات منشورة في هذا المستوى بعد.', 'No published missions in this level yet.')}</p>
      : <ul className="ac-missions" data-testid="preview-list">{playable.map(m => <li key={m.id}><button type="button" className="btn outline" aria-pressed={mission === m.contentId} data-mission={m.contentId} onClick={() => setMission(m.contentId)}>{slot(m.slot)} · {title(m)}</button></li>)}</ul>}
    {mission && <section className="ac-stage" aria-label={tr('المعاينة', 'Preview')} data-testid="preview-stage">
      <p className="ac-banner" role="note">{tr('معاينة: لا يُحفظ شيء. الفئة:', 'Preview: nothing is saved. Band:')} <strong>{band || tr('كما في المهمة', 'as authored')}</strong></p>
      <MissionPlayerV2 key={mission + band} tr={tr} lang={lang} missionId={mission} nav={nav} trial={{base: '/admin/preview', query: band ? '?band=' + band : '', renderDone: () => <><h2>{tr('انتهت المعاينة', 'Preview finished')}</h2><button type="button" className="btn outline" onClick={() => setMission(null)}>{tr('اختر مهمة أخرى', 'Pick another mission')}</button></>}}/>
    </section>}
  </div>;
}
