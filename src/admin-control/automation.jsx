// T017 (P-67): automation. Rules are made from four safe templates only. A rule must pass a dry-run before it can be switched on.
import React, {useEffect, useState} from 'react';
import {api} from '../api.js';

const TEMPLATE = {
  withdraw_below_threshold: ['بند نجاحه منخفض: اطلب مراجعته', 'Item success is low: ask for a review', 'لا تسحب المحتوى بنفسها: تنبّه الفريق فقط.', 'It never withdraws content by itself: it only alerts staff.'],
  pause_over_cost: ['التكلفة وصلت الحد: أوقف المحرك', 'Cost reached the cap: pause the engine', 'توقف المحرك المحدد وتنبّه الفريق.', 'It pauses that engine and alerts staff.'],
  alert_on_error_spike: ['ارتفاع الأخطاء: نبّه الفريق', 'Error spike: alert staff', 'تنبيه واحد لكل محرك حتى يُطلَّع عليه.', 'One alert per engine until it is acknowledged.'],
  rerender_voice_on_text_change: ['نص صوتي تغيّر: اطلب إعادة التصنيع', 'Voice text changed: ask for a re-render', 'تحتاج بنك الصوت؛ لا تطابق شيئًا قبل ذلك.', 'Needs the voice bank; it matches nothing before that.'],
};
const PARAM = {
  threshold_pct: ['حد النجاح (%)', 'Success threshold (%)'], min_attempts: ['أقل عدد محاولات', 'Minimum attempts'], engine_id: ['المحرك', 'Engine'],
  cap_usd: ['حد التكلفة اليومية (دولار)', 'Daily cost cap (USD)'], count: ['عدد الأخطاء', 'Number of errors'], window_min: ['النافذة (دقائق)', 'Window (minutes)'], max_lines: ['أقصى عدد سطور', 'Maximum lines'],
};
const ACTION = {raise_alert: ['تنبيه', 'Alert'], pause_engine: ['إيقاف محرك', 'Pause engine']};

function Params({tr, spec, values, onChange, engineIds}) {
  return Object.entries(spec).map(([k, f]) => <label key={k}>{tr(...(PARAM[k] || [k, k]))}
    {f.type === 'engine' || f.type === 'engine_or_all'
      ? <select dir="ltr" value={values[k] ?? f.default} onChange={e => onChange({...values, [k]: e.target.value})}>
        {f.type === 'engine_or_all' && <option value="*">{tr('كل المحركات', 'All engines')}</option>}
        {engineIds.map(id => <option key={id} value={id}>{id}</option>)}
      </select>
      : <input dir="ltr" type="number" inputMode="decimal" min={f.min} max={f.max} step={f.type === 'integer' ? 1 : 'any'} value={values[k] ?? ''} onChange={e => onChange({...values, [k]: e.target.value})}/>}
  </label>);
}

const cleanParams = (spec, values) => Object.fromEntries(Object.entries(spec).map(([k, f]) => [k, f.type === 'engine' || f.type === 'engine_or_all' ? values[k] ?? f.default : Number(values[k] ?? f.default)]));

export function Automation({tr, say}) {
  const [rules, setRules] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [engineIds, setEngineIds] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({template: 'alert_on_error_spike', name: '', intervalMin: '15', values: {}});
  const [result, setResult] = useState({});
  const load = () => api('/admin/automation/rules').then(d => setRules(d.rules)).catch(e => setError(say(e.message)));
  useEffect(() => {
    load();
    api('/admin/automation/templates').then(d => setTemplates(d.templates)).catch(e => setError(say(e.message)));
    api('/admin/engines').then(d => setEngineIds(d.engines.map(e => e.id))).catch(() => {});
  }, []);
  const spec = templates.find(t => t.id === form.template)?.params || {};
  const act = async (fn, done) => { if (busy) return; setBusy(true); setError(''); setNotice(''); try { await fn(); await load(); if (done) setNotice(done); } catch (e) { setError(say(e.message)); } finally { setBusy(false); } };
  const create = e => { e.preventDefault(); act(async () => { await api('/admin/automation/rules', {method: 'POST', body: {template: form.template, name: form.name, intervalMin: Number(form.intervalMin), params: cleanParams(spec, form.values)}}); setForm({...form, name: ''}); }, tr('أُنشئت القاعدة. جرّبها أولًا ثم فعّلها.', 'The rule is made. Try it first, then switch it on.')); };
  const dry = id => act(async () => { const r = await api('/admin/automation/rules/' + id + '/dry-run', {method: 'POST', body: {}}); setResult({...result, [id]: r.result}); }, tr('انتهت التجربة. لم يتغير شيء.', 'The try-out is done. Nothing changed.'));
  const post = (id, what, done) => act(() => api('/admin/automation/rules/' + id + '/' + what, {method: 'POST', body: {}}), done);
  const remove = id => { if (!window.confirm(tr('حذف هذه القاعدة؟', 'Delete this rule?'))) return; act(() => api('/admin/automation/rules/' + id, {method: 'DELETE'}), tr('حُذفت القاعدة.', 'The rule is deleted.')); };
  const selected = TEMPLATE[form.template];
  return <div className="ctl-stack">
    <h2>{tr('الأتمتة', 'Automation')}</h2>
    <p className="ctl-note">{tr('قواعد من قوالب آمنة فقط. كل قاعدة تُجرَّب أولًا بلا تنفيذ، وكل تنفيذ يُسجَّل. التشغيل التلقائي يتطلب تشغيل العلم AUTOMATION_ENABLED.', 'Rules come from safe templates only. Each rule is tried first without doing anything, and every run is logged. Automatic running needs the AUTOMATION_ENABLED flag.')}</p>
    {error && <p role="alert" className="form-error">{error}</p>}
    {notice && <p role="status" className="form-success">{notice}</p>}
    <ul className="ctl-rules">
      {(rules || []).map(r => <li key={r.id} className="ctl-rule">
        <h3>{r.name}</h3>
        <p className="ctl-note">{tr(...(TEMPLATE[r.template] || [r.template, r.template]).slice(0, 2))} · {tr('كل ', 'every ')}{r.intervalMin}{tr(' دقيقة', ' min')}</p>
        <p><strong>{r.enabled ? tr('مفعّلة', 'On') : tr('متوقفة', 'Off')}</strong>{r.dryRunCurrent ? ' · ' + tr('جُرّبت بعد آخر تعديل', 'tried after the last edit') : ' · ' + tr('تحتاج تجربة قبل التفعيل', 'needs a try-out before switching on')}{r.lastRunAt ? ' · ' + tr('آخر تشغيل ', 'last run ') : ''}{r.lastRunAt && <bdi dir="ltr">{new Date(r.lastRunAt).toLocaleString()}</bdi>}</p>
        <div className="ctl-actions">
          <button type="button" className="btn outline" disabled={busy} onClick={() => dry(r.id)} aria-label={tr('جرّب القاعدة بلا تنفيذ: ', 'Try the rule without doing anything: ') + r.name}>{tr('جرّب بلا تنفيذ', 'Dry-run')}</button>
          {!r.enabled && <button type="button" className="btn outline" disabled={busy || !r.dryRunCurrent} onClick={() => post(r.id, 'enable', tr('فُعّلت القاعدة.', 'The rule is on.'))} aria-label={tr('فعّل القاعدة: ', 'Switch on the rule: ') + r.name}>{tr('فعّل', 'Switch on')}</button>}
          {r.enabled && <button type="button" className="btn outline" disabled={busy} onClick={() => post(r.id, 'disable', tr('أُوقفت القاعدة.', 'The rule is off.'))} aria-label={tr('أوقف القاعدة: ', 'Switch off the rule: ') + r.name}>{tr('أوقف', 'Switch off')}</button>}
          {r.enabled && <button type="button" className="btn outline" disabled={busy} onClick={() => post(r.id, 'run', tr('نُفّذت القاعدة الآن.', 'The rule ran now.'))} aria-label={tr('نفّذ الآن: ', 'Run now: ') + r.name}>{tr('نفّذ الآن', 'Run now')}</button>}
          <button type="button" className="btn outline" disabled={busy} onClick={() => remove(r.id)} aria-label={tr('احذف القاعدة: ', 'Delete the rule: ') + r.name}>{tr('احذف', 'Delete')}</button>
        </div>
        {result[r.id] && <div className="ctl-dry" role="status">
          <strong>{tr('نتيجة التجربة: ', 'Try-out result: ')}{result[r.id].matched}{tr(' عنصر مطابق', ' matches')}{result[r.id].truncated ? tr(' (نعرض أول 20)', ' (first 20 shown)') : ''}</strong>
          <ul>{result[r.id].actions.map((a, i) => <li key={i}>{tr(...ACTION[a.type])} <bdi dir="ltr">{a.engine_id || a.engineId || (a.params && (a.params.item_id || a.params.line_id)) || ''}</bdi></li>)}</ul>
        </div>}
      </li>)}
      {rules && rules.length === 0 && <li className="ctl-note">{tr('لا توجد قواعد بعد.', 'No rules yet.')}</li>}
    </ul>
    <form className="ctl-form" onSubmit={create}>
      <h3>{tr('قاعدة جديدة', 'New rule')}</h3>
      <label>{tr('القالب', 'Template')}<select value={form.template} onChange={e => setForm({...form, template: e.target.value, values: {}})}>{templates.map(t => <option key={t.id} value={t.id}>{tr(TEMPLATE[t.id]?.[0] || t.id, TEMPLATE[t.id]?.[1] || t.id)}</option>)}</select></label>
      {selected && <p className="ctl-note">{tr(selected[2], selected[3])}</p>}
      <label>{tr('الاسم', 'Name')}<input value={form.name} onChange={e => setForm({...form, name: e.target.value})} maxLength={60} required/></label>
      <Params tr={tr} spec={spec} values={form.values} onChange={values => setForm({...form, values})} engineIds={engineIds}/>
      <label>{tr('يعمل كل (دقائق)', 'Runs every (minutes)')}<input dir="ltr" type="number" min="5" max="1440" value={form.intervalMin} onChange={e => setForm({...form, intervalMin: e.target.value})}/></label>
      <button className="btn primary" disabled={busy || form.name.trim().length < 2}>{tr('أنشئ القاعدة', 'Make the rule')}</button>
    </form>
  </div>;
}
