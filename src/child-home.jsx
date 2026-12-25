// VP-7: the child's home. One calm answer from /api/learner/today: today's step, what is ready to look at again,
// the days in a row, the goal of the day, and the seven worlds with how far the child is. It offers; nothing starts by itself.
import React, {useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, Brain, Flame, Target} from 'lucide-react';
import {api} from './api.js';
import {Character} from './ui/Companion.jsx';
import {WorldIcon} from './ui/WorldIcon.jsx';
import {SpaLink} from './spa-link.jsx';
import {DOMAIN_NAME} from './catalog.jsx';
import {companions} from './data';
import {streakWords} from './streak-words.js';
import './child-home.css';

export function ChildHome({tr, lang, nav, nickname, companionId}) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    api('/learner/today').then(d => { if (alive) setData(d); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;
  const person = companions.find(c => c.id === (data?.plan?.companion || companionId)) || companions[0];
  const name = d => tr(...(DOMAIN_NAME[d] || [d, d]));
  const heading = <h1>{tr('أهلًا', 'Hi')} {nickname || tr('يا مستكشف', 'explorer')}!</h1>;
  if (failed) return <div className="app-content child-home"><div className="child-hero">{heading}<p role="alert">{tr('تعذّر تحميل صفحتك. حاول مرة أخرى بعد قليل.', 'We could not load your page. Please try again in a moment.')}</p></div></div>;
  if (!data) return <div className="app-content child-home"><p role="status">{tr('نجهّز يومك…', 'Getting your day ready…')}</p></div>;
  const {plan, reviews, streak, goal, worlds, totals, gated} = data;
  return <div className="app-content child-home" data-testid="child-home">
    <section className="child-hero" aria-labelledby="child-today">
      <div className="child-hero-art"><Character person={person} size="xl" live mood={goal.met ? 'happy' : 'idle'}/></div>
      <div className="child-hero-copy">
        {heading}
        <h2 id="child-today" className="child-today-label">{tr('خطوتك اليوم', 'Your step today')}</h2>
        {plan ? <div className="plan-card" data-testid="plan-card">
          <div className="plan-world"><WorldIcon id={plan.domain} size={40}/><span>{name(plan.domain)} · {tr('المستوى', 'Level')} {plan.level}</span></div>
          <p className="plan-title">{lang === 'ar' ? plan.title.ar : plan.title.en}</p>
          <p className="plan-reason">{lang === 'ar' ? plan.reason.ar : plan.reason.en}</p>
          <SpaLink className="btn primary plan-start" href={'/app/missions/v2/' + encodeURIComponent(plan.id)} nav={nav}>{tr('ابدأ الآن', 'Start now')} <Arrow size={17} aria-hidden="true"/></SpaLink>
          {data.practice && <SpaLink className="plan-practice" href={'/app/practice/generated/' + encodeURIComponent(data.practice)} nav={nav} data-testid="plan-practice">{tr('تدرّب على هذه المهارة', 'Practice this skill')}</SpaLink>}
        </div> : <div className="plan-card" data-testid="plan-empty"><p className="plan-title">{gated ? tr('باقي المستويات تُفتح مع باقة. اطلب من أحد والديك أن يفتحها لك.', 'The next levels open with a plan. Ask a parent to open them for you.') : tr('أنهيت كل ما هو مفتوح لك الآن. اختر عالمًا لتكتشف المزيد.', 'You finished everything that is open to you. Pick a world to see more.')}</p></div>}
      </div>
    </section>
    <ul className="child-stats" aria-label={tr('يومك', 'Your day')}>
      <li data-testid="stat-goal"><Target aria-hidden="true"/><strong><bdi dir="ltr">{goal.count} / {goal.target}</bdi></strong><small>{goal.met ? tr('هدف اليوم تحقق', 'Today’s goal is done') : tr('مهمات اليوم', 'Missions today')}</small></li>
      {streak > 0 && <li data-testid="stat-streak"><Flame aria-hidden="true"/><strong><bdi dir="ltr">{streak}</bdi></strong><small>{streakWords(streak, tr)}</small></li>}
      <li data-testid="stat-reviews"><Brain aria-hidden="true"/><strong><bdi dir="ltr">{reviews.today}</bdi></strong><small>{reviews.today ? tr('أفكار جاهزة لنراجعها', 'ideas ready to look at again') : tr('لا مراجعة الآن', 'nothing to review now')}</small></li>
    </ul>
    {data.mistakes > 0 && <p className="child-review" data-testid="mistakes-due"><SpaLink href="/app/mistakes" nav={nav}>{tr('غلطاتي التي أصلحتها: حان وقت تجربتها مرة أخرى', 'My fixed mistakes: time to try them again')} <Arrow size={16} aria-hidden="true"/></SpaLink></p>}
    {reviews.today > 0 && <p className="child-review"><SpaLink href="/app/practice" nav={nav}>{tr('راجع الآن', 'Look at them now')} <Arrow size={16} aria-hidden="true"/></SpaLink></p>}
    <section aria-labelledby="child-worlds">
      <h2 id="child-worlds">{tr('عوالمك السبعة', 'Your seven worlds')}</h2>
      <ul className="child-worlds">{worlds.map(w => <li key={w.id}>
        <SpaLink className="child-world" href={'/app/worlds/' + w.world} nav={nav} data-domain={w.id}>
          <WorldIcon id={w.id} size={52}/>
          <strong>{name(w.id)}</strong>
          <span>{tr('المستوى', 'Level')} {w.level}</span>
          <span className="child-world-bar" role="progressbar" aria-valuemin="0" aria-valuemax={w.levelTotal} aria-valuenow={w.levelDone} aria-label={name(w.id)}><i style={{width: (w.levelTotal ? Math.round(w.levelDone / w.levelTotal * 100) : 0) + '%'}}/></span>
          <small>{tr(`${w.levelDone} من ${w.levelTotal} مهمة`, `${w.levelDone} of ${w.levelTotal} missions`)}</small>
        </SpaLink>
      </li>)}</ul>
      <p className="child-total">{tr('مهماتك المكتملة', 'Missions you finished')}: <bdi dir="ltr">{totals.done}</bdi></p>
    </section>
  </div>;
}
