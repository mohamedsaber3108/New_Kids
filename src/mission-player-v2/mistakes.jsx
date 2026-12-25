// VP-16 (step 17, flag MISTAKE_CARDS): my mistake cards. The child sees the question, the first answer and the fix, tries it again on its review day, or deletes it.
import React, {useCallback, useEffect, useState} from 'react';
import {Check, RotateCcw, Trash2} from 'lucide-react';
import {Character} from '../ui/Companion';
import {companions} from '../data';
import {api} from '../api.js';
import {Visual} from '../visuals/index.jsx';
import {AnswerArea, missing} from './player3.jsx';

export function MistakeCards({tr, lang, nav}) {
  const [cards, setCards] = useState(null), [problem, setProblem] = useState('');
  const [open, setOpen] = useState(null);
  const L = v => (lang === 'ar' ? v?.ar : v?.en) || '';
  const load = useCallback(() => { setProblem(''); api('/learner/mistakes').then(d => setCards(d.cards), e => setProblem(e.message === 'not_found' ? 'closed' : 'network')); }, []);
  useEffect(() => { load(); }, [load]);
  const wrap = body => <div className="app-content practice-screen" data-testid="mistakes">{body}</div>;
  if (problem === 'closed') return wrap(<p role="status">{tr('هذه الصفحة لم تفتح بعد.', 'This page is not open yet.')}</p>);
  if (problem) return wrap(<><p role="alert">{tr('تعذّر تحميل البطاقات.', 'We could not load your cards.')}</p><button className="btn primary" onClick={load}>{tr('حاول مرة أخرى', 'Try again')}</button></>);
  if (!cards) return wrap(<p role="status">{tr('نحمّل بطاقاتك…', 'Loading your cards…')}</p>);
  const card = cards.find(c => c.id === open);
  if (card) return wrap(<Review key={card.id} {...{card, tr, lang, L}} onBack={() => { setOpen(null); load(); }}/>);
  const remove = async id => { try { await api('/learner/mistakes/' + id, {method: 'DELETE'}); setCards(all => all.filter(c => c.id !== id)); } catch { setProblem('network'); } };
  return wrap(<>
    <div className="practice-top"><Character person={companions[0]} size="sm" mood="happy"/><h1 className="practice-stem">{tr('غلطاتي التي أصلحتها', 'My fixed mistakes')}</h1></div>
    <p>{cards.length ? tr('كل غلطة هنا علّمتك فكرة. لا يراها أحد من إخوتك.', 'Each mistake here taught you an idea. Your brothers and sisters cannot see them.') : tr('لا توجد بطاقات بعد. عندما تصلح غلطة في مهمة، يمكنك الاحتفاظ بها هنا.', 'No cards yet. When you fix a mistake in a mission, you can keep it here.')}</p>
    <ul className="mistake-list">{cards.map(c => <li key={c.id} className="mistake-card" data-due={c.isDue || undefined}>
      <h2>{L(c.activity.payload.stem)}</h2>
      {c.given && <p><strong>{tr('إجابتي الأولى', 'My first answer')}:</strong> {L(c.given)}</p>}
      {c.fix && !c.isDue && <p><strong>{tr('التصحيح', 'The fix')}:</strong> {L(c.fix)}</p>}
      <div className="practice-actions">
        <button className={'btn ' + (c.isDue ? 'primary' : 'outline')} onClick={() => setOpen(c.id)}>{c.isDue ? tr('حان وقتها. جرّبها', 'It is time. Try it') : tr('جرّبها مرة أخرى', 'Try it again')}</button>
        <button className="btn outline" aria-label={tr('احذف البطاقة: ', 'Delete the card: ') + L(c.activity.payload.stem)} onClick={() => remove(c.id)}><Trash2 size={18} aria-hidden="true"/> {tr('احذف', 'Delete')}</button>
      </div></li>)}</ul>
    <button className="btn outline" onClick={() => nav('/app')}>{tr('بيتي', 'My home')}</button>
  </>);
}

function Review({card, tr, lang, L, onBack}) {
  const [response, setResponse] = useState(null), [result, setResult] = useState(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const todo = missing(card.activity, response, tr);
  const check = async () => { if (todo || busy) return; setBusy(true); setFailed(false); try { setResult(await api('/learner/mistakes/' + card.id + '/review', {method: 'POST', body: {response}})); } catch { setFailed(true); } finally { setBusy(false); } };
  return <div className="mv3" data-band={card.band} data-type={card.activity.type}>
    <h1 className="mv3-stem">{L(card.activity.payload.stem)}</h1>
    {card.visual && <Visual visual={card.visual} lang={lang}/>}
    <fieldset className="mv3-answers" disabled={!!result || busy}><legend className="visually-hidden">{tr('الإجابة', 'Your answer')}</legend><AnswerArea activity={card.activity} band={card.band} lang={lang} tr={tr} onResponse={setResponse}/></fieldset>
    <div role="status">{result && <div className="mv3-note" data-kind={result.correct ? ['right'][0] : 'again'}><strong>{result.correct ? <><Check size={20} aria-hidden="true"/> {tr('أصلحتها بنفسك!', 'You fixed it yourself!')}</> : <><RotateCcw size={18} aria-hidden="true"/> {tr('ليس بعد. ستعود إليك البطاقة.', 'Not yet. The card will come back to you.')}</>}</strong>{result.reason && <p>{L(result.reason)}</p>}</div>}
      {failed && <p className="mv3-note" data-kind="again">{tr('الاتصال انقطع. إجابتك ما زالت هنا.', 'The connection was lost. Your answer is still here.')}</p>}</div>
    <div className="mv3-actions">{result ? <button className="btn primary mv3-main" onClick={onBack}>{tr('كل البطاقات', 'All cards')}</button> : <><button className="btn primary mv3-main" aria-disabled={!!todo || busy} onClick={check}>{todo || tr('تحقق', 'Check')}</button><button className="btn outline" onClick={onBack}>{tr('رجوع', 'Back')}</button></>}</div>
  </div>;
}
