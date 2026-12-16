// T015 (P-22): admin CMS. Tree, editor, preview, workflow and versions.
import React, {useEffect, useMemo, useState} from 'react';
import {api} from '../api.js';
import './admin-cms.css';

const STATUSES = ['DRAFT', 'PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED', 'RETIRED'];
const NEXT = {DRAFT: 'PEDAGOGY_REVIEW', PEDAGOGY_REVIEW: 'SAFETY_REVIEW', SAFETY_REVIEW: 'PUBLISHED'};

export function AdminCms({tr, lang, nav}) {
  const [nodes, setNodes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [versions, setVersions] = useState([]);
  const [form, setForm] = useState(null);
  const [preview, setPreview] = useState(null);
  const [band, setBand] = useState('A');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const loadTree = () => api('/admin/content/tree').then(d => setNodes(d.nodes)).catch(e => setError(e.message));
  useEffect(() => { loadTree(); }, []);

  const children = useMemo(() => {
    const map = new Map();
    for (const n of nodes) { const key = n.parent_id || 'root'; if (!map.has(key)) map.set(key, []); map.get(key).push(n); }
    return map;
  }, [nodes]);

  async function open(id) {
    setError(''); setSaved(''); setPreview(null);
    try {
      const [item, vs] = await Promise.all([api('/admin/content/' + id), api('/admin/content/' + id + '/versions')]);
      setSelected(item.item);
      setVersions(vs.versions);
      setForm({titleAr: item.item.title_ar, titleEn: item.item.title_en, source: item.item.source, license: item.item.license, attribution: item.item.attribution, reviewedBy: item.item.reviewed_by, aiGenerated: !!item.item.ai_generated, payload: JSON.stringify(item.item.payload, null, 2)});
    } catch (e) { setError(e.message); }
  }

  async function save() {
    if (!selected || !form) return;
    setError(''); setSaved('');
    let payload;
    try { payload = JSON.parse(form.payload); } catch { setError(tr('صيغة JSON غير صحيحة', 'Invalid JSON')); return; }
    try {
      const body = {...form, payload, aiGenerated: !!form.aiGenerated};
      const result = await api('/admin/content/' + selected.id, {method: 'PATCH', body});
      setSelected(result.item); setSaved(tr('حُفظت المسودة', 'Draft saved'));
      await loadTree();
    } catch (e) { setError(e.message); }
  }

  async function create() {
    setError(''); setSaved('');
    const id = 'c-' + Date.now().toString(36);
    try {
      const made = await api('/admin/content', {method: 'POST', body: {id, kind: 'activity', titleAr: tr('عنصر جديد', 'New item'), titleEn: 'New item', payload: {type: 'choose_one'}, aiGenerated: false}});
      await loadTree();
      await open(made.item.id);
    } catch (e) { setError(e.message); }
  }

  async function fork() {
    if (!selected) return;
    try { await api('/admin/content/' + selected.id + '/fork', {method: 'POST', body: {}}); await open(selected.id); await loadTree(); } catch (e) { setError(e.message); }
  }

  async function move(to) {
    if (!selected) return;
    setError('');
    try { const result = await api('/admin/content/' + selected.id + '/transition', {method: 'POST', body: {to}}); setSelected(result.item); await loadTree(); await open(selected.id); } catch (e) { setError(e.message); }
  }

  async function rollback(version) {
    if (!selected) return;
    try { await api('/admin/content/' + selected.id + '/rollback', {method: 'POST', body: {version}}); await open(selected.id); await loadTree(); } catch (e) { setError(e.message); }
  }

  async function showPreview() {
    if (!selected) return;
    try { const p = await api('/admin/content/' + selected.id + '/preview?band=' + band); setPreview(p.payload); } catch (e) { setError(e.message); }
  }

  const nodeRow = (n) => <button key={n.id + n.version} className="cms-node" onClick={() => open(n.id)}>
    <span>{lang === 'ar' ? n.title_ar : n.title_en}</span><small>{n.kind} · v{n.version} · {n.status}</small>
  </button>;

  function branch(parent, depth) {
    const list = children.get(parent) || [];
    return list.map(n => <div key={n.id + n.version}>
      {nodeRow(n)}{branch(n.id, depth + 1)}
    </div>);
  }

  return <div className="app-content admin-cms">
    <button className="back-link" onClick={() => nav('/admin')}>← {tr('الإدارة', 'Admin')}</button>
    <h1>{tr('نظام المحتوى', 'Content CMS')}</h1>
    {error && <div role="alert" className="form-error">{error}</div>}
    {saved && <p role="status" className="form-success">{saved}</p>}
    <div className="cms-layout">
      <aside className="cms-tree">
        <button className="btn primary" onClick={create}>{tr('عنصر جديد', 'New item')}</button>
        {branch('root', 0)}
      </aside>
      <section className="cms-editor">
        {!selected || !form ? <p>{tr('اختر عنصرًا من الشجرة.', 'Choose an item from the tree.')}</p> : <>
          <h2>{lang === 'ar' ? selected.title_ar : selected.title_en}</h2>
          <p>{selected.kind} · v{selected.version} · {selected.status}</p>
          {selected.status !== 'DRAFT' && <button className="btn outline" onClick={fork}>{tr('أنشئ مسودة جديدة', 'Create a new draft')}</button>}
          <div className="cms-form">
            <label>{tr('العنوان بالعربية', 'Arabic title')}<input value={form.titleAr} onChange={e => setForm({...form, titleAr: e.target.value})}/></label>
            <label>{tr('العنوان بالإنجليزية', 'English title')}<input value={form.titleEn} onChange={e => setForm({...form, titleEn: e.target.value})}/></label>
            <label>{tr('المصدر', 'Source')}<input value={form.source} onChange={e => setForm({...form, source: e.target.value})}/></label>
            <label>{tr('الترخيص', 'License')}<input value={form.license} onChange={e => setForm({...form, license: e.target.value})}/></label>
            <label>{tr('النسب', 'Attribution')}<input value={form.attribution} onChange={e => setForm({...form, attribution: e.target.value})}/></label>
            <label>{tr('المراجع', 'Reviewed by')}<input value={form.reviewedBy} onChange={e => setForm({...form, reviewedBy: e.target.value})}/></label>
            <label className="cms-check"><input type="checkbox" checked={form.aiGenerated} onChange={e => setForm({...form, aiGenerated: e.target.checked})}/>{tr('مولّد بالذكاء الاصطناعي', 'AI generated')}</label>
            <label>{tr('الحمولة (JSON حسب نوع النشاط)', 'Payload (JSON for the activity kind)')}<textarea rows={12} value={form.payload} onChange={e => setForm({...form, payload: e.target.value})}/></label>
            <p className="cms-note">{tr('مفاتيح الإجابة تبقى على الخادم ولا تظهر للمتعلم.', 'Answer keys stay on the server and never reach the learner.')}</p>
            <button className="btn primary" onClick={save} disabled={selected.status !== 'DRAFT'}>{tr('احفظ المسودة', 'Save draft')}</button>
          </div>
          <div className="cms-workflow">
            <h3>{tr('سير المراجعة', 'Workflow')}</h3>
            {NEXT[selected.status] && <button className="btn outline" onClick={() => move(NEXT[selected.status])}>{NEXT[selected.status]}</button>}
            {selected.status !== 'DRAFT' && <button className="btn outline" onClick={() => move('DRAFT')}>{tr('أعد إلى مسودة', 'Return to draft')}</button>}
            {selected.status === 'PUBLISHED' && <button className="btn outline" onClick={() => move('RETIRED')}>{tr('أوقف النشر', 'Retire')}</button>}
          </div>
          <div className="cms-preview">
            <h3>{tr('معاينة كمتعلم', 'Learner preview')}</h3>
            <select value={band} onChange={e => setBand(e.target.value)}>{['A', 'B', 'C', 'D'].map(b => <option key={b} value={b}>{b}</option>)}</select>
            <button className="btn outline" onClick={showPreview}>{tr('عاين', 'Preview')}</button>
            {preview && <pre>{JSON.stringify(preview, null, 2)}</pre>}
          </div>
          <div className="cms-versions">
            <h3>{tr('النسخ', 'Versions')}</h3>
            {versions.map(v => <div key={v.version} className="cms-version"><span>v{v.version} · {v.status}</span>{v.status === 'PUBLISHED' && <button className="btn outline" onClick={() => rollback(v.version)}>{tr('استعد هذه النسخة', 'Roll back to this version')}</button>}</div>)}
          </div>
        </>}
      </section>
    </div>
  </div>;
}
