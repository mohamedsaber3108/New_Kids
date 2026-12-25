// VP-7: the child's screen for generated practice (flag GENERATED_PRACTICE, answered by /api/learner/practice/*).
// One item at a time, scored on the server. A missed answer costs nothing: the child is invited to try another one.
// With the flag off, or no generator for the skill, the page says so calmly. A free family that used the day's items is told to come back tomorrow.
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {api} from './api.js';
import {Activity} from './mission-player-v2/index.jsx';
import {Character} from './ui/Companion.jsx';
import {companions} from './data';
import {usePlay} from './mission-player-v2/play-config.js';
import './practice-screen.css';

const SKILL = /^[a-z]+\.L\d\d\.s\d$/;

/** The server wants {optionId} for a choice and {text} for a typed output. */
export function answerBody(response) {
  if (typeof response?.optionId === 'string') return {optionId: response.optionId};
  if (Array.isArray(response?.optionIds) && response.optionIds.length) return {optionId: response.optionIds[0]};
  if (typeof response?.text === 'string') return {text: response.text};
  if (typeof response === 'string') return {text: response};
  return null;
}

export function messageFor(code, tr) {
  switch (code) {
    case 'not_found': return tr('هذا التدريب لم يفتح بعد. جرّب مهمة من عالمك.', 'This practice is not open yet. Try a mission from your world.');
    case 'no_generator': return tr('لا توجد أسئلة تدريب لهذه المهارة بعد. جرّب مهمة من عالمك.', 'There are no practice questions for this skill yet. Try a mission from your world.');
    case 'daily_limit': return tr('أنهيت تدريب اليوم. عُد غدًا، أو اطلب من أحد والديك أن يفتح لك المزيد.', 'You finished today’s practice. Come back tomorrow, or ask a parent to open more.');
    case 'learning_time_paused': return tr('وقت التعلّم متوقف الآن. نراك قريبًا.', 'Learning time is paused right now. See you soon.');
    case 'rate_limited': return tr('هدّئ قليلًا ثم حاول مرة أخرى.', 'Slow down a little, then try again.');
    default: return tr('تعذّر تحميل السؤال. حاول مرة أخرى بعد قليل.', 'We could not load the question. Please try again in a moment.');
  }
}

export function GeneratedPractice({tr, lang, nav, skillId}) {
  const [state, setState] = useState({kind: 'loading'});
  const [response, setResponse] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const sending = useRef(false);
  const play = usePlay(), [game, setGame] = useState(false); // VP-16: Azouz's mistake, a game on the same questions
  const load = useCallback(() => {
    if (!SKILL.test(skillId || '')) { setState({kind: 'closed', code: 'no_generator'}); return () => {}; }
    let alive = true;
    setState({kind: 'loading'}); setResponse(null); setResult(null);
    api('/learner/practice/next?skill=' + encodeURIComponent(skillId) + (game ? '&azouz=1' : ''))
      .then(d => { if (alive) setState({kind: 'item', token: d.itemToken, item: d.item, azouz: d.azouz}); })
      .catch(e => { if (alive) setState({kind: 'closed', code: e.message}); });
    return () => { alive = false; };
  }, [skillId, game]);
  useEffect(() => load(), [load, round]);

  async function check() {
    const body = answerBody(response);
    if (!body || busy || sending.current) return;
    sending.current = true;
    setBusy(true);
    try { setResult(await api('/learner/practice/' + state.token + '/answer', {method: 'POST', body})); }
    catch (e) { setState({kind: 'closed', code: e.message === 'item_expired' ? 'item_expired' : e.message}); }
    finally { sending.current = false; setBusy(false); }
  }
  const guide = companions[0];
  const wrap = children => <div className="app-content practice-screen" data-testid="generated-practice">{children}</div>;
  if (state.kind === 'loading') return wrap(<p role="status">{tr('نجهّز سؤالًا…', 'Getting a question ready…')}</p>);
  if (state.kind === 'closed') return wrap(<div className="practice-closed" data-testid="practice-closed" data-code={state.code}><Character person={guide} size="lg" mood="idle"/><p role="status">{state.code === 'item_expired' ? tr('انتهى وقت هذا السؤال. سنجهّز آخر.', 'This question timed out. We will get another one.') : messageFor(state.code, tr)}</p>
    <div className="practice-actions">{state.code === 'item_expired' || state.code === 'rate_limited' ? <button className="btn primary" onClick={() => setRound(r => r + 1)}>{state.code === 'rate_limited' ? tr('حاول مرة أخرى', 'Try again') : tr('سؤال آخر', 'Another one')}</button> : null}<button className="btn outline" onClick={() => nav('/app')}>{tr('بيتي', 'My home')}</button></div></div>);
  const activity = {type: state.item.type, payload: state.item};
  return wrap(<>
    <div className="practice-top"><Character person={guide} size="sm" live mood={result ? (result.correct ? 'happy' : 'encouraging') : 'idle'}/><span className="kicker">{tr('تدريب', 'Practice')}</span></div>
    <h1 className="practice-stem" data-testid="practice-stem">{lang === 'ar' ? state.item.stem?.ar : state.item.stem?.en}</h1>
    {state.azouz && <p className="azouz-says" data-testid="azouz-says"><Character person={guide} size="sm" mood="thinking"/><span>{tr('لعبة: اخترت أنا', 'A game: I chose')} «{(o => (lang === 'ar' ? o?.text?.ar : o?.text?.en) || '')(state.item.options.find(o => o.id === state.azouz))}». {tr('عملت غلطة واحدة. ما الإجابة الصحيحة؟', 'I made one mistake. What is the right answer?')}</span></p>}
    <div aria-live="off"><Activity key={state.token} activity={activity} lang={lang} tr={tr} band="A" onResponse={r => { if (!result) setResponse(r); }}/></div>
    {result && <p role="status" className={'practice-feedback ' + (result.correct ? 'correct' : 'retry')} data-testid="practice-feedback">{result.correct ? tr('أحسنت!', 'Well done!') : tr('ليس بعد. جرّب سؤالًا آخر، كل محاولة تساعدك.', 'Not yet. Try another one; every try helps.')}</p>}
    <div className="practice-actions">
      {!result ? <button className="btn primary" disabled={!answerBody(response) || busy} onClick={check}>{tr('تحقق', 'Check')}</button> : <button className="btn primary" onClick={() => setRound(r => r + 1)}>{tr('سؤال آخر', 'Another one')}</button>}
      {play.azouzMistake && <button className="btn outline" onClick={() => setGame(g => !g)}>{game ? tr('تدريب عادي', 'Ordinary practice') : tr('غلطة عزوز', 'Azouz’s mistake')}</button>}
      <button className="btn outline" onClick={() => nav('/app')}>{tr('بيتي', 'My home')}</button>
    </div>
  </>);
}
