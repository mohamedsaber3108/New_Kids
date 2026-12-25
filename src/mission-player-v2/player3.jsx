// VP-22 (steps 07 to 11, flag PLAYER_V3): a mission for a child. One step on a quiet page, touch, a picture, a reason after every answer, a voice from the device.
// The server still decides what is right. The answers have the same shapes as in the first player.
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Check, RotateCcw, Volume2, X} from 'lucide-react';
import {Character, lookForAge} from '../ui/Companion';
import {companions} from '../data';
import {curriculumWorlds} from '../learning-worlds.js';
import {api} from '../api.js';
import {Visual} from '../visuals/index.jsx';
import {autoRead, readAloud, stopReading, useDeviceVoice} from '../read-aloud.js';
import {Activity, MissionDone, MissionLocked} from './index.jsx';
import {Build, Fields, Match, Order, Sort} from './touch.jsx';
import {usePlay} from '../play-config.js';
import './player3.css';

const TOUCH = {sort: Sort, categorize_table: Sort, match: Match, order: Order, timeline: Order, rank: Order, parsons: Order, sentence_puzzle: Build, argument_puzzle: Build, equation_build: Build, pattern_build: Build, write_short: Fields, plan_builder: Fields};
const bare = t => String(t || '').replace(/[\s.!؟?،,:]+/g, ' ').trim();
const guideOf = mission => { const world = curriculumWorlds.find(w => mission.id.startsWith(w.domain + '.')); return companions.find(c => c.id === (mission.companion || world?.companion)) || companions[0]; };

/** What is still missing before the answer can be checked, or '' when it is ready. */
export function missing(activity, r, tr) {
  const p = activity.payload, type = activity.type;
  if (!r) return type === 'reflect' ? tr('اختر ما يناسبك', 'Choose what fits you') : tr('اختر إجابتك أولًا', 'Choose your answer first');
  if (type === 'true_false_why' && p.why_options?.length) { if (r.value === undefined) return tr('اختر صح أو خطأ', 'Choose true or false'); if (!r.whyId) return tr('اختر السبب', 'Choose the reason'); }
  if (type === 'choose_with_reason') { if (!r.optionId) return tr('اختر إجابتك أولًا', 'Choose your answer first'); if (!r.reasonId) return tr('اختر السبب', 'Choose the reason'); }
  if (type === 'choose_many' && !r.optionIds?.length) return tr('اختر إجابتك أولًا', 'Choose your answer first');
  if (r.bins) { const left = p.items.length - Object.values(r.bins).flat().length; if (left > 0) return tr(`باقي ${left} من البطاقات`, `${left} cards left`); }
  if (type === 'match' && r.pairs.length < p.items.length) return tr('صِل كل البطاقات', 'Join every card');
  if (r.slots && !r.slots.every(Boolean)) return tr('املأ كل الخانات', 'Fill every slot');
  return '';
}

export function MissionPlayerV3({tr, lang, missionId, nav, trial, onFinished, voiceOn = true, learnerId = null}) {
  const L = v => (lang === 'ar' ? v?.ar : v?.en) || '';
  const [mission, setMission] = useState(null);
  const [stepN, setStepN] = useState(1);
  const [response, setResponse] = useState(null);
  const [result, setResult] = useState(null); // the reply to the last check of this step
  const [tries, setTries] = useState(0);
  const [round, setRound] = useState(0); // a new round draws the answers again
  const [hint, setHint] = useState(null);
  const [hintDone, setHintDone] = useState(false);
  const [hintsTaken, setHintsTaken] = useState(0);
  const play = usePlay();
  const [other, setOther] = useState(null); // a second example ("explain it another way")
  const [sure, setSure] = useState('');  // '' | 'yes' | 'some' | 'no': asked for the child, never sent and never scored
  const [wrong, setWrong] = useState(null); // the first wrong answer of this step, for a mistake card
  const [kept, setKept] = useState('');  // '' | 'kept' | 'full'
  const [similar, setSimilar] = useState(null); // {activity, visual, response, result}
  const [end, setEnd] = useState('');  // '' | 'done' | 'locked'
  const [restarted, setRestarted] = useState(false); // the mission was made new since the child was here
  const [problem, setProblem] = useState(''); // '' | 'load' | 'network' | 'private'
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(() => autoRead(learnerId));
  const heading = useRef(null), next = useRef(null), seen = useRef(null), alive = useRef(true);
  const hasVoice = useDeviceVoice(lang) && voiceOn;
  const say = useCallback(text => { if (reading && hasVoice) readAloud(text, lang); }, [reading, hasVoice, lang]);

  useEffect(() => { alive.current = true; return () => { alive.current = false; stopReading(); }; }, []);
  // the site menu leaves while the mission is played and is back when it ends
  useEffect(() => { document.body.classList.toggle('in-mission', !end); return () => document.body.classList.remove('in-mission'); }, [end]);

  const load = useCallback(() => {
    setProblem('');
    const base = trial ? (trial.base || '/trial') : '/learner';
    const wanted = trial ? [api(base + '/missions/' + missionId + (trial.query || ''))] : [api(base + '/missions/' + missionId), api(base + '/missions/' + missionId + '/progress')];
    Promise.all(wanted).then(([m, p]) => {
      if (!alive.current) return;
      setMission(m.mission);
      if (!p) { setStepN(m.mission.steps[0].n); return; }
      if (p.resume === null) { setEnd('done'); return; }
      setStepN(p.resume); setRestarted(!!p.restarted);
      const row = p.steps?.find(x => x.step === p.resume), info = m.mission.steps.find(x => x.n === p.resume);
      if (!row || !info) return;
      setTries(row.attempts || 0); setHintsTaken(row.hintsUsed || 0);
      if (row.hint?.text) setHint(row.hint);
      if (row.hintsUsed >= info.activity.hints_count) setHintDone(true);
    }).catch(e => { if (alive.current) { if (e.message === 'plan_required') setEnd('locked'); else setProblem('load'); } });
  }, [missionId]);
  useEffect(load, [load]);

  const step = mission?.steps.find(s => s.n === stepN);
  // a new step is read to a screen reader by moving to its question, and to a child who asked for it
  useEffect(() => {
    if (!step || end) return;
    if (seen.current !== null && seen.current !== stepN) heading.current?.focus();
    seen.current = stepN;
    window.scrollTo?.(0, 0);
    say(L(step.activity.payload.stem));
  }, [stepN, mission, end]);
  useEffect(() => { if (result?.correct || similar?.result) next.current?.focus({preventScroll: true}); }, [result, similar?.result]);

  if (end === 'locked') return <MissionLocked tr={tr} nav={nav}/>;
  if (problem === 'load') return <div className="mv3 mv3-load"><p role="alert">{tr('تعذّر تحميل المهمة.', 'We could not load the mission.')}</p><button className="btn primary" onClick={load}>{tr('حاول مرة أخرى', 'Try again')}</button></div>;
  if (!mission) return <p role="status" className="mv3-load">{tr('نحمّل المهمة…', 'Loading the mission…')}</p>;
  if (end === 'done' || !step) return trial ? <div className="mv2-done">{trial.renderDone(missionId)}</div> : <MissionDone {...{tr, lang, nav, mission, onFinished}}/>;

  const stepUrl = (trial ? (trial.base || '/trial') : '/learner') + '/missions/' + missionId + '/steps/' + stepN;
  const ask = async fn => { setBusy(true); setProblem(''); try { await fn(); } catch (e) { if (!alive.current) return; if (e.message === 'plan_required') setEnd('locked'); else setProblem(e.message === 'private_information' ? 'private' : 'network'); } finally { if (alive.current) setBusy(false); } };
  const check = () => ask(async () => {
    const n = tries + 1;
    const r = await api(stepUrl + '/answer', {method: 'POST', body: trial ? {response, hintsUsed: hintsTaken, attempts: n} : {response}});
    setTries(n); setResult(r); stopReading();
    if (!r.correct && !wrong && step.activity.type !== 'reflect') setWrong(response);
    if (!r.next_hint_available) setHintDone(true);
    if (r.correct && step.activity.type === 'reflect') go(r); // nothing to explain after a feeling
  });
  const help = () => ask(async () => {
    const h = await api(trial ? (trial.base || '/trial') + '/hint' : '/hints', {method: 'POST', body: {mission_id: missionId, step: stepN, ...(trial ? {used: hintsTaken} : {})}});
    if (h?.tryFirst) { setHint({...hint, tryFirst: true}); return; }
    if (h?.rung == null) { setHintDone(true); return; }
    setOther(null); setHint(h); setHintsTaken(h.rung); say(L(h.text));
    if (h.rung >= step.activity.hints_count) setHintDone(true);
  });
  const another = () => ask(async () => { const h = await api('/hints', {method: 'POST', body: {mission_id: missionId, step: stepN, another: true}}); if (h?.text) { setOther(h); say(L(h.text)); } else setHint({...hint, another: false}); });
  const keep = () => ask(async () => { try { await api('/learner/mistakes', {method: 'POST', body: {missionId, step: stepN, response: wrong}}); setKept('kept'); } catch (e) { if (e.message !== 'too_many_cards') throw e; setKept('full'); } });
  const checkSimilar = () => ask(async () => { const r = await api(stepUrl + '/similar', {method: 'POST', body: {response: similar.response}}); setSimilar(s => ({...s, result: r})); });
  function go(r) {
    stopReading();
    if (r.resume === null) { setEnd('done'); return; }
    setStepN(r.resume); setResponse(null); setResult(null); setTries(0); setHint(null); setHintDone(false); setHintsTaken(0); setSimilar(null); setOther(null); setSure(''); setWrong(null); setKept('');
  }
  const again = () => { setSimilar(null); setResult(null); setResponse(null); setRound(x => x + 1); };

  const {activity} = similar || step, picture = similar ? similar.visual : step.visual;
  const stem = L(activity.payload.stem), line = !similar && bare(L(step.say)) !== bare(stem) ? L(step.say) : '';
  const current = similar ? similar.response : response;
  const answer = r => {
    // in the reading mode a choice is read when it is pressed
    const p = activity.payload, id = r && ['whyId', 'reasonId', 'optionId'].find(k => r[k] && r[k] !== current?.[k]);
    if (id) say(L([...(p.options || []), ...(p.why_options || []), ...(p.reasons || [])].find(o => o.id === r[id])?.text));
    if (similar) setSimilar({...similar, response: r}); else { setResponse(r); setResult(null); } setProblem('');
  };
  const reply = similar ? similar.result : result;
  const todo = missing(activity, current, tr);
  const passedOn = !similar && !!result && !result.correct && result.rescued && result.resume !== stepN;
  const closed = !!reply?.correct || passedOn || !!similar?.result;
  const at = mission.steps.findIndex(s => s.n === stepN);

  return <div className="mv3" data-band={mission.band} data-type={activity.type} dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
    <div className="mv3-top">
      <button type="button" className="mv3-icon" aria-label={tr('خروج. مكانك محفوظ.', 'Close. Your place is kept.')} onClick={() => nav(trial?.exit || (trial ? '/try' : '/app'))}><X size={24} aria-hidden="true"/></button>
      <div className="mv3-dots" role="progressbar" aria-valuemin={1} aria-valuemax={mission.steps.length} aria-valuenow={at + 1} aria-label={tr(`الخطوة ${at + 1} من ${mission.steps.length}`, `Step ${at + 1} of ${mission.steps.length}`)}>{mission.steps.map((s, i) => <i key={s.n} data-state={i < at ? 'done' : i === at ? 'now' : 'next'}/>)}</div>
      {hasVoice && <button type="button" className="mv3-icon" aria-pressed={reading} aria-label={tr('اقرأ لي', 'Read it to me')} onClick={() => { const on = !reading; setReading(on); if (on) readAloud(stem, lang); else stopReading(); }}><Volume2 size={24} aria-hidden="true"/></button>}
    </div>
    <div className="mv3-body">
      <div className="mv3-guide"><Character person={guideOf(mission)} size="sm" live look={lookForAge(mission.band)} mood={closed && reply?.correct ? 'happy' : reply ? 'encouraging' : hint ? 'thinking' : 'idle'}/>{line && <p className="mv3-line">{line}</p>}</div>
      {restarted && at === 0 && <p className="mv3-how">{tr('جهّزنا لك أسئلة أحلى في المهمة دي، فهنبدأها من الأول.', 'We made nicer questions for this mission, so it starts again.')}</p>}
      {similar && <p className="mv3-how">{tr('سؤال شبهه للتدريب. لا يؤثر على مهمتك.', 'One like it, for practice. It does not change your mission.')}</p>}
      <h1 className="mv3-stem" ref={heading} tabIndex={-1}>{stem}</h1>
      {picture && <Visual visual={picture} lang={lang}/>}
      {!similar && activity.prompt && <p>{L(activity.prompt)}</p>}
      <fieldset className="mv3-answers" disabled={closed || busy} data-result={reply ? (reply.correct ? 'correct' : 'again') : undefined}>
        <legend className="visually-hidden">{tr('الإجابة', 'Your answer')}</legend>
        <AnswerArea key={`${stepN}-${round}-${!!similar}`} {...{activity, lang, tr, say}} band={mission.band} onResponse={answer}/>
      </fieldset>
      {play.confidenceTap && !trial && !similar && !closed && !todo && activity.type !== 'reflect' && <fieldset className="mv3-sure"><legend>{tr('متأكد من إجابتك؟ (اختياري)', 'How sure are you? (you can skip this)')}</legend>
        {[['yes', tr('متأكد', 'Sure')], ['some', tr('نصف نصف', 'Half and half')], ['no', tr('أخمّن', 'I am guessing')]].map(([k, t]) => <button type="button" key={k} aria-pressed={sure === k} onClick={() => setSure(sure === k ? '' : k)}>{t}</button>)}</fieldset>}
    </div>
    <div className="mv3-foot">
      <div role="status" className="mv3-say">
        {hint?.tryFirst && !closed && !similar && <p className="mv3-note" data-kind="hint">{tr('جرّب إجابة أولًا، وبعدها نشرحها معًا.', 'Try an answer first, then we explain it together.')}</p>}
        {hint?.text && !hint.tryFirst && !closed && !similar && (hint.stage || other ? <div className="mv3-note" data-kind="hint" data-stage={other ? 'another' : hint.stage}><Example {...{hint: other || hint, L, lang, tr}}/>{hint.another && !other && <button type="button" className="mv3-link" disabled={busy} onClick={another}>{tr('اشرحها بطريقة أخرى', 'Explain it another way')}</button>}</div>
          : <p className="mv3-note" data-kind="hint">{L(hint.text)}</p>)}
        {reply && (reply.correct
          ? <div className="mv3-note" data-kind="right"><strong><Check size={20} aria-hidden="true"/> {tr('صح!', 'That is right!')}</strong>{reply.reason && <p>{L(reply.reason)}</p>}</div>
          : <div className="mv3-note" data-kind="again"><strong><RotateCcw size={18} aria-hidden="true"/> {passedOn ? L(result.feedback) : reply.feedback_state === 'near_miss' ? tr('قرّبت. انظر إليها مرة أخرى.', 'Close. Look at it again.') : tr('ليس بعد. انظر إليها مرة أخرى.', 'Not yet. Look at it again.')}</strong>{reply.reason && <p>{L(reply.reason)}</p>}</div>)}
      </div>
      {reply && !similar && sure && <p className="mv3-how">{reply.correct ? (sure === 'yes' ? tr('كنت متأكدًا، وكنت على حق.', 'You were sure, and you were right.') : tr('كنت تعرف أكثر مما ظننت!', 'You knew more than you thought!')) : (sure === 'yes' ? tr('كنت متأكدًا، فهذه الفكرة تستحق نظرة ثانية.', 'You were sure, so this idea is worth a second look.') : tr('شكّك كان في مكانه. هكذا يفكر المتعلم الشاطر.', 'You were right to doubt it. That is how good learners think.'))}</p>}
      {play.mistakeCards && !trial && !similar && closed && wrong && KEEP.has(activity.type) && <p className="mv3-how">{kept === 'kept' ? tr('حفظناها. ستعود إليك بعد أيام.', 'Kept. It comes back to you in a few days.') : kept === 'full' ? tr('بطاقاتك ممتلئة. احذف بطاقة قديمة أولًا.', 'Your cards are full. Delete an old one first.') : <button type="button" className="mv3-link" disabled={busy} onClick={keep}>{tr('احتفظ بهذه الغلطة وتصحيحها', 'Keep this mistake and its fix')}</button>}</p>}
      {problem === 'network' && <p role="alert" className="mv3-note" data-kind="again">{tr('الاتصال انقطع. إجابتك ما زالت هنا.', 'The connection was lost. Your answer is still here.')}</p>}
      {problem === 'private' && <p role="alert" className="mv3-note" data-kind="again">{tr('احذف الاسم أو الرقم أو العنوان، ثم حاول مرة أخرى.', 'Take out the name, number or address, then try again.')}</p>}
      <div className="mv3-actions">
        {similar?.result ? <button ref={next} className="btn primary mv3-main" onClick={again}>{tr('ارجع إلى سؤالك', 'Back to your question')}</button>
          : closed ? <button ref={next} className="btn primary mv3-main" onClick={() => go(result)}>{tr('التالي', 'Next')}</button>
            : <button className="btn primary mv3-main" aria-disabled={!!todo || busy} onClick={() => { if (!todo && !busy) (similar ? checkSimilar : check)(); }}>{todo || (problem === 'network' ? tr('حاول مرة أخرى', 'Try again') : tr('تحقق', 'Check'))}</button>}
        {!closed && !similar && step.activity.hints_count > 0 && !hintDone && <button className="btn outline" disabled={busy} onClick={help}>{tr('ساعدني', 'Help me')}</button>}
        {!closed && !similar && (result?.similar || hint?.similar) && <button className="btn outline" onClick={() => { setSimilar({...(result?.similar || hint.similar), response: null}); setHint(null); }}>{tr('جرّب سؤالًا شبهه', 'Try one like it')}</button>}
      </div>
    </div>
  </div>;
}

// the activities a mistake card can hold (the same list is in server/routes/mistakes.mjs): no typed words
const KEEP = new Set(['choose_one', 'odd_one_out', 'true_false_why', 'choose_many', 'choose_with_reason', 'sort', 'categorize_table', 'match', 'order', 'timeline', 'rank', 'parsons', 'sentence_puzzle', 'pattern_build', 'argument_puzzle', 'equation_build', 'estimate']);

function Example({hint, L, lang, tr}) {
  return <>{hint.stem && <><strong>{tr('مثال يشبهه', 'One like it')}</strong><p>{L(hint.stem)}</p></>}{hint.stage === 'reason' && <strong>{tr('الشرح كله', 'The whole reason')}</strong>}{hint.visual && <Visual visual={hint.visual} lang={lang}/>}<p>{L(hint.text)}</p></>;
}

export function AnswerArea({activity, lang, tr, band, onResponse, say = () => {}}) {
  const Touch = TOUCH[activity.type];
  return Touch ? <TouchAnswer {...{Touch, activity, lang, tr, say, onResponse}}/> : <Activity {...{activity, lang, tr, band, onResponse}}/>;
}

function TouchAnswer({Touch, activity, lang, tr, say, onResponse}) {
  const [value, setValue] = useState(null);
  const respond = v => { setValue(v); onResponse(v); };
  // a list to order is an answer from the start, as it stands
  useEffect(() => { if (Touch === Order) onResponse({order: activity.payload.items.map(i => i.id)}); }, []);
  return <Touch p={activity.payload} value={value} respond={respond} lang={lang} tr={tr} say={say}/>;
}
