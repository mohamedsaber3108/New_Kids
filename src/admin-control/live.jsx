// T017 (P-67): the live overview. Aggregate numbers only (the server never sends a child-level row), open alerts and their thresholds.
import React, {useEffect, useRef, useState} from 'react';
import {api} from '../api.js';

const ALERT_TEXT = {
  error_spike: ['ارتفاع في أخطاء أحد المحركات', 'An engine has a spike of errors'],
  cost_over_cap: ['تجاوزت التكلفة اليومية الحد', 'Daily cost passed the limit'],
  item_needs_review: ['بند يحتاج مراجعة بعد انخفاض نجاحه', 'An item needs review after a drop in success'],
  voice_rerender: ['نص صوتي تغيّر ويحتاج إعادة تصنيع', 'Voice text changed and needs a re-render'],
  engine_paused_auto: ['أُوقف محرك تلقائيًا', 'An engine was paused automatically'],
  automation_failed: ['فشلت قاعدة أتمتة', 'An automation rule failed'],
  urgent_report: ['بلاغ عاجل ينتظر مكتب المراجعة', 'An urgent report is waiting at the review desk'],
};
const SEVERITY = {info: ['معلومة', 'Info'], warning: ['تحذير', 'Warning'], critical: ['حرج', 'Critical']};
const THRESHOLD_LABEL = {
  error_spike_count: ['عدد الأخطاء للتنبيه', 'Errors that raise an alert'],
  error_spike_window_min: ['نافذة الأخطاء (دقائق)', 'Error window (minutes)'],
  cost_day_usd: ['حد التكلفة اليومية (دولار، 0 = إيقاف)', 'Daily cost limit (USD, 0 = off)'],
};
const FACTORY = {running: ['يعمل', 'Running'], paused: ['موقوف', 'Paused'], not_built: ['لم يُبنَ بعد', 'Not built yet']};
const REFRESH_MS = 60000;

/** Inline bar chart of the learning minutes per hour. The same numbers are in a table for screen readers. */
function Hours({tr, values}) {
  const max = Math.max(1, ...values.map(v => v || 0));
  const label = tr('دقائق التعلم في كل ساعة اليوم', 'Learning minutes in each hour today');
  return <figure className="ctl-chart">
    <svg viewBox="0 0 240 60" role="img" aria-label={label} preserveAspectRatio="none">
      {values.map((v, h) => <rect key={h} x={h * 10 + 1} y={60 - ((v || 0) / max) * 56} width="8" height={((v || 0) / max) * 56} className="ctl-bar"/>)}
    </svg>
    <figcaption>{label}</figcaption>
    <table className="sr-only"><caption>{label}</caption><thead><tr><th scope="col">{tr('الساعة', 'Hour')}</th><th scope="col">{tr('دقائق', 'Minutes')}</th></tr></thead>
      <tbody>{values.map((v, h) => <tr key={h}><td>{h}</td><td>{v === null ? tr('مخفي (أطفال أقل من الحد)', 'Hidden (too few children)') : v}</td></tr>)}</tbody></table>
  </figure>;
}

function Stat({title, children}) {
  return <li className="ctl-stat"><h3>{title}</h3><p className="ctl-num">{children}</p></li>;
}

export function Live({tr, say, status}) {
  const [data, setData] = useState(null);
  const [thresholds, setThresholds] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({});
  const alive = useRef(true);
  const canWrite = ['OWNER', 'SUPER_ADMIN', 'ADMIN'].includes(status.staffRole);
  const load = () => api('/admin/live').then(d => { if (alive.current) { setData(d); setError(''); } }).catch(e => { if (alive.current) setError(say(e.message)); });
  const loadThresholds = () => canWrite && api('/admin/alerts/thresholds').then(d => { if (alive.current) { setThresholds(d.thresholds); setDraft(Object.fromEntries(Object.entries(d.thresholds).map(([k, v]) => [k, String(v.value)]))); } }).catch(() => {});
  useEffect(() => {
    alive.current = true; load(); loadThresholds();
    const timer = setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
    return () => { alive.current = false; clearInterval(timer); };
  }, []);
  const act = async fn => { if (busy) return; setBusy(true); setError(''); setNotice(''); try { await fn(); await load(); } catch (e) { setError(say(e.message)); } finally { setBusy(false); } };
  const ack = id => act(() => api('/admin/alerts/' + id + '/ack', {method: 'POST', body: {}}));
  const save = key => act(async () => { await api('/admin/alerts/thresholds', {method: 'PUT', body: {key, value: Number(draft[key])}}); setNotice(tr('حُفظت العتبة.', 'The threshold is saved.')); await loadThresholds(); });
  const o = data?.overview;
  const min = o?.privacyMin ?? 5;
  const count = c => (c.hidden ? tr('أقل من ' + min, 'Fewer than ' + min) : c.value);
  const pick = pair => tr(pair[0], pair[1]);
  return <div className="ctl-stack">
    <h2>{tr('النظرة العامة الحية', 'Live overview')}</h2>
    <p className="ctl-note">{tr('أرقام مجمّعة فقط. لا نعرض أي بيانات لطفل بعينه. تتحدث كل دقيقة.', 'Totals only. No data about one child is shown. It updates every minute.')}</p>
    {error && <p role="alert" className="form-error">{error}</p>}
    {notice && <p role="status" className="form-success">{notice}</p>}
    {!o ? <p>{tr('جارٍ التحميل…', 'Loading…')}</p> : <>
      <ul className="ctl-stats" aria-label={tr('مؤشرات اليوم', 'Today numbers')}>
        <Stat title={tr('أطفال نشطون الآن', 'Active children now')}>{count(o.activeLearners)}</Stat>
        <Stat title={tr('دقائق التعلم اليوم', 'Learning minutes today')}>{count(o.learningMinutesToday)}</Stat>
        <Stat title={tr('إتقان جديد اليوم', 'New masteries today')}>{count(o.newMasteriesToday)}</Stat>
        <Stat title={tr('صحة المصنع', 'Factory health')}>{pick(FACTORY[o.factory.status] || FACTORY.not_built)}</Stat>
        <Stat title={tr('التكلفة اليوم', 'Cost today')}><bdi dir="ltr">${o.costTodayUsd.toFixed(2)}</bdi></Stat>
        <Stat title={tr('بلاغات مفتوحة', 'Open reports')}>{o.incidents.openReports}</Stat>
        <Stat title={tr('تنبيهات مفتوحة', 'Open alerts')}>{o.incidents.openAlerts}</Stat>
        <Stat title={tr('محركات موقوفة', 'Paused engines')}>{o.incidents.pausedEngines}</Stat>
      </ul>
      <Hours tr={tr} values={o.learningMinutesByHour}/>
    </>}
    <h2>{tr('التنبيهات', 'Alerts')}</h2>
    {data && data.alerts.length === 0 && <p className="ctl-note">{tr('لا توجد تنبيهات مفتوحة.', 'No open alerts.')}</p>}
    <ul className="ctl-alerts">
      {(data?.alerts || []).map(a => <li key={a.id} className={'ctl-alert is-' + a.severity}>
        <div><strong>{pick(SEVERITY[a.severity])}</strong> · {pick(ALERT_TEXT[a.kind] || ['تنبيه', 'Alert'])}
          {a.engineId && <> · <bdi dir="ltr">{a.engineId}</bdi></>}
          {Object.entries(a.params).length > 0 && <small className="ctl-note"> <bdi dir="ltr">{Object.entries(a.params).map(([k, v]) => k + '=' + v).join(' ')}</bdi></small>}
          <small className="ctl-note"> · <bdi dir="ltr">{new Date(a.createdAt).toLocaleString()}</bdi></small></div>
        {canWrite && <button type="button" className="btn outline" disabled={busy} onClick={() => ack(a.id)} aria-label={tr('تم الاطلاع على التنبيه: ', 'Acknowledge alert: ') + pick(ALERT_TEXT[a.kind] || ['تنبيه', 'Alert'])}>{tr('تم الاطلاع', 'Acknowledge')}</button>}
      </li>)}
    </ul>
    {canWrite && thresholds && <form className="ctl-form" onSubmit={e => e.preventDefault()}>
      <h3>{tr('عتبات التنبيه', 'Alert thresholds')}</h3>
      {Object.entries(thresholds).map(([key, t]) => <div key={key} className="ctl-threshold">
        <label>{pick(THRESHOLD_LABEL[key] || [key, key])}<input dir="ltr" type="number" inputMode="decimal" min={t.min} max={t.max} value={draft[key] ?? ''} onChange={e => setDraft({...draft, [key]: e.target.value})}/></label>
        <button type="button" className="btn outline" disabled={busy || draft[key] === '' || Number(draft[key]) === t.value} onClick={() => save(key)} aria-label={tr('احفظ ', 'Save ') + pick(THRESHOLD_LABEL[key] || [key, key])}>{tr('احفظ', 'Save')}</button>
      </div>)}
    </form>}
  </div>;
}
