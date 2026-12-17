// T017 (P-67): the engine room. A card per engine (E01 to E35), and for the chosen one: pause with a written reason, the documented safe
// behaviour, the config (versioned, with rollback). A pause that is not enforced yet says so plainly.
import React, {useEffect, useRef, useState} from 'react';
import {api} from '../api.js';

const STATUS = {active: ['يعمل', 'Active'], paused: ['موقوف', 'Paused']};
const FIELD = {
  schedule: ['الجدولة', 'Schedule'], budget_cap_usd: ['حد الميزانية اليومية (دولار)', 'Daily budget cap (USD)'], error_pause_threshold: ['أخطاء في ساعة تُوقف المحرك (0 = لا إيقاف)', 'Errors in one hour that pause it (0 = never)'],
};
const SCHEDULE = {off: ['متوقف', 'Off'], hourly: ['كل ساعة', 'Hourly'], daily: ['يوميًا', 'Daily'], weekly: ['أسبوعيًا', 'Weekly']};

function Detail({tr, say, id, onChanged}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reason, setReason] = useState('');
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const current = useRef(id);
  current.current = id;
  const load = () => api('/admin/engines/' + id).then(d => { if (d.engine.id !== id) return; setError(''); setData(d); setValues(Object.fromEntries(Object.entries(d.engine.config.values).map(([k, v]) => [k, String(v)]))); }).catch(e => { if (current.current === id) setError(say(e.message)); });
  useEffect(() => { setData(null); setError(''); setNotice(''); setReason(''); load(); }, [id]);
  if (!data) return error ? <p role="alert" className="form-error">{error}</p> : <p>{tr('جارٍ التحميل…', 'Loading…')}</p>;
  const e = data.engine, schema = e.config.schema, paused = e.status === 'paused';
  const act = async (fn, done) => { if (busy) return; setBusy(true); setError(''); setNotice(''); try { await fn(); setReason(''); await load(); await onChanged(); setNotice(done); } catch (err) { setError(say(err.message)); } finally { setBusy(false); } };
  const toggle = () => act(() => api('/admin/engines/' + id + (paused ? '/resume' : '/pause'), {method: 'POST', body: {reason}}), paused ? tr('عاد المحرك للعمل.', 'The engine is running again.') : tr('أُوقف المحرك.', 'The engine is paused.'));
  const clean = () => Object.fromEntries(Object.entries(schema).map(([k, f]) => [k, f.type === 'enum' ? values[k] : Number(values[k])]));
  const saveConfig = ev => { ev.preventDefault(); act(() => api('/admin/engines/' + id + '/config', {method: 'PUT', body: {values: clean(), reason}}), tr('حُفظت نسخة جديدة من الإعدادات.', 'A new config version is saved.')); };
  const rollback = version => act(() => api('/admin/engines/' + id + '/config/rollback', {method: 'POST', body: {version, reason}}), tr('أُعيدت الإعدادات إلى نسخة سابقة (كنسخة جديدة).', 'The config went back to an older version (as a new version).'));
  const reasonOk = reason.trim().length >= 5;
  return <section className="ctl-detail" aria-label={e.id + ' ' + e.name}>
    <h3><bdi dir="ltr">{e.id}</bdi> {e.name}</h3>
    {error && <p role="alert" className="form-error">{error}</p>}
    {notice && <p role="status" className="form-success">{notice}</p>}
    <dl className="ctl-facts">
      <div><dt>{tr('الحالة', 'Status')}</dt><dd>{tr(...STATUS[e.status])}{paused && e.pausedReason ? ' · ' + e.pausedReason : ''}</dd></div>
      <div><dt>{tr('البناء', 'Built')}</dt><dd>{e.built ? tr('مبني', 'Built') : tr('لم يُبنَ بعد (', 'Not built yet (') + e.ownerPrompt + ')'}</dd></div>
      <div><dt>{tr('عند الإيقاف', 'When paused')}</dt><dd>{e.fallback.detail}</dd></div>
      <div><dt>{tr('تأثير الإيقاف', 'Pause effect')}</dt><dd>{e.pauseEnforced ? tr('يُطبَّق الآن على التطبيق.', 'Applied now in the app.') : tr('يُسجَّل ويُعرض، ويُطبَّق عند بناء المحرك أو ربطه.', 'Recorded and shown; applied when the engine is built or wired.')}</dd></div>
      <div><dt>{tr('آخر تشغيل', 'Last run')}</dt><dd>{e.lastRun ? <bdi dir="ltr">{new Date(e.lastRun).toLocaleString()}</bdi> : tr('لا يوجد', 'None yet')}</dd></div>
      <div><dt>{tr('أخطاء', 'Errors')}</dt><dd>{tr('آخر ساعة: ', 'Last hour: ')}{e.errors.lastHour} · {tr('آخر يوم: ', 'Last day: ')}{e.errors.lastDay}</dd></div>
      <div><dt>{tr('التكلفة اليوم', 'Cost today')}</dt><dd><bdi dir="ltr">${e.costTodayUsd.toFixed(2)}</bdi></dd></div>
    </dl>
    <form className="ctl-form" onSubmit={saveConfig}>
      <label>{tr('السبب (يُسجَّل في السجل)', 'Reason (written to the audit log)')}<input value={reason} onChange={ev => setReason(ev.target.value)} maxLength={300} aria-describedby={'reason-hint-' + id}/></label>
      <small id={'reason-hint-' + id} className="ctl-note">{tr('5 أحرف على الأقل.', 'At least 5 characters.')}</small>
      <div className="ctl-actions">
        <button type="button" className={'btn ' + (paused ? 'primary' : 'outline')} disabled={busy || !reasonOk} onClick={toggle}>{paused ? tr('أعد التشغيل', 'Resume') : tr('أوقف مؤقتًا', 'Pause')}</button>
      </div>
      <h4>{tr('الإعدادات', 'Config')} <small className="ctl-note">v{e.config.version}</small></h4>
      {Object.entries(schema).map(([k, f]) => <label key={k}>{tr(...FIELD[k])}
        {f.type === 'enum'
          ? <select value={values[k] ?? f.default} onChange={ev => setValues({...values, [k]: ev.target.value})}>{f.values.map(v => <option key={v} value={v}>{tr(...SCHEDULE[v])}</option>)}</select>
          : <input dir="ltr" type="number" inputMode="decimal" min={f.min} max={f.max} step={f.type === 'integer' ? 1 : 'any'} value={values[k] ?? ''} onChange={ev => setValues({...values, [k]: ev.target.value})}/>}
      </label>)}
      <button className="btn primary" disabled={busy || !reasonOk}>{tr('احفظ نسخة جديدة', 'Save a new version')}</button>
    </form>
    {data.configHistory.length > 0 && <>
      <h4>{tr('سجل النسخ', 'Version history')}</h4>
      <ol className="ctl-history">
        {data.configHistory.map(h => <li key={h.version}>
          <span>v{h.version} · <bdi dir="ltr">{new Date(h.createdAt).toLocaleString()}</bdi> · {h.reason}</span>
          {h.version !== e.config.version && <button type="button" className="btn outline" disabled={busy || !reasonOk} onClick={() => rollback(h.version)} aria-label={tr('أعد إلى هذه النسخة ', 'Roll back to version ') + h.version}>{tr('أعد إلى هذه', 'Roll back')}</button>}
        </li>)}
      </ol>
    </>}
  </section>;
}

export function Engines({tr, say}) {
  const [engines, setEngines] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const load = () => api('/admin/engines').then(d => setEngines(d.engines)).catch(e => setError(say(e.message)));
  useEffect(() => { load(); }, []);
  const paused = engines ? engines.filter(e => e.status === 'paused').length : 0;
  return <div className="ctl-stack">
    <h2>{tr('غرفة المحركات', 'Engine room')}</h2>
    <p className="ctl-note">{tr('بطاقة لكل محرك. الإيقاف يعيد السلوك الآمن الموثّق ولا يكسر تجربة الطفل.', 'One card per engine. Pausing falls back to the documented safe behaviour and never breaks the child experience.')}</p>
    {error && <p role="alert" className="form-error">{error}</p>}
    {engines && <p role="status">{tr('محركات موقوفة: ', 'Paused engines: ')}{paused} / {engines.length}</p>}
    <ul className="ctl-engines">
      {(engines || []).map(e => <li key={e.id} className={'ctl-engine is-' + e.status + (selected === e.id ? ' is-selected' : '')}>
        <button type="button" className="ctl-engine-btn" aria-pressed={selected === e.id} onClick={() => setSelected(selected === e.id ? null : e.id)}>
          <span className="ctl-engine-id" dir="ltr">{e.id}</span>
          <span className="ctl-engine-name">{e.name}</span>
          <span className="ctl-chip">{tr(...STATUS[e.status])}</span>
          <small className="ctl-note">{e.built ? tr('مبني', 'Built') : tr('لم يُبنَ', 'Not built')}{e.errors.lastHour ? ' · ' + tr('أخطاء: ', 'Errors: ') + e.errors.lastHour : ''}</small>
        </button>
      </li>)}
    </ul>
    {selected && <Detail tr={tr} say={say} id={selected} onChanged={load}/>}
  </div>;
}
