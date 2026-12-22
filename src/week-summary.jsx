// VP-7: the parent's week at a glance, one card for each child: what was finished, what is ready to look at again,
// about how long the child worked, and the next step. Counts and titles only; never the child's own words.
import React, {useEffect, useState} from 'react';
import {api} from './api.js';
import {DOMAIN_NAME} from './catalog.jsx';

export function WeekSummary({tr}) {
  const lang = tr('ar', 'en');
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    api('/parents/week').then(d => { if (alive) setData(d); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  if (failed) return <p role="alert">{tr('تعذّر تحميل ملخص الأسبوع.', 'We could not load the week summary.')}</p>;
  if (!data || !data.children.length) return null;
  const name = d => tr(...(DOMAIN_NAME[d] || [d, d]));
  const pick = t => (lang === 'ar' ? t.ar : t.en);
  return <section className="week-summary" aria-labelledby="week-title" data-testid="week-summary">
    <h2 id="week-title">{tr('الأسبوع في نظرة', 'The week at a glance')}</h2>
    <ul className="week-cards">{data.children.map(c => <li key={c.id} className="week-card" data-testid="week-card">
      <h3>{c.nickname}</h3>
      <dl>
        <dt>{tr('أنهى هذا الأسبوع', 'Finished this week')}</dt>
        <dd data-testid="week-finished"><bdi dir="ltr">{c.finished.count}</bdi>{c.finished.items.length > 0 && <ul className="week-list">{c.finished.items.map(m => <li key={m.id}>{pick(m.title)} <small>({name(m.domain)} · {tr('المستوى', 'Level')} {m.level})</small></li>)}</ul>}</dd>
        <dt>{tr('وقت العمل تقريبًا', 'About how long')}</dt>
        <dd data-testid="week-minutes"><bdi dir="ltr">{c.minutes}</bdi> {tr('دقيقة', 'min')}</dd>
        <dt>{tr('جاهز للمراجعة', 'Ready to look at again')}</dt>
        <dd data-testid="week-review"><bdi dir="ltr">{c.review.due}</bdi>{c.review.skills.length > 0 && <small> ({c.review.skills.map(pick).join(lang === 'ar' ? '، ' : ', ')})</small>}</dd>
        <dt>{tr('الخطوة التالية', 'Next step')}</dt>
        <dd data-testid="week-next">{c.next ? <>{pick(c.next.title)} <small>({name(c.next.domain)})</small></> : tr('لا شيء مفتوح الآن', 'Nothing open right now')}</dd>
      </dl>
    </li>)}</ul>
  </section>;
}
