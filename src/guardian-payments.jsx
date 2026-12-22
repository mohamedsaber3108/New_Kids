import React, {useEffect, useRef, useState} from 'react';
import {api} from './api';
import {SpaLink} from './spa-link.jsx';
import {egp, planLines} from './pricing.jsx';
import './billing.css';

// VP-3: the parent's payments page and the page the bank sends the parent back to. The parent pays on the bank's own page;
// this page never sees a card. A plan opens only when the server has asked the gateway and the gateway says the money was captured.
const STATUS = {
  CREATED: ['بانتظار الدفع', 'Waiting for payment'], PAID: ['مدفوع', 'Paid'], FAILED: ['لم يكتمل', 'Not completed'],
  CANCELED: ['أُلغي', 'Canceled'], REFUNDED: ['مُستردّ', 'Refunded'],
};
const ERROR = {
  payments_not_open: ['الدفع لم يُفتح بعد.', 'Payments are not open yet.'],
  too_many_children: ['عدد الأطفال في عائلتك أكبر من هذه الباقة. اختر باقة العائلة.', 'You have more children than this plan allows. Choose the Family plan.'],
  gateway_unavailable: ['تعذّر الوصول إلى صفحة الدفع. لم يُسحب شيء. حاول بعد قليل.', 'We could not reach the payment page. Nothing was taken. Try again in a moment.'],
  rate_limited: ['محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.', 'Too many tries. Wait a minute and try again.'],
};
const date = iso => (iso ? new Date(iso).toLocaleDateString('en-GB', {year: 'numeric', month: 'short', day: 'numeric'}) : '');   // Western digits in both languages

export function GuardianPayments({tr, lang, nav, path}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const q = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  const [plan, setPlan] = useState(['CHILD', 'FAMILY'].includes(q.get('plan')) ? q.get('plan') : 'CHILD');
  const [period, setPeriod] = useState(q.get('period') === 'YEAR' ? 'YEAR' : 'MONTH');
  const isReturn = path === '/guardian/payments/return';
  const orderId = q.get('order') || '';
  const [outcome, setOutcome] = useState(null);
  const heading = useRef(null);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const say = code => { const m = ERROR[code]; return m ? tr(m[0], m[1]) : tr('حدث خطأ. حاول مرة أخرى.', 'Something went wrong. Please try again.'); };

  useEffect(() => {
    let live = true;
    api('/guardian/billing').then(r => { if (live) setData(r); }).catch(e => { if (live) setError(say(e.message)); });
    return () => { live = false; };
  }, [tick]);

  // coming back from the bank: ask the server, which asks the gateway; a pending answer is asked again a few times
  useEffect(() => {
    if (!isReturn || !/^ORD[0-9a-f]{24}$/.test(orderId)) return undefined;
    let live = true, tries = 0;
    const ask = async () => {
      try {
        const r = await api('/guardian/orders/' + orderId + '/confirm', {method: 'POST', body: {}});
        if (!live) return;
        if (r.status === 'CREATED' && ++tries < 6) { setTimeout(ask, 3000); return; }
        setOutcome(r.status); setTick(t => t + 1);
      } catch (e) { if (live) { setError(say(e.message)); setOutcome('ERROR'); } }
    };
    ask();
    return () => { live = false; };
  }, [isReturn, orderId]);

  useEffect(() => { if (outcome) heading.current?.focus(); }, [outcome]);

  async function pay() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const r = await api('/guardian/checkout', {method: 'POST', body: {plan, period}});
      window.location.assign(r.payUrl);   // the bank's own page; nothing of the bank runs on ours
    } catch (e) { setError(say(e.message)); setBusy(false); }
  }

  if (!data && !error) return <div className="pricing-page" dir={dir}><p role="status">{tr('نحمّل صفحة المدفوعات…', 'Loading the payments page…')}</p></div>;
  const planName = id => { const p = data?.plans.find(x => x.id === id); return p ? (lang === 'ar' ? p.nameAr : p.nameEn) : id; };
  const ent = data?.entitlement;
  const chosen = data?.plans.find(p => p.id === plan);

  return <div className="app-content pricing-page" dir={dir} lang={lang}>
    <SpaLink href="/guardian" nav={nav} className="back-link">{tr('مساحة ولي الأمر', 'Parent space')}</SpaLink>
    <h1 ref={heading} tabIndex={-1}>{tr('المدفوعات والباقة', 'Payments and plan')}</h1>

    {isReturn && <section className="pay-result" aria-live="polite">
      {!outcome && <p role="status">{tr('نتأكد من الدفع مع البنك…', 'Checking the payment with the bank…')}</p>}
      {outcome === 'PAID' && <p role="status"><strong>{tr('وصلنا دفعك. الباقة مفتوحة الآن.', 'We received your payment. Your plan is open now.')}</strong></p>}
      {outcome === 'CREATED' && <p role="status">{tr('لم يصلنا تأكيد الدفع بعد. إن كنت قد دفعت، افتح هذه الصفحة بعد قليل. لا تدفع مرة ثانية قبل ذلك.', 'The payment is not confirmed yet. If you paid, open this page again in a moment. Please do not pay twice.')}</p>}
      {(outcome === 'FAILED' || outcome === 'CANCELED') && <p role="status">{tr('لم يكتمل الدفع، ولم نفتح أي باقة. يمكنك المحاولة مرة أخرى.', 'The payment did not complete and no plan was opened. You can try again.')}</p>}
    </section>}
    {error && <p role="alert" className="pay-error">{error}</p>}

    {data && <>
      <section className="pay-now" aria-labelledby="pay-plan-h">
        <h2 id="pay-plan-h">{tr('باقتك الآن', 'Your plan now')}</h2>
        {!data.entitlement.paymentsEnabled
          ? <p>{tr('الدفع لم يُفتح بعد. عائلتك تحتفظ بوصول كامل.', 'Payments are not open yet. Your family keeps full access.')}</p>
          : <p><strong>{planName(ent.planId)}</strong>{ent.endsAt && <> · {tr('تنتهي في', 'ends on')} {date(ent.endsAt)}</>}</p>}
        {data.entitlement.paymentsEnabled && ent.planId !== 'FREE' && <p className="pricing-note">{tr('لن نجدد الاشتراك تلقائيًا. نرسل لك تذكيرًا قبل النهاية بـ 7 أيام ويوم واحد.', 'We never renew by ourselves. We email you 7 days and 1 day before the end.')}</p>}
      </section>

      {data.checkoutOpen
        ? <section className="pay-buy" aria-labelledby="pay-buy-h">
          <h2 id="pay-buy-h">{tr('ادفع لفترة جديدة', 'Pay for a new period')}</h2>
          <fieldset><legend>{tr('الباقة', 'Plan')}</legend>
            {data.plans.filter(p => p.id !== 'FREE').map(p => <label key={p.id} className="pricing-choice"><input type="radio" name="plan" checked={plan === p.id} onChange={() => setPlan(p.id)}/><span>{lang === 'ar' ? p.nameAr : p.nameEn}</span></label>)}
          </fieldset>
          <fieldset><legend>{tr('المدة', 'Period')}</legend>
            {[['MONTH', tr('شهر', 'One month')], ['YEAR', tr('سنة (ادفع 10 أشهر)', 'One year (pay for 10 months)')]].map(([v, label]) => <label key={v} className="pricing-choice"><input type="radio" name="period" checked={period === v} onChange={() => setPeriod(v)}/><span>{label}</span></label>)}
          </fieldset>
          {chosen && <>
            <p className="pricing-price"><strong>{egp(period === 'YEAR' ? chosen.priceYearMinor : chosen.priceMonthMinor)}</strong> {tr('جنيه شامل الضريبة', 'EGP, VAT included')}</p>
            <ul className="pricing-lines">{planLines(chosen, tr).map(l => <li key={l}>{l}</li>)}</ul>
          </>}
          <p className="pricing-note">{tr('ستنتقل إلى صفحة البنك الآمنة للدفع. لا نرى بيانات بطاقتك ولا نحفظها.', 'You go to the bank’s secure page to pay. We never see or keep your card details.')}</p>
          <button type="button" className="btn primary" disabled={busy} onClick={pay}>{busy ? tr('لحظة…', 'One moment…') : tr('ادفع في صفحة البنك', 'Pay on the bank page')}</button>
        </section>
        : data.entitlement.paymentsEnabled && <p className="pricing-note">{tr('الدفع غير متاح الآن. حاول لاحقًا.', 'Payment is not available right now. Please try later.')}</p>}

      <section className="pay-orders" aria-labelledby="pay-orders-h">
        <h2 id="pay-orders-h">{tr('الإيصالات', 'Receipts')}</h2>
        {data.orders.length === 0 ? <p className="pricing-note">{tr('لا توجد مدفوعات بعد.', 'No payments yet.')}</p>
          : <table className="pay-table"><thead><tr><th>{tr('التاريخ', 'Date')}</th><th>{tr('الباقة', 'Plan')}</th><th>{tr('المبلغ', 'Amount')}</th><th>{tr('الحالة', 'Status')}</th><th>{tr('رقم الطلب', 'Order')}</th></tr></thead>
            <tbody>{data.orders.map(o => <tr key={o.id}><td>{date(o.createdAt)}</td><td>{planName(o.plan)} · {o.period === 'YEAR' ? tr('سنة', 'year') : tr('شهر', 'month')}</td><td>{egp(o.amountMinor)} {tr('جنيه', 'EGP')}</td><td>{tr(...(STATUS[o.status] || [o.status, o.status]))}</td><td><code>{o.id}</code></td></tr>)}</tbody></table>}
      </section>
    </>}
  </div>;
}
