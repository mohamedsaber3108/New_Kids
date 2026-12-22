// T015 (P-22): admin CMS. Tree, editor, preview, workflow and versions.
import {Tabs} from '../admin-content/index.jsx';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {api} from '../api.js';
import './admin-cms.css';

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
  const [busy, setBusy] = useState(false);
  const [drift, setDrift] = useState([]);
  const lock = useRef(false);
  const ERRORS = {metadata_required: tr('المصدر والترخيص والنسب والمراجع مطلوبة قبل النشر', 'Source, license, attribution and reviewer are required before publishing'), open_draft: tr('توجد مسودة مفتوحة لهذا العنصر', 'This item has an open draft'), not_draft: tr('هذه النسخة لم تعد مسودة', 'This version is no longer a draft'), invalid_transition: tr('هذا الانتقال غير مسموح', 'This step is not allowed'), invalid_payload: tr('الحمولة غير صالحة', 'The payload is not valid'), invalid_questions: tr('الأسئلة غير صالحة', 'The questions are not valid'), already_live: tr('هذه النسخة منشورة الآن', 'This version is already live'), rate_limited: tr('محاولات كثيرة، انتظر قليلًا', 'Too many requests, wait a moment'), payload_id_mismatch: tr('معرّف الحمولة لا يطابق العنصر', 'The payload id does not match the item'), payload_too_large: tr('الحمولة كبيرة جدًا', 'The payload is too large'), four_eyes_required: tr('يجب أن يوافق شخص آخر غير من كتب المسودة أو عدّلها', 'A different person than the one who wrote or edited the draft must do this step'), secret_detected: tr('يبدو أن النص يحتوي على مفتاح أو كلمة سر. أزِله', 'The text looks like it holds a key or a password. Remove it'), immutable: tr('هذه النسخة مقفلة', 'This version is locked'), not_published: tr('هذه النسخة لم تُنشر', 'This version was never published'), version_conflict: tr('تغيّرت النسخة، أعد التحميل', 'The version changed, reload'), exists: tr('المعرّف مستخدم', 'This id is already used'), invalid_fields: tr('بعض الحقول غير صالحة', 'Some fields are not valid'), invalid_parent: tr('العنصر الأب غير صالح', 'The parent is not valid'), server_error: tr('حدث خطأ في الخادم', 'A server error happened')};
  const STATUS = {DRAFT: tr('مسودة', 'Draft'), PEDAGOGY_REVIEW: tr('مراجعة تربوية', 'Pedagogy review'), SAFETY_REVIEW: tr('مراجعة الأمان', 'Safety review'), PUBLISHED: tr('منشور', 'Published'), RETIRED: tr('موقوف', 'Retired')};
  const statusLabel = st => STATUS[st] || st;
  const fail = e => setError(ERRORS[e.message] || tr('حدث خطأ غير متوقع', 'Something unexpected happened'));
  const act = async (fn) => { if (lock.current) return; lock.current = true; setBusy(true); setError(''); setSaved(''); try { await fn(); } catch (e) { fail(e); } finally { lock.current = false; setBusy(false); } };

  const loadTree = () => api('/admin/content/tree').then(d => { setNodes(d.nodes); setDrift(d.drift || []); }).catch(fail);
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
    } catch (e) { fail(e); }
  }

  const save = () => selected && form && act(async () => {
    let payload;
    try { payload = JSON.parse(form.payload); } catch { setError(tr('صيغة JSON غير صحيحة', 'Invalid JSON')); return; }
    const body = {...form, payload, aiGenerated: !!form.aiGenerated};
    const result = await api('/admin/content/' + selected.id, {method: 'PATCH', body});
    setSelected(result.item); setSaved(tr('حُفظت المسودة', 'Draft saved'));
    await loadTree();
  });

  const create = () => act(async () => {
    {
      const made = await api('/admin/content', {method: 'POST', body: {kind: 'activity', titleAr: tr('عنصر جديد', 'New item'), titleEn: 'New item', payload: {type: 'choose_one'}, aiGenerated: false}});
      await loadTree();
      await open(made.item.id);
    }
  });

  const fork = () => selected && act(async () => { await api('/admin/content/' + selected.id + '/fork', {method: 'POST', body: {}}); await open(selected.id); await loadTree(); });

  const move = to => selected && act(async () => { await api('/admin/content/' + selected.id + '/transition', {method: 'POST', body: {to}}); await loadTree(); await open(selected.id); });

  const rollback = version => selected && act(async () => { await api('/admin/content/' + selected.id + '/rollback', {method: 'POST', body: {version}}); await open(selected.id); await loadTree(); });

  async function showPreview() {
    if (!selected) return;
    try { const p = await api('/admin/content/' + selected.id + '/preview?band=' + band); setPreview(p.payload); } catch (e) { fail(e); }
  }

  const nodeRow = (n) => <button key={n.id} className="cms-node" aria-current={selected?.id === n.id ? 'true' : undefined} onClick={() => open(n.id)}>
    <span>{lang === 'ar' ? n.title_ar : n.title_en}</span><small>{n.kind} · v{n.version} · {statusLabel(n.status)}</small>
  </button>;

  function branch(parent, depth) {
    const list = children.get(parent) || [];
    return list.map(n => <div key={n.id}>
      {nodeRow(n)}{branch(n.id, depth + 1)}
    </div>);
  }

  return <div className="app-content admin-cms">
    <button className="back-link" onClick={() => nav('/admin')}>{lang === 'ar' ? '→' : '←'} {tr('الإدارة', 'Admin')}</button>
    <h1>{tr('نظام المحتوى', 'Content CMS')}</h1>
    <Tabs tr={tr} nav={nav} current="/admin/content"/>
    {error && <div role="alert" className="form-error">{error}</div>}
    {saved && <p role="status" className="form-success">{saved}</p>}
    {drift.length > 0 && <p role="note" className="cms-note">{tr('تغيّر ملف المهمات الأصلي بعد الاستيراد لهذه المهمات، والمتعلمون يرون النسخة المستوردة. لتغييرها أنشئ مسودة وانشرها: ', 'The original mission file changed after import for these missions. Learners see the imported version. To change it, create a draft and publish: ')}<bdi dir="ltr">{drift.join(', ')}</bdi></p>}
    <div className="cms-layout">
      <aside className="cms-tree">
        <button className="btn primary" onClick={create} disabled={busy}>{tr('عنصر جديد', 'New item')}</button>
        {branch('root', 0)}
      </aside>
      <section className="cms-editor">
        {!selected || !form ? <p>{tr('اختر عنصرًا من الشجرة.', 'Choose an item from the tree.')}</p> : <>
          <h2>{lang === 'ar' ? selected.title_ar : selected.title_en}</h2>
          <p>{selected.kind} · v{selected.version} · {statusLabel(selected.status)}</p>
          {selected.status !== 'DRAFT' && <button className="btn outline" onClick={fork}>{tr('أنشئ مسودة جديدة', 'Create a new draft')}</button>}
          <div className="cms-form">
            <label>{tr('العنوان بالعربية', 'Arabic title')}<input value={form.titleAr} onChange={e => setForm({...form, titleAr: e.target.value})}/></label>
            <label>{tr('العنوان بالإنجليزية', 'English title')}<input value={form.titleEn} onChange={e => setForm({...form, titleEn: e.target.value})}/></label>
            <label>{tr('المصدر', 'Source')}<input dir="ltr" value={form.source} onChange={e => setForm({...form, source: e.target.value})}/></label>
            <label>{tr('الترخيص', 'License')}<input dir="ltr" value={form.license} onChange={e => setForm({...form, license: e.target.value})}/></label>
            <label>{tr('النسب', 'Attribution')}<input dir="ltr" value={form.attribution} onChange={e => setForm({...form, attribution: e.target.value})}/></label>
            <label>{tr('المراجع', 'Reviewed by')}<input value={form.reviewedBy} onChange={e => setForm({...form, reviewedBy: e.target.value})}/></label>
            <label className="cms-check"><input type="checkbox" checked={form.aiGenerated} onChange={e => setForm({...form, aiGenerated: e.target.checked})}/>{tr('مولّد بالذكاء الاصطناعي', 'AI generated')}</label>
            <label>{tr('الحمولة (JSON حسب نوع النشاط)', 'Payload (JSON for the activity kind)')}<textarea dir="ltr" rows={12} value={form.payload} onChange={e => setForm({...form, payload: e.target.value})}/></label>
            <p className="cms-note">{tr('مفاتيح الإجابة تبقى على الخادم ولا تظهر للمتعلم.', 'Answer keys stay on the server and never reach the learner.')}</p>
            <button className="btn primary" onClick={save} disabled={selected.status !== 'DRAFT' || busy}>{tr('احفظ المسودة', 'Save draft')}</button>
            {selected.status !== 'DRAFT' && <p className="cms-note">{tr('الحفظ متاح للمسودات فقط. أنشئ مسودة جديدة للتعديل.', 'Saving works on drafts only. Create a new draft to edit.')}</p>}
          </div>
          <div className="cms-workflow">
            <h3>{tr('سير المراجعة', 'Workflow')}</h3>
            {NEXT[selected.status] && <button className="btn outline" onClick={() => move(NEXT[selected.status])}>{statusLabel(NEXT[selected.status])}</button>}
            {selected.status !== 'DRAFT' && <button className="btn outline" onClick={() => move('DRAFT')}>{tr('أعد إلى مسودة', 'Return to draft')}</button>}
            {(selected.status === 'PUBLISHED' || (selected.status !== 'RETIRED' && versions.some(v => v.status === 'PUBLISHED'))) && <button className="btn outline" onClick={() => move('RETIRED')}>{tr('أوقف النشر', 'Retire the live version')}</button>}
          </div>
          <div className="cms-preview">
            <h3>{tr('معاينة كمتعلم', 'Learner preview')}</h3>
            <select aria-label={tr('الفئة العمرية', 'Age band')} value={band} onChange={e => setBand(e.target.value)}>{['A', 'B', 'C', 'D'].map(b => <option key={b} value={b}>{b}</option>)}</select>
            <button className="btn outline" onClick={showPreview}>{tr('عاين', 'Preview')}</button>
            {preview && <pre dir="ltr">{JSON.stringify(preview, null, 2)}</pre>}
          </div>
          <div className="cms-versions">
            <h3>{tr('النسخ', 'Versions')}</h3>
            {versions.map(v => <div key={v.version} className="cms-version"><span>v{v.version} · {statusLabel(v.status)}</span>{['PUBLISHED', 'RETIRED'].includes(v.status) && !(v.status === 'PUBLISHED' && v.version === selected.version) && <button className="btn outline" aria-label={tr('استعد النسخة ', 'Roll back to version ') + v.version} onClick={() => rollback(v.version)}>{tr('استعد هذه النسخة', 'Roll back to this version')}</button>}</div>)}
          </div>
        </>}
      </section>
    </div>
  </div>;
}
