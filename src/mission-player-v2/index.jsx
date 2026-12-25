// T014 (P-34): schema_version >= 2 mission player. Keys never reach this file.
// Renders the 9-step grammar from MissionPublic. Every activity has a keyboard path.
import React, {useEffect, useRef, useState} from 'react';
import {Character, lookForAge} from '../ui/Companion';
import {companions} from '../data';
import {streakWords} from '../streak-words.js';
import {usePlay} from '../play-config.js';
import {api} from '../api.js';
import {MissionPlayerV3} from './player3.jsx';
import './mission-player-v2.css';

function Choice({options, value, onChange, multi = false, lang, name, ariaLabel}) {
  return <div className="mv2-choices" role={multi ? 'group' : 'radiogroup'} aria-label={ariaLabel}>
    {options.map(o => {
      const label = o.text ? (lang === 'ar' ? o.text.ar : o.text.en) : o.label;
      const selected = multi ? (value || []).includes(o.id) : value === o.id;
      return <label key={o.id} className="mv2-choice">
        <input type={multi ? 'checkbox' : 'radio'} name={multi ? undefined : name} checked={selected} onChange={() => {
          if (multi) onChange(selected ? value.filter(x => x !== o.id) : [...(value || []), o.id]);
          else onChange(o.id);
        }}/>
        <span>{label}</span>
      </label>;
    })}
  </div>;
}

export function Activity({activity, lang, tr, onResponse, band}) {
  const p = activity.payload;
  const [value, setValue] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const type = activity.type;
  const respond = next => { setValue(next); onResponse(next); };
  useEffect(() => { if (['order', 'timeline', 'rank', 'parsons'].includes(type)) onResponse({order: activity.payload.items.map(i => i.id)}); }, []);
  if (['choose_one', 'odd_one_out', 'listen_choose'].includes(type)) return <Choice options={p.options} value={value?.optionId} onChange={id => respond({optionId: id})} lang={lang} name={type} ariaLabel={tr('اختر إجابة', 'Choose an answer')}/>;
  if (type === 'choose_many') return <Choice multi options={p.options} value={value?.optionIds || []} onChange={ids => respond({optionIds: ids})} lang={lang} name="choose_many" ariaLabel={tr('اختر الإجابات', 'Choose the answers')}/>;
  if (type === 'choose_with_reason') return <div>
    <Choice options={p.options} value={value?.optionId} onChange={id => respond({...value, optionId: id})} lang={lang} name="choose_with_reason_option" ariaLabel={tr('اختر إجابة', 'Choose an answer')}/>
    <fieldset><legend>{tr('لماذا؟', 'Why?')}</legend>
      <Choice options={p.reasons} value={value?.reasonId} onChange={id => respond({...value, reasonId: id})} lang={lang} name="choose_with_reason_reason" ariaLabel={tr('اختر السبب', 'Choose the reason')}/></fieldset>
  </div>;
  if (type === 'true_false_why') return <div>
    <div className="mv2-choices" role="radiogroup" aria-label={tr('صح أو خطأ', 'True or false')}>
      {[true, false].map(v => <label key={String(v)} className="mv2-choice"><input type="radio" name="tf" checked={value?.value === v} onChange={() => respond({...value, value: v})}/><span>{v ? tr('صح', 'True') : tr('خطأ', 'False')}</span></label>)}
    </div>
    {p.why_options?.length > 0 && <fieldset><legend>{tr('لماذا؟', 'Why?')}</legend>
      <Choice options={p.why_options} value={value?.whyId} onChange={id => respond({...value, whyId: id})} lang={lang} name="true_false_why_reason" ariaLabel={tr('اختر السبب', 'Choose the reason')}/></fieldset>}
  </div>;
  if (type === 'order' || type === 'timeline' || type === 'rank' || type === 'parsons') {
    const items = p.items;
    const order = value?.order || items.map(i => i.id);
    const move = (index, delta) => {
      const next = [...order]; const to = index + delta;
      if (to < 0 || to >= next.length) return;
      [next[index], next[to]] = [next[to], next[index]];
      setAnnouncement(tr('الموضع', 'Position') + ' ' + (to + 1) + ' / ' + next.length);
      respond({order: next});
    };
    const itemText = id => (lang === 'ar' ? items.find(x => x.id === id)?.text?.ar : items.find(x => x.id === id)?.text?.en) || items.find(x => x.id === id)?.label || id;
    return <div>
      <p role="status" aria-live="polite" className="mv2-live">{announcement}</p>
      <ol className="mv2-order" aria-label={tr('رتّب العناصر', 'Order the items')}>
      {order.map((id, i) => <li key={id}><span>{itemText(id)}</span>
        <span className="mv2-order-buttons">
          <button type="button" aria-label={tr('حرّك لأعلى', 'Move up') + ': ' + itemText(id)} aria-disabled={i === 0} onClick={() => { if (i > 0) move(i, -1); }}>↑</button>
          <button type="button" aria-label={tr('حرّك لأسفل', 'Move down') + ': ' + itemText(id)} aria-disabled={i === order.length - 1} onClick={() => { if (i < order.length - 1) move(i, 1); }}>↓</button>
        </span></li>)}
    </ol>
    </div>;
  }
  if (type === 'sort' || type === 'categorize_table') {
    // The answer is {bins: {targetId: [itemIds]}}; the selects need item -> target, so the answer is turned around here. (Before this, a second choice
    // mixed the two shapes and the bins were wrong once more than one item was placed.)
    const assignments = {};
    for (const [targetId, itemIds] of Object.entries(value?.bins || {})) for (const itemId of Array.isArray(itemIds) ? itemIds : []) assignments[itemId] = targetId;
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
      <input type={f.kind === 'number' ? 'number' : 'text'} value={value?.answers?.[f.id] || ''} onChange={e => respond({...value, answers: {...(value?.answers || {}), [f.id]: e.target.value}})}/>
    </label>)}
  </div>;
  if (['sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build'].includes(type)) {
    const chosen = Array.from({length: p.slots}, (_, i) => value?.slots?.[i] || '');
    const place = (index, id) => { const next = [...chosen]; next[index] = id; respond({slots: next}); };
    const label = id => { const piece = p.palette.find(x => x.id === id); return piece ? (lang === 'ar' ? piece.text.ar : piece.text.en) : ''; };
    const ready = chosen.every(Boolean);
    return <div className="mv2-fields">
      <p role="status" aria-live="polite" className="mv2-live">{chosen.map(label).filter(Boolean).join(' ')}</p>
      {chosen.map((current, index) => <label key={index}>{tr('الخانة', 'Slot')} {index + 1} / {chosen.length}
        <select value={current} onChange={e => place(index, e.target.value)}>
          <option value="">{tr('اختر قطعة', 'Choose a piece')}</option>
          {p.palette.filter(x => x.id === current || !chosen.includes(x.id)).map(x => <option key={x.id} value={x.id}>{lang === 'ar' ? x.text.ar : x.text.en}</option>)}
        </select></label>)}
      {!ready && <p className="mv2-privacy">{tr('املأ كل الخانات ثم اضغط تحقق.', 'Fill every slot, then press Check.')}</p>}
    </div>;
  }
  if (type === 'predict_output') return <div className="mv2-fields">
    <pre dir="ltr" aria-label={tr('الكود', 'The code')}>{p.starter}</pre>
    {(p.visible_tests || []).filter(t => t.input).length > 0 && <ul dir="ltr" aria-label={tr('مدخلات للتجربة', 'Inputs')}>{p.visible_tests.filter(t => t.input).map((t, i) => <li key={i}>{t.input}</li>)}</ul>}
    <label>{tr('ماذا سيطبع الكود؟', 'What will the code print?')}
      <textarea dir="ltr" rows={3} maxLength={2000} value={value?.text || ''} onChange={e => respond({text: e.target.value})}/>
    </label>
    <p className="mv2-privacy">{tr('لن نشغّل الكود. فكّر ثم اكتب ما تتوقعه.', 'Nothing is run. Think, then type what you expect.')}</p>
  </div>;
  if (type === 'estimate') {
    const {min, max} = p.tool, step = p.tool.step || 1;
    const current = value?.value ?? '';
    return <div className="mv2-fields">
      <label>{tr('تقديرك', 'Your estimate')}
        <input type="number" inputMode="decimal" min={min} max={max} step={step} value={current} onChange={e => respond({value: e.target.value})}/>
      </label>
      <label>{tr('اسحب للتقدير', 'Slide to estimate')} ({min} - {max})
        <input type="range" min={min} max={max} step={step} value={current === '' ? min : current} onChange={e => respond({value: e.target.value})}/>
      </label>
    </div>;
  }
  if (type === 'write_short' || type === 'plan_builder') return <div className="mv2-fields">
    {(p.fields || []).map(f => <label key={f.id}>{lang === 'ar' ? f.label.ar : f.label.en}{f.max_words ? ' (' + tr('حتى', 'up to') + ' ' + f.max_words + ' ' + tr('كلمة', 'words') + ')' : ''}
      {f.kind === 'choice'
        ? <select value={value?.answers?.[f.id] || ''} onChange={e => respond({...value, answers: {...(value?.answers || {}), [f.id]: e.target.value}})}>
          <option value="">{tr('اختر', 'Choose')}</option>
          {f.options.map(o => <option key={o.id} value={o.id}>{lang === 'ar' ? o.text.ar : o.text.en}</option>)}
        </select>
        : f.kind === 'text'
          ? <textarea rows={3} maxLength={300} value={value?.answers?.[f.id] || ''} onChange={e => respond({...value, answers: {...(value?.answers || {}), [f.id]: e.target.value}})}/>
          : <input type={f.kind === 'number' ? 'number' : 'text'} maxLength={300} value={value?.answers?.[f.id] || ''} onChange={e => respond({...value, answers: {...(value?.answers || {}), [f.id]: e.target.value}})}/>}
    </label>)}
    <p className="mv2-privacy">{tr('هذا خاص بك وبأسرتك. لا تكتب اسمك أو مدرستك.', 'This stays with you and your family. Do not write your name or school.')}</p>
  </div>;
  if (type === 'reflect') {
    const faces = p.mode === 'reflect_faces' || band === 'A';
    return <div className="mv2-fields">
      {faces && <div className="mv2-choices" role="radiogroup" aria-label={tr('كيف كان الأمر؟', 'How did it go?')}>
        {['😀', '😐', '😟'].map((face, i) => <label key={face} className="mv2-choice"><input type="radio" name="reflect_face" aria-label={[tr('سعيد', 'happy'), tr('عادي', 'okay'), tr('قلق', 'worried')][i]} checked={value?.choice === face} onChange={() => respond({choice: face})}/><span aria-hidden="true">{face}</span></label>)}
      </div>}
      {!faces && <label>{tr('تأمّل (اختياري)', 'Reflect (optional)')}
        <textarea rows={3} value={value?.text || ''} onChange={e => respond({choice: value?.choice, text: e.target.value})}/>
      </label>}
      <p className="mv2-privacy">{tr('هذا خاص بك وبأسرتك. لا تكتب اسمك أو مدرستك.', 'This stays with you and your family. Do not write your name or school.')}</p>
      <button type="button" className="btn outline" onClick={() => respond({skipped: true})}>{tr('تخطَّ الآن', 'Skip for now')}</button>
    </div>;
  }
  return <p>{tr('هذا النشاط غير مدعوم بعد.', 'This activity is not supported yet.')}</p>;
}

const guideOf = mission => companions.find(c => c.id === mission.companion) || companions[0];

// `trial` (VP-2): {renderDone(missionId), base?, query?} plays a mission without an account: other routes, nothing stored, progress kept by the page that owns the trial.
// VP-8: the admin preview as a child uses the same prop with base '/admin/preview' and the band in `query`.
// VP-22: the flag PLAYER_V3 chooses the player. The answer of the server is kept for the life of the page.
let playerFlag = null;
export function MissionPlayerV2(props) {
  const [v3, setV3] = useState(playerFlag);
  useEffect(() => { if (playerFlag === null) api('/config').then(c => { playerFlag = !!c.playerV3; }, () => { /* no answer: the first player */ }).then(() => setV3(!!playerFlag)); }, []);
  if (v3 === null) return <p role="status">{props.tr('نحمّل المهمة…', 'Loading the mission…')}</p>;
  return v3 ? <MissionPlayerV3 {...props}/> : <MissionPlayerFirst {...props}/>;
}

/** VP-3: with payments open, a mission beyond the free level shows a calm lock. The child is told to ask a parent; only a parent can pay. */
export function MissionLocked({tr, nav}) {
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return <div className="mv2-lock" role="status"><h2 ref={heading} tabIndex={-1}>{tr('هذه المهمة تفتح مع باقة', 'This mission opens with a plan')}</h2><p>{tr('اطلب من أحد والديك أن يفتح لك كل المستويات.', 'Ask a parent to open all the levels for you.')}</p><button className="btn outline" onClick={() => nav('/app/worlds')}>{tr('كل العوالم', 'All worlds')}</button></div>;
}

/** VP-7: the mission is finished: the day so far and the next step (a child account only; a trial has its own end). */
/** VP-16 (step 17, flag TEACH_BACK): the child explains one idea to a grown-up or to a toy. Nothing is recorded and nothing is sent. */
function TeachBack({tr, lang, mission}) {
  const [told, setTold] = useState(false);
  const L = v => (lang === 'ar' ? v?.ar : v?.en) || '', ask = mission.steps.find(s => s.activity.type !== 'reflect');
  if (!ask) return null;
  return <section className="teach-back" data-testid="teach-back"><h3>{tr('احكيها لحد كبير', 'Teach a grown-up')}</h3>
    {told ? <p role="status">{tr('جميل! من يشرح فكرة يفهمها أكثر.', 'Lovely! When you explain an idea, you understand it better.')}</p> : <>
      <ol><li>{tr('اشرح بكلامك:', 'Explain in your own words:')} <strong>{L(mission.title)}</strong></li><li>{tr('ثم اسأل:', 'Then ask:')} {L(ask.activity.payload.stem)}</li><li>{tr('لا يوجد أحد بجانبك؟ اشرحها للعبتك.', 'Nobody near you? Explain it to a toy.')}</li></ol>
      <button className="btn outline" onClick={() => setTold(true)}>{tr('شرحتها', 'I explained it')}</button></>}
  </section>;
}

export function MissionDone({tr, lang, nav, mission, onFinished}) {
  const play = usePlay();
  const [after, setAfter] = useState(null);
  const heading = useRef(null);
  useEffect(() => {
    let live = true;
    heading.current?.focus();
    onFinished?.(); // XP, badges and progress of the account are read again
    api('/learner/today').then(t => { if (live) setAfter(t); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return <div className="mv2-done"><Character person={guideOf(mission)} size="lg" look={lookForAge(mission.band)} mood="happy"/><h2 ref={heading} tabIndex={-1}>{tr('أكملت المهمة!', 'Mission complete!')}</h2>
    {after && <p className="mv2-reward" data-testid="reward">{tr('مهمات اليوم', 'Missions today')}: <bdi dir="ltr">{after.goal.count} / {after.goal.target}</bdi>{after.streak > 0 ? <> · <bdi dir="ltr">{after.streak}</bdi> {streakWords(after.streak, tr)}</> : null}</p>}
    {after?.plan && <div className="mv2-next" data-testid="next-step"><p>{tr('الخطوة التالية', 'Next step')}: <strong>{lang === 'ar' ? after.plan.title.ar : after.plan.title.en}</strong></p><button className="btn primary" onClick={() => nav('/app/missions/v2/' + after.plan.id)}>{tr('ابدأ', 'Start')}</button></div>}
    {play.teachBack && <TeachBack {...{tr, lang, mission}}/>}
    <div className="mv2-actions"><button className="btn outline" onClick={() => nav('/app')}>{tr('بيتي', 'My home')}</button><button className="btn outline" onClick={() => nav('/app/worlds')}>{tr('كل العوالم', 'All worlds')}</button></div></div>;
}

function MissionPlayerFirst({tr, lang, missionId, nav, trial, onFinished}) {
  const [mission, setMission] = useState(null);
  const [stepN, setStepN] = useState(1);
  const [response, setResponse] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [hint, setHint] = useState(null);
  const [hintDone, setHintDone] = useState(false);
  const [hintsTaken, setHintsTaken] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [locked, setLocked] = useState(false);
  const [restarted, setRestarted] = useState(false);
  const headingRef = useRef(null);
  const seenStep = useRef(null);
  // Keyboard and screen reader: when the step changes or the mission ends, focus moves to the new heading so it is read out (not on the first load).
  useEffect(() => {
    if (!mission) return;
    if (seenStep.current !== null && seenStep.current !== stepN + (done ? 'x' : '')) headingRef.current?.focus();
    seenStep.current = stepN + (done ? 'x' : '');
  }, [stepN, done, mission]);

  useEffect(() => {
    let live = true;
    setLocked(false);
    if (trial) {
      api((trial.base || '/trial') + '/missions/' + missionId + (trial.query || '')).then(m => { if (live) { setMission(m.mission); setStepN(m.mission.steps[0].n); } })
        .catch(() => { if (live) setLoadError(tr('تعذّر تحميل المهمة. حاول مرة أخرى.', 'We could not load the mission. Please try again.')); });
      return () => { live = false; };
    }
    Promise.all([api('/learner/missions/' + missionId), api('/learner/missions/' + missionId + '/progress')]).then(([m, p]) => {
      if (!live) return;
      setMission(m.mission);
      if (p.resume === null) setDone(true); else setStepN(p.resume);
      setRestarted(!!p.restarted);
      const current = p.steps?.find(x => x.step === p.resume);
      const stepInfo = m.mission.steps.find(x => x.n === p.resume);
      if (current?.hint?.text) setHint(current.hint);
      if (current && stepInfo && current.hintsUsed >= stepInfo.activity.hints_count) setHintDone(true);
    }).catch(e => { if (!live) return; if (e.message === 'plan_required') setLocked(true); else setLoadError(tr('تعذّر تحميل المهمة. حاول مرة أخرى.', 'We could not load the mission. Please try again.')); });
    return () => { live = false; };
  }, [missionId]);

  if (locked) return <MissionLocked tr={tr} nav={nav}/>;
  if (loadError) return <p role="alert">{loadError}</p>;
  if (!mission) return <p role="status">{tr('نحمّل المهمة…', 'Loading the mission…')}</p>;
  const step = mission.steps.find(s => s.n === stepN);
  if ((done || !step) && trial) return <div className="mv2-done">{trial.renderDone(missionId)}</div>;
  if (done || !step) return <MissionDone {...{tr, lang, nav, mission, onFinished}}/>;

  async function submit() {
    setError('');
    try {
      const result = await api(trial ? (trial.base || '/trial') + '/missions/' + missionId + '/steps/' + stepN + '/answer' : '/learner/missions/' + missionId + '/steps/' + stepN + '/answer', {method: 'POST', body: trial ? {response, hintsUsed: hintsTaken} : {response}});
      setFeedback(result);
      if (!result.next_hint_available) setHintDone(true);
      if (result.correct) {
        if (result.resume === null) setDone(true); else { setStepN(result.resume); setResponse(null); setFeedback(null); setHint(null); setHintDone(false); setHintsTaken(0); }
      }
    } catch (e) { if (e.message === 'plan_required') setLocked(true); else setError(e.message); }
  }

  async function nextHint() {
    setError('');
    try {
      const next = await api(trial ? (trial.base || '/trial') + '/hint' : '/hints', {method: 'POST', body: trial ? {mission_id: missionId, step: stepN, used: hintsTaken} : {mission_id: missionId, step: stepN}});
      if (next && next.rung != null) {
        setHint(next); setHintsTaken(next.rung);
        if (next.rung >= step.activity.hints_count) setHintDone(true);
      } else setHintDone(true);
    } catch (e) { if (e.message === 'plan_required') setLocked(true); else setError(e.message); }
  }

  return <div className="mv2" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
    <div className="mv2-top"><Character person={guideOf(mission)} size="sm" live look={lookForAge(mission.band)} mood={feedback?.feedback_state === 'incorrect' ? 'encouraging' : hint?.text ? 'thinking' : 'idle'}/><p className="mv2-progress">{tr('الخطوة', 'Step')} {stepN} / {mission.steps.length}</p></div>
    <h2 ref={headingRef} tabIndex={-1}>{lang === 'ar' ? step.say?.ar : step.say?.en}</h2>
    {restarted && stepN === 1 && <p className="mv2-reward">{tr('جهّزنا لك أسئلة أحلى في المهمة دي، فهنبدأها من الأول.', 'We made nicer questions for this mission, so it starts again.')}</p>}
    <p className="mv2-stem">{lang === 'ar' ? step.activity.payload.stem?.ar : step.activity.payload.stem?.en}</p>
    {step.activity.prompt && <p>{lang === 'ar' ? step.activity.prompt.ar : step.activity.prompt.en}</p>}
    <Activity key={stepN} activity={step.activity} lang={lang} tr={tr} band={mission.band} onResponse={r => { setResponse(r); setFeedback(null); setError(''); }}/>
    {feedback?.feedback && <p role="status" className="mv2-feedback">{lang === 'ar' ? feedback.feedback.ar : feedback.feedback.en}</p>}
    <div role="status">{hint?.text && <p className="mv2-hint">{lang === 'ar' ? hint.text.ar : hint.text.en}</p>}</div>
    {error && <p role="alert" className="mv2-error">{tr('لنحاول مرة أخرى.', 'Let’s try again.')}</p>}
    <div className="mv2-actions">
      <button className="btn primary" disabled={!response || (Array.isArray(response) && response.length === 0) || (Array.isArray(response?.optionIds) && response.optionIds.length === 0)} onClick={submit}>{tr('تحقق', 'Check')}</button>
      {step.activity.hints_count > 0 && !hintDone && <button className="btn outline" onClick={nextHint}>{tr('تلميح', 'Hint')}</button>}
      {feedback?.feedback_state === 'incorrect' && step.activity.hints_count > 0 && !hintDone && <span>{tr('جرّب تلميحًا يساعدك.', 'Try a hint to help you.')}</span>}
    </div>
  </div>;
}
