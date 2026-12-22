import React, {useEffect, useState} from 'react';
import {Check, Lock} from 'lucide-react';
import {api} from './api';
import {SpaLink} from './spa-link.jsx';
import './billing.css';

// VP-3: the public plans page. Prices come from the plans table (piasters, VAT included), never from this file.
const NUMBER = new Intl.NumberFormat('en-US');   // Western digits in both languages (the kit's numerals rule)
export const egp = minor => NUMBER.format(Math.round(minor) / 100);

export function planLines(plan, tr) {
  const lines = [];
  lines.push(plan.levelsOpen == null ? tr('كل المستويات الـ 24 في العوالم السبعة', 'All 24 levels of all 7 worlds') : tr(`المستوى ${plan.levelsOpen} في كل عالم`, `Level ${plan.levelsOpen} of every world`));
  lines.push(plan.practicePerDay == null ? tr('تدريب بلا حد يومي', 'Practice with no daily limit') : tr(`${plan.practicePerDay} تمارين في اليوم`, `${plan.practicePerDay} practice items a day`));
  if (plan.id !== 'FREE') lines.push(plan.maxChildren === 1 ? tr('طفل واحد', '1 child') : tr(`حتى ${plan.maxChildren} أطفال`, `Up to ${plan.maxChildren} children`));
  return lines;
}

/** How many months of the monthly price a year costs (from the table, so the words are always true). null when a year costs 12 months or more. */
export function monthsPaidForYear(plan) {
  if (!plan.priceMonthMinor) return null;
  const n = Math.round((plan.priceYearMinor / plan.priceMonthMinor) * 10) / 10;
  return n < 12 ? n : null;
}

export function PricingPage({tr, lang, nav, auth}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [period, setPeriod] = useState('MONTH');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setError(false);
    api('/plans').then(r => { if (live) setData(r); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [tick]);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  if (error) return <div className="pricing-page" dir={dir}><p role="alert">{tr('تعذّر تحميل الباقات. حاول مرة أخرى.', 'We could not load the plans. Please try again.')}</p><button type="button" className="btn primary" onClick={() => setTick(t => t + 1)}>{tr('حاول مرة أخرى', 'Try again')}</button></div>;
  if (!data) return <div className="pricing-page" dir={dir}><p role="status">{tr('نحمّل الباقات…', 'Loading the plans…')}</p></div>;
  const isParent = auth?.role === 'GUARDIAN';
  // a child is never shown a price or asked to pay: a calm card, and the way back
  if (auth?.role === 'LEARNER') return <div className="pricing-page" dir={dir} lang={lang}><h1>{tr('الباقات', 'Plans')}</h1><p className="pricing-open" role="status">{tr('اطلب من أحد والديك أن يلقي نظرة على الباقات.', 'Ask a parent to look at the plans.')}</p><SpaLink href="/app" nav={nav} className="btn primary">{tr('رجوع إلى بيتي', 'Back to my home')}</SpaLink></div>;
  const name = p => (lang === 'ar' ? p.nameAr : p.nameEn);
  return <div className="pricing-page" dir={dir} lang={lang}>
    <h1>{tr('الباقات', 'Plans')}</h1>
    <p className="pricing-note">{tr('الأسعار بالجنيه المصري وتشمل ضريبة القيمة المضافة. تدفع لفترة محددة، ولا نجدد الاشتراك تلقائيًا.', 'Prices are in Egyptian pounds and include VAT. You pay for one period, and we never renew it by ourselves.')}</p>
    {!data.paymentsEnabled && <p className="pricing-open" role="status"><Lock aria-hidden="true" size={16}/> {tr('الدفع لم يُفتح بعد. كل العائلات تحتفظ بوصول كامل الآن.', 'Payments are not open yet. Every family keeps full access for now.')}</p>}
    <fieldset className="pricing-period">
      <legend>{tr('مدة الدفع', 'How long to pay for')}</legend>
      {[['MONTH', tr('شهر', 'One month')], ['YEAR', tr('سنة', 'One year')]].map(([v, label]) => <label key={v} className="pricing-choice"><input type="radio" name="period" checked={period === v} onChange={() => setPeriod(v)}/><span>{label}</span></label>)}
    </fieldset>
    <ul className="pricing-cards">
      {data.plans.map(plan => {
        const minor = period === 'YEAR' ? plan.priceYearMinor : plan.priceMonthMinor;
        const paid = plan.id !== 'FREE';
        return <li key={plan.id} className="pricing-card" data-plan={plan.id}>
          <h2>{name(plan)}</h2>
          <p className="pricing-price"><strong>{paid ? egp(minor) : '0'}</strong> {tr('جنيه', 'EGP')}{paid && <small> {period === 'YEAR' ? tr('/ سنة', '/ year') : tr('/ شهر', '/ month')}</small>}</p>
          {paid && period === 'YEAR' && monthsPaidForYear(plan) && <p className="pricing-note">{tr(`تدفع ثمن ${monthsPaidForYear(plan)} شهرًا لسنة كاملة.`, `You pay for ${monthsPaidForYear(plan)} months for a full year.`)}</p>}
          <ul className="pricing-lines">{planLines(plan, tr).map(l => <li key={l}><Check aria-hidden="true" size={16}/> {l}</li>)}</ul>
          {!paid
            ? <SpaLink href={isParent ? '/guardian' : '/signup'} nav={nav} className="btn outline">{isParent ? tr('افتح مساحة ولي الأمر', 'Open the parent space') : tr('أنشئ حسابًا مجانيًا', 'Create a free account')}</SpaLink>
            : !data.paymentsEnabled
              ? <span className="pricing-soon">{tr('قريبًا', 'Coming soon')}</span>
              : isParent
                ? <SpaLink href={`/guardian/payments?plan=${plan.id}&period=${period}`} nav={nav} className="btn primary">{tr('اختر هذه الباقة', 'Choose this plan')}</SpaLink>
                : <SpaLink href="/signup" nav={nav} className="btn primary">{tr('سجّل كولي أمر أولًا', 'Sign up as a parent first')}</SpaLink>}
        </li>;
      })}
    </ul>
    <p className="pricing-note">{tr('جرّب أولًا: 3 مهمات في كل عالم بدون حساب.', 'Try first: 3 missions in every world, no account.')} <SpaLink href="/try" nav={nav}>{tr('ابدأ التجربة', 'Start the trial')}</SpaLink></p>
  </div>;
}
