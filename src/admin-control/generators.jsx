// T018 (P-69): the generator registry and the coverage gate. Generators are code; here staff see them, see which levels are green, and switch a
// generator on or off (it needs a passing property run for its current version first, and a written reason).
import React, {useEffect, useState} from 'react';
import {api} from '../api.js';

const DOMAIN = {ai: ['الذكاء الاصطناعي', 'AI'], code: ['البرمجة', 'Code'], eng: ['الإنجليزية', 'English'], ent: ['ريادة الأعمال', 'Enterprise'], ct: ['التفكير', 'Thinking'], math: ['الرياضيات', 'Math'], life: ['الحياة', 'Life']};
const KIND = {CONSTRUCTIVE: ['بنائي', 'Constructive'], TEMPLATE_FAMILY: ['عائلة قوالب', 'Template family']};
const TESTS = {not_run: ['لم يُختبر', 'Not run'], passing: ['ناجح', 'Passing'], failing: ['لم ينجح', 'Failing'], stale: ['قديم (نسخة أخرى)', 'Stale (other version)'], too_few_seeds: ['بذور قليلة', 'Too few seeds']};

export function Generators({tr, say}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [pick, setPick] = useState({domain: 'math', level: '1'});
  const [gate, setGate] = useState(null);
  const load = () => api('/admin/generators').then(setData).catch(e => setError(say(e.message)));
  useEffect(() => { load(); }, []);
  useEffect(() => { setGate(null); api('/admin/generators/gate/' + pick.domain + '/' + pick.level).then(setGate).catch(e => setError(say(e.message))); }, [pick.domain, pick.level, data]);
  const reasonOk = reason.trim().length >= 5;
  const toggle = async (g, enable) => {
    if (busy) return; setBusy(true); setError(''); setNotice('');
    try { await api('/admin/generators/' + g.id + '/' + (enable ? 'enable' : 'disable'), {method: 'POST', body: {reason}}); setReason(''); setNotice(enable ? tr('فُعّل المولّد.', 'The generator is on.') : tr('أُوقف المولّد.', 'The generator is off.')); await load(); } catch (e) { setError(say(e.message)); } finally { setBusy(false); }
  };
  const cell = (domain, band) => data.cells.find(c => c.domain === domain && c.band === band);
  const typeWord = t => t.any.join(' | ') + (t.need > 1 ? ' ×' + t.need : '');
  return <div className="ctl-stack">
    <h2>{tr('سجل المولّدات وبوابة التغطية', 'Generator registry and coverage gate')}</h2>
    <p className="ctl-note">{tr('لا تبدأ دفعة محتوى لمستوى إلا عندما يكون مستواه أخضر: كل مهارة وكل نوع إلزامي فيه له مولّد مفعّل ومختبر.', 'A content batch for a level starts only when its level is green: every skill and every mandatory type has an enabled, tested generator.')}</p>
    {error && <p role="alert" className="form-error">{error}</p>}
    {notice && <p role="status" className="form-success">{notice}</p>}
    {!data ? <p>{tr('جارٍ التحميل…', 'Loading…')}</p> : <>
      <p role="status" className="ctl-num-line">{tr('مستويات خضراء: ', 'Green levels: ')}<strong>{data.totals.green} / {data.totals.levels}</strong> · {tr('مولّدات تُحتسب: ', 'Generators that count: ')}<strong>{data.totals.generators}</strong></p>
      <div className="ctl-table-wrap">
        <table className="ctl-table ctl-matrix">
          <caption className="sr-only">{tr('التغطية لكل محور وفئة', 'Coverage for each domain and band')}</caption>
          <thead><tr><th scope="col">{tr('المحور', 'Domain')}</th>{data.bands.map(b => <th scope="col" key={b}>{tr('فئة ', 'Band ')}{b}</th>)}</tr></thead>
          <tbody>{data.domains.map(d => <tr key={d}><th scope="row">{tr(...DOMAIN[d])}</th>
            {data.bands.map(b => { const c = cell(d, b); return <td key={b} className={c.greenLevels === c.levels ? 'is-green' : 'is-red'}>{c.greenLevels}/{c.levels} <small className="ctl-note">{tr('ناقص ', 'missing ')}{c.skillsMissing}+{c.typesMissing}</small></td>; })}
          </tr>)}</tbody>
        </table>
      </div>
      <form className="ctl-form" onSubmit={e => e.preventDefault()}>
        <h3>{tr('بوابة مستوى', 'Gate of one level')}</h3>
        <label>{tr('المحور', 'Domain')}<select value={pick.domain} onChange={e => setPick({...pick, domain: e.target.value})}>{data.domains.map(d => <option key={d} value={d}>{tr(...DOMAIN[d])}</option>)}</select></label>
        <label>{tr('المستوى (1 إلى 24)', 'Level (1 to 24)')}<input dir="ltr" type="number" min="1" max="24" value={pick.level} onChange={e => setPick({...pick, level: e.target.value})}/></label>
        {gate && <div role="status" className={'ctl-gate ' + (gate.allowed ? 'is-green' : 'is-red')}>
          <strong>{gate.allowed ? tr('أخضر: يمكن بدء دفعة.', 'Green: a batch may start.') : tr('أحمر: الدفعة مرفوضة.', 'Red: a batch is refused.')}</strong>
          {gate.gate.missingSkills.length > 0 && <p>{tr('مهارات بلا مولّد: ', 'Skills with no generator: ')}<bdi dir="ltr">{gate.gate.missingSkills.join(', ')}</bdi></p>}
          {gate.gate.missingTypes.length > 0 && <p>{tr('أنواع إلزامية ناقصة: ', 'Mandatory types missing: ')}<bdi dir="ltr">{gate.gate.missingTypes.map(typeWord).join(' · ')}</bdi></p>}
        </div>}
      </form>
      <h3>{tr('المولّدات المسجلة', 'Registered generators')}</h3>
      {data.generators.length === 0 ? <p className="ctl-note">{tr('لا يوجد مولّد مسجل بعد. تُضاف المولّدات في المهام P-37 إلى P-39، وحتى ذلك الحين كل المستويات حمراء.', 'No generator is registered yet. P-37 to P-39 add them, and until then every level is red.')}</p> : <>
        <label className="ctl-form">{tr('السبب (يُسجَّل في السجل)', 'Reason (written to the audit log)')}<input value={reason} onChange={e => setReason(e.target.value)} maxLength={300}/></label>
        <div className="ctl-table-wrap"><table className="ctl-table">
          <caption className="sr-only">{tr('المولّدات', 'Generators')}</caption>
          <thead><tr><th scope="col">ID</th><th scope="col">{tr('النوع', 'Type')}</th><th scope="col">{tr('المحاور', 'Domains')}</th><th scope="col">{tr('الفئات', 'Bands')}</th><th scope="col">{tr('الصنف', 'Kind')}</th><th scope="col">{tr('النسخة', 'Version')}</th><th scope="col">{tr('السعة', 'Capacity')}</th><th scope="col">{tr('الاختبار', 'Tests')}</th><th scope="col">{tr('إجراء', 'Action')}</th></tr></thead>
          <tbody>{data.generators.map(g => <tr key={g.id}>
            <td dir="ltr">{g.id}</td><td dir="ltr">{g.activity_type}</td><td dir="ltr">{g.domains.join(' ')}</td><td dir="ltr">{g.bands.join('')}</td><td>{tr(...KIND[g.kind])}</td><td>v{g.version}</td><td>{g.capacity}</td>
            <td>{tr(...(TESTS[g.tests.status] || TESTS.not_run))} <small className="ctl-note">({g.tests.seeds}/{data.requiredSeeds})</small></td>
            <td>{g.enabled
              ? <button type="button" className="btn outline" disabled={busy || !reasonOk} onClick={() => toggle(g, false)} aria-label={tr('أوقف ', 'Switch off ') + g.id}>{tr('أوقف', 'Switch off')}</button>
              : <button type="button" className="btn outline" disabled={busy || !reasonOk || g.tests.status !== 'passing'} onClick={() => toggle(g, true)} aria-label={tr('فعّل ', 'Switch on ') + g.id}>{tr('فعّل', 'Switch on')}</button>}</td>
          </tr>)}</tbody>
        </table></div>
      </>}
    </>}
  </div>;
}
