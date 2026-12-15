// T014 (P-34): schema_version >= 2 mission player. Keys never reach this file.
// Renders the 9-step grammar from MissionPublic. Every activity has a keyboard path.
import React, {useEffect, useState} from 'react';
import {api} from '../api.js';
import './mission-player-v2.css';

function Choice({options, value, onChange, multi = false, lang}) {
  return <div className="mv2-choices" role={multi ? 'group' : 'radiogroup'}>
    {options.map(o => {
      const label = o.text ? (lang === 'ar' ? o.text.ar : o.text.en) : o.label;
      const selected = multi ? (value || []).includes(o.id) : value === o.id;
      return <label key={o.id} className="mv2-choice">
        <input type={multi ? 'checkbox' : 'radio'} checked={selected} onChange={() => {
          if (multi) onChange(selected ? value.filter(x => x !== o.id) : [...(value || []), o.id]);
          else onChange(o.id);
        }}/>
        <span>{label}</span>
      </label>;
    })}
  </div>;
}

export function Activity({activity, lang, tr, onResponse, disabled}) {
  const p = activity.payload;
  const [value, setValue] = useState(null);
  const type = activity.type;
  const respond = next => { setValue(next); onResponse(next); };
  if (type === 'choose_many') return <Choice multi options={p.options} value={value || []} onChange={respond} lang={lang}/>;
  if (type === 'choose_with_reason') return <div>
    <Choice options={p.options} value={value?.optionId} onChange={id => respond({...value, optionId: id})} lang={lang}/>
    <fieldset><legend>{tr('لماذا؟', 'Why?')}</legend>
      <Choice options={p.reasons} value={value?.reasonId} onChange={id => respond({...value, reasonId: id})} lang={lang}/></fieldset>
  </div>;
  if (type === 'true_false_why') return <div>
    <div className="mv2-choices" role="radiogroup">
      {[true, false].map(v => <label key={String(v)} className="mv2-choice"><input type="radio" name="tf" checked={value?.value === v} onChange={() => respond({...value, value: v})}/><span>{v ? tr('صح', 'True') : tr('خطأ', 'False')}</span></label>)}
    </div>
    {p.why_options?.length > 0 && <fieldset><legend>{tr('لماذا؟', 'Why?')}</legend>
      <Choice options={p.why_options} value={value?.whyId} onChange={id => respond({...value, whyId: id})} lang={lang}/></fieldset>}
  </div>;
  if (type === 'order') {
    const items = p.items;
    const order = value || items.map(i => i.id);
    const move = (index, delta) => {
      const next = [...order]; const to = index + delta;
      if (to < 0 || to >= next.length) return;
      [next[index], next[to]] = [next[to], next[index]];
      respond(next);
    };
    return <ol className="mv2-order">
      {order.map((id, i) => <li key={id}><span>{(lang === 'ar' ? items.find(x => x.id === id)?.text?.ar : items.find(x => x.id === id)?.text?.en) || items.find(x => x.id === id)?.label || id}</span>
        <span className="mv2-order-buttons">
          <button type="button" aria-label={tr('حرّك لأعلى', 'Move up')} disabled={disabled || i === 0} onClick={() => move(i, -1)}>↑</button>
          <button type="button" aria-label={tr('حرّك لأسفل', 'Move down')} disabled={disabled || i === order.length - 1} onClick={() => move(i, 1)}>↓</button>
        </span></li>)}
    </ol>;
  }
  if (type === 'sort') {
    const assignments = value?.bins || {};
    const choose = (itemId, targetId) => {
      const bins = {};
      for (const t of p.targets || []) bins[t.id] = [];
      for (const [id, target] of Object.entries({...assignments, [itemId]: targetId})) {
        if (!bins[target]) bins[target] = [];
        if (!bins[target].includes(id)) bins[target].push(id);
      }
      respond({bins});
    };
    return <div className="mv2-fields">{p.items.map(item => <label key={item.id}>{lang === 'ar' ? item.text?.ar : item.text?.en}
      <select value={assignments[item.id] || ''} onChange={e => choose(item.id, e.target.value)}>
        <option value="">{tr('اختر', 'Choose')}</option>
        {(p.targets || []).map(t => <option key={t.id} value={t.id}>{lang === 'ar' ? t.text?.ar : t.text?.en}</option>)}
      </select></label>)}</div>;
  }
  if (type === 'match') {
    const pairs = value?.pairs || [];
    const choose = (itemId, targetId) => {
      const next = pairs.filter(pair => pair[0] !== itemId);
      next.push([itemId, targetId]);
      respond({pairs: next});
    };
    return <div className="mv2-fields">{p.items.map(item => <label key={item.id}>{lang === 'ar' ? item.text?.ar : item.text?.en}
      <select value={pairs.find(pair => pair[0] === item.id)?.[1] || ''} onChange={e => choose(item.id, e.target.value)}>
        <option value="">{tr('اختر', 'Choose')}</option>
        {(p.targets || []).map(t => <option key={t.id} value={t.id}>{lang === 'ar' ? t.text?.ar : t.text?.en}</option>)}
      </select></label>)}</div>;
  }
  if (type === 'cloze') return <div className="mv2-fields">
    {(p.fields || []).map(f => <label key={f.id}>{lang === 'ar' ? f.label.ar : f.label.en}
      <input type={f.kind === 'number' ? 'number' : 'text'} value={value?.[f.id] || ''} onChange={e => respond({...value, answers: {...(value?.answers || {}), [f.id]: e.target.value}})}/>
    </label>)}
  </div>;
  if (type === 'reflect') return <label>{tr('تأمّل', 'Reflect')}
    <textarea rows={3} value={value?.text || ''} onChange={e => respond({text: e.target.value})}/>
  </label>;
  return <p>{tr('هذا النشاط غير مدعوم بعد.', 'This activity is not supported yet.')}</p>;
}

export function MissionPlayerV2({tr, lang, missionId, nav}) {
  const [mission, setMission] = useState(null);
  const [stepN, setStepN] = useState(1);
  const [response, setResponse] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [hint, setHint] = useState(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    Promise.all([api('/learner/missions/' + missionId), api('/learner/missions/' + missionId + '/progress')]).then(([m, p]) => {
      if (!live) return;
      setMission(m.mission);
      if (p.resume === null) setDone(true); else setStepN(p.resume);
    }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [missionId]);

  if (error) return <p role="alert">{error}</p>;
  if (!mission) return <p role="status">{tr('نحمّل المهمة…', 'Loading the mission…')}</p>;
  const step = mission.steps.find(s => s.n === stepN);
  if (done || !step) return <div className="mv2-done"><h2>{tr('أكملت المهمة!', 'Mission complete!')}</h2><button className="btn outline" onClick={() => nav('/app/worlds')}>{tr('كل العوالم', 'All worlds')}</button></div>;

  async function submit() {
    setError('');
    try {
      const result = await api('/learner/missions/' + missionId + '/steps/' + stepN + '/answer', {method: 'POST', body: {response}});
      setFeedback(result);
      if (result.correct) {
        if (result.resume === null) setDone(true); else { setStepN(result.resume); setResponse(null); setHint(null); }
      }
    } catch (e) { setError(e.message); }
  }

  async function nextHint() {
    try { setHint(await api('/hints', {method: 'POST', body: {mission_id: missionId, step: stepN}})); } catch (e) { setError(e.message); }
  }

  return <div className="mv2">
    <p className="mv2-progress">{tr('الخطوة', 'Step')} {stepN} / {mission.steps.length}</p>
    <h2>{lang === 'ar' ? step.say?.ar : step.say?.en}</h2>
    {step.activity.prompt && <p>{lang === 'ar' ? step.activity.prompt.ar : step.activity.prompt.en}</p>}
    <Activity activity={step.activity} lang={lang} tr={tr} onResponse={setResponse} disabled={false}/>
    {feedback && <p role="status" className="mv2-feedback">{lang === 'ar' ? feedback.feedback.ar : feedback.feedback.en}</p>}
    {hint?.text && <p className="mv2-hint" role="note">{lang === 'ar' ? hint.text.ar : hint.text.en}</p>}
    <div className="mv2-actions">
      <button className="btn primary" disabled={!response} onClick={submit}>{tr('تحقق', 'Check')}</button>
      {step.activity.hints_count > 0 && <button className="btn outline" onClick={nextHint}>{tr('تلميح', 'Hint')}</button>}
    </div>
  </div>;
}
