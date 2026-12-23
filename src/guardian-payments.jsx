import React, {useEffect, useRef, useState} from 'react';
import {api} from './api';
import {SpaLink} from './spa-link.jsx';
import {egp, planLines, monthsPaidForYear} from './pricing.jsx';
import './billing.css';

// VP-3: the parent's payments page and the page the bank sends the parent back to. The parent pays on the bank's own page;
// this page never sees a card. A plan opens only when the server has asked the gateway and the gateway says the money was captured.
const STATUS = {
  CREATED: ['بانتظار الدفع', 'Waiting for payment'], PAID: ['مدفوع', 'Paid'], FAILED: ['لم يكتمل', 'Not completed'],
  CANCELED: ['أُلغي', 'Canceled'], REVIEW: ['قيد المراجعة', 'Under review'], REFUND_PENDING: ['استرداد قيد التنفيذ', 'Refund on its way'], REFUNDED: ['مُستردّ', 'Refunded'],
};
// Messages for starting a payment (nothing was taken: no order was sent to the bank).
const START_ERROR = {
  payments_not_open: ['الدفع لم يُفتح بعد.', 'Payments are not open yet.'],
  too_many_children: ['عدد الأطفال في عائلتك أكبر من هذه الباقة. اختر باقة العائلة.', 'You have more children than this plan allows. Choose the Family plan.'],
  gateway_unavailable: ['تعذّر الوصول إلى صفحة الدفع. لم يُسحب شيء. حاول بعد قليل.', 'We could not reach the payment page. Nothing was taken. Try again in a moment.'],
  rate_limited: ['محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.', 'Too many tries. Wait a minute and try again.'],
  sign_in_required: ['انتهت جلستك. سجّل الدخول مرة أخرى.', 'Your session ended. Please sign in again.'],
};
const date = (iso, lang) => (iso ? new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {year: 'numeric', month: 'short', day: 'numeric'}) : '');   // Western digits in both languages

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
  const validOrder = /^ORD[0-9a-f]{24}$/.test(orderId);
  const [outcome, setOutcome] = useState(isReturn && !validOrder ? 'NOTFOUND' : null);
  const [checking, setChecking] = useState(0);   // bumped by "Check again"
  const heading = useRef(null);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const startSay = code => { const m = START_ERROR[code]; return m ? tr(m[0], m[1]) : tr('حدث خطأ. حاول مرة أخرى.', 'Something went wrong. Please try again.'); };

  useEffect(() => {
    let live = true;
    setError('');
    api('/guardian/billing').then(r => { if (live) setData(r); }).catch(e => { if (live) setError(startSay(e.message)); });
    return () => { live = false; };
  }, [tick]);

  // coming back from the bank: ask the server, which asks the gateway; a pending answer is asked again a few times
  useEffect(() => {
    if (!isReturn || !validOrder) return undefined;
    let live = true, tries = 0;
    setOutcome(null);
    const ask = async () => {
      try {
        const r = await api('/guardian/orders/' + orderId + '/confirm', {method: 'POST', body: {}});
        if (!live) return;
        if (r.status === 'CREATED' && ++tries < 6) { setTimeout(ask, 3000); return; }
        setOutcome(r.status); setTick(t => t + 1);
      } catch (e) { if (live) setOutcome(e.message === 'order_not_found' ? 'NOTFOUND' : 'UNSURE'); }   // here the parent may well have paid: never say "nothing was taken"
    };
    ask();
    return () => { live = false; };
  }, [isReturn, orderId, checking]);

  // the heading exists only once the page data has arrived, and the bank's answer can come first: focus it when both are there, once for each answer
  const focusedFor = useRef(null);
  useEffect(() => {
    if (outcome && data && focusedFor.current !== outcome + ':' + checking) { focusedFor.current = outcome + ':' + checking; heading.current?.focus(); }
  }, [outcome, data, checking]);
  // back from the bank page (browser back, or a closed tab): the button must work again
  useEffect(() => { const reset = () => setBusy(false); window.addEventListener('pageshow', reset); return () => window.removeEventListener('pageshow', reset); }, []);

  async function pay() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const r = await api('/guardian/checkout', {method: 'POST', body: {plan, period}});
      window.location.assign(r.payUrl);   // the bank's own page; nothing of the bank runs on ours
    } catch (e) { setError(startSay(e.message)); setBusy(false); heading.current?.focus(); }
  }

  if (!data && !error) return <div className="pricing-page" dir={dir}><p role="status">{tr('نحمّل صفحة المدفوعات…', 'Loading the payments page…')}</p></div>;
  if (!data) return <div className="pricing-page" dir={dir}><p role="alert" className="pay-error">{error}</p><button type="button" className="btn primary" onClick={() => setTick(t => t + 1)}>{tr('حاول مرة أخرى', 'Try again')}</button></div>;
  const planName = id => { const p = data.plans.find(x => x.id === id); return p ? (lang === 'ar' ? p.nameAr : p.nameEn) : id; };
  const ent = data.entitlement;
  const chosen = data.plans.find(p => p.id === plan);
  const waiting = data.orders.find(o => o.status === 'CREATED' && Date.now() - Date.parse(o.createdAt) < 48 * 3600000);
  const months = chosen && period === 'YEAR' ? monthsPaidForYear(chosen) : null;

  return <div className="app-content pricing-page" dir={dir} lang={lang}>
    <SpaLink href="/guardian" nav={nav} className="back-link">{tr('مساحة ولي الأمر', 'Parent space')}</SpaLink>
    <h1 ref={heading} tabIndex={-1}>{tr('الباقة والمدفوعات', 'Plan and payments')}</h1>

    {isReturn && <section className="pay-result">
      <div role="status">
        {!outcome && <p>{tr('نتأكد من الدفع مع البنك…', 'Checking the payment with the bank…')}</p>}
        {outcome === 'PAID' && <p><strong>{tr('وصلنا دفعك. الباقة مفتوحة الآن.', 'We received your payment. Your plan is open now.')}</strong></p>}
        {outcome === 'CREATED' && <p>{tr('لم يصلنا تأكيد الدفع بعد. إن كنت قد دفعت، انتظر قليلًا ثم اضغط «تحقق مرة أخرى». لا تدفع مرة ثانية قبل ذلك.', 'The payment is not confirmed yet. If you paid, wait a little and press “Check again”. Please do not pay twice.')}</p>}
        {(outcome === 'FAILED' || outcome === 'CANCELED') && <p>{tr('لم يكتمل الدفع، ولم نفتح أي باقة. يمكنك المحاولة مرة أخرى.', 'The payment did not complete and no plan was opened. You can try again.')}</p>}
        {outcome === 'REVIEW' && <p>{tr('استلم البنك مبلغًا يختلف عن سعر الباقة. لم نفتح باقة. سنراجع الأمر معك ونعيد المال إن لزم.', 'The bank took an amount that is not the plan price. No plan was opened. We will check it and return the money if needed.')}</p>}
        {outcome === 'UNSURE' && <p>{tr('لم نستطع التأكد من البنك الآن. إن كنت قد دفعت فلا تدفع مرة ثانية. اضغط «تحقق مرة أخرى» بعد قليل.', 'We could not check with the bank just now. If you paid, please do not pay again. Press “Check again” in a few minutes.')}</p>}
        {['REFUND_PENDING', 'REFUNDED'].includes(outcome) && <p>{tr('تم استرداد هذا الدفع أو هو قيد الاسترداد.', 'This payment was refunded, or a refund is on its way.')}</p>}
        {outcome === 'NOTFOUND' && <p>{tr('لم نجد هذا الدفع. انظر إلى قائمة المدفوعات أدناه.', 'We could not find this payment. See your payments below.')}</p>}
      </div>
      {(outcome === 'CREATED' || outcome === 'UNSURE') && <button type="button" className="btn outline" onClick={() => setChecking(c => c + 1)}>{tr('تحقق مرة أخرى', 'Check again')}</button>}
    </section>}
    {error && <p role="alert" className="pay-error" tabIndex={-1} ref={el => el?.focus()}>{error}</p>}

    <section className="pay-now" aria-labelledby="pay-plan-h">
      <h2 id="pay-plan-h">{tr('باقتك الآن', 'Your plan now')}</h2>
      {!ent.paymentsEnabled
        ? <p>{tr('الدفع لم يُفتح بعد. عائلتك تحتفظ بوصول كامل.', 'Payments are not open yet. Your family keeps full access.')}</p>
        : <p><strong>{planName(ent.planId)}</strong>{ent.endsAt && <> · {tr('تنتهي في', 'ends on')} {date(ent.endsAt, lang)}</>}</p>}
      {ent.paymentsEnabled && ent.planId !== 'FREE' && <p className="pricing-note">{data.emailReminders
        ? tr('لن نجدد الاشتراك تلقائيًا. نرسل لك تذكيرًا قبل النهاية بـ 7 أيام ويوم واحد.', 'We never renew by ourselves. We email you 7 days and 1 day before the end.')
        : tr('لن نجدد الاشتراك تلقائيًا. تاريخ النهاية مكتوب هنا، فعد إلى هذه الصفحة قبله.', 'We never renew by ourselves. The end date is written here, so come back to this page before it.')}</p>}
    </section>

    {waiting && !isReturn && <section className="pay-wait" role="status">
      <p>{tr('لديك دفعة بانتظار تأكيد البنك. إن كنت قد دفعت فلا تدفع مرة ثانية.', 'You have a payment waiting for the bank. If you paid, please do not pay again.')}</p>
      <SpaLink href={'/guardian/payments/return?order=' + waiting.id} nav={nav} className="btn outline">{tr('تحقق مرة أخرى', 'Check again')}</SpaLink>
    </section>}

    {data.checkoutOpen
      ? <section className="pay-buy" aria-labelledby="pay-buy-h">
        <h2 id="pay-buy-h">{tr('ادفع لفترة جديدة', 'Pay for a new period')}</h2>
        <fieldset><legend>{tr('الباقة', 'Plan')}</legend>
          {data.plans.filter(p => p.id !== 'FREE').map(p => <label key={p.id} className="pricing-choice"><input type="radio" name="plan" checked={plan === p.id} onChange={() => setPlan(p.id)}/><span>{lang === 'ar' ? p.nameAr : p.nameEn}</span></label>)}
        </fieldset>
        <fieldset><legend>{tr('المدة', 'Period')}</legend>
          {[['MONTH', tr('شهر', 'One month')], ['YEAR', tr('سنة', 'One year')]].map(([v, label]) => <label key={v} className="pricing-choice"><input type="radio" name="period" checked={period === v} onChange={() => setPeriod(v)}/><span>{label}</span></label>)}
        </fieldset>
        {chosen && <>
          <p className="pricing-price"><strong>{egp(period === 'YEAR' ? chosen.priceYearMinor : chosen.priceMonthMinor)}</strong> {tr('جنيه شامل الضريبة', 'EGP, VAT included')}</p>
          {months && <p className="pricing-note">{tr(`تدفع ثمن ${months} شهرًا لسنة كاملة.`, `You pay for ${months} months for a full year.`)}</p>}
          <ul className="pricing-lines">{planLines(chosen, tr).map(l => <li key={l}>{l}</li>)}</ul>
        </>}
        {ent.planId !== 'FREE' && <p className="pricing-note">{tr('هذه الفترة تُضاف بعد تاريخ نهاية باقتك الحالية.', 'This period is added after the end date of your current plan.')}</p>}
        <p className="pricing-note">{tr('ستنتقل إلى صفحة البنك الآمنة للدفع. لا نرى بيانات بطاقتك ولا نحفظها.', 'You go to the bank’s secure page to pay. We never see or keep your card details.')}</p>
        <button type="button" className="btn primary" aria-disabled={busy} onClick={pay}>{busy ? tr('لحظة…', 'One moment…') : tr('ادفع في صفحة البنك', 'Pay on the bank page')}</button>
      </section>
      : ent.paymentsEnabled && <p className="pricing-note">{tr('الدفع غير متاح الآن. حاول لاحقًا.', 'Payment is not available right now. Please try later.')}</p>}

    <section className="pay-orders" aria-labelledby="pay-orders-h">
      <h2 id="pay-orders-h">{tr('المدفوعات', 'Payments')}</h2>
      {data.orders.length === 0 ? <p className="pricing-note">{tr('لا توجد مدفوعات بعد.', 'No payments yet.')}</p>
        : <div className="pay-scroll"><table className="pay-table"><caption className="pay-caption">{tr('كل محاولات الدفع، من الأحدث', 'Every payment attempt, newest first')}</caption><thead><tr><th scope="col">{tr('التاريخ', 'Date')}</th><th scope="col">{tr('الباقة', 'Plan')}</th><th scope="col">{tr('المبلغ', 'Amount')}</th><th scope="col">{tr('الحالة', 'Status')}</th><th scope="col">{tr('رقم الطلب', 'Order')}</th></tr></thead>
          <tbody>{data.orders.map(o => <tr key={o.id}><td>{date(o.createdAt, lang)}</td><td>{planName(o.plan)} · {o.period === 'YEAR' ? tr('سنة', 'year') : tr('شهر', 'month')}</td><td>{egp(o.amountMinor)} {tr('جنيه', 'EGP')}</td><td>{tr(...(STATUS[o.status] || [o.status, o.status]))}</td><td><code>{o.id}</code></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
