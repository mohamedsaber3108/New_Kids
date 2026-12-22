// VP-3: the plans table. The owner changes prices here, in Egyptian pounds with VAT included; the server keeps piasters. A change needs a top role
// (and a fresh step-up when ADMIN_STEP_UP_REQUIRED is on) and is written to the audit log. The Free plan stays free.
import React, {useEffect, useState} from 'react';
import {api} from '../api.js';
import {egp} from '../pricing.jsx';

const toMinor = text => { const n = Number(String(text).replace(/,/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };

function Row({plan, tr, lang, say, onSaved}) {
  const [month, setMonth] = useState(String(plan.priceMonthMinor / 100));
  const [year, setYear] = useState(String(plan.priceYearMinor / 100));
  const [kids, setKids] = useState(String(plan.maxChildren));
  const [active, setActive] = useState(plan.active);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const free = plan.id === 'FREE';
  const save = async e => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setNote('');
    try {
      await api('/admin/plans/' + plan.id, {method: 'PUT', body: {priceMonthMinor: toMinor(month), priceYearMinor: toMinor(year), maxChildren: Number(kids), active}});
      setNote(tr('حُفظ.', 'Saved.')); onSaved();
    } catch (err) { setNote(say(err.message)); }
    setBusy(false);
  };
  return <form className="ctl-form" onSubmit={save} aria-label={lang === 'ar' ? plan.nameAr : plan.nameEn}>
    <h3>{lang === 'ar' ? plan.nameAr : plan.nameEn} <small>({plan.id})</small></h3>
    <label>{tr('السعر الشهري (جنيه)', 'Monthly price (EGP)')}<input inputMode="decimal" value={month} disabled={free} onChange={e => setMonth(e.target.value)}/></label>
    <label>{tr('السعر السنوي (جنيه)', 'Yearly price (EGP)')}<input inputMode="decimal" value={year} disabled={free} onChange={e => setYear(e.target.value)}/></label>
    <label>{tr('أقصى عدد للأطفال', 'Most children')}<input inputMode="numeric" value={kids} onChange={e => setKids(e.target.value)}/></label>
    <label className="ctl-check"><input type="checkbox" checked={active} disabled={free} onChange={e => setActive(e.target.checked)}/> {tr('معروضة للبيع', 'On sale')}</label>
    <p className="ctl-note">{tr('الآن:', 'Now:')} {egp(plan.priceMonthMinor)} / {egp(plan.priceYearMinor)} {tr('جنيه', 'EGP')}</p>
    <button type="submit" className="btn primary" disabled={busy}>{tr('احفظ', 'Save')}</button>
    {note && <p role="status" className="ctl-note">{note}</p>}
  </form>;
}

export function Plans({tr, lang = 'en', say}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => { api('/admin/plans').then(setData).catch(e => setError(say(e.message))); }, [tick]);
  return <div className="ctl-stack">
    <h2>{tr('الباقات والأسعار', 'Plans and prices')}</h2>
    <p className="ctl-note">{tr('الأسعار بالجنيه المصري وتشمل الضريبة. السنة = 10 أشهر. الدفع لفترة محددة بلا تجديد تلقائي. الدفع نفسه مغلق حتى يُفعَّل العلم PAYMENTS_ENABLED.', 'Prices are in Egyptian pounds, VAT included. A year is 10 months. Payment is for one period, with no automatic renewal. Payment stays closed until the flag PAYMENTS_ENABLED is turned on.')}</p>
    {error && <p role="alert" className="ctl-note" >{error}</p>}
    {data && <p role="status" className="ctl-num-line">{tr('الدفع:', 'Payments:')} <strong>{data.paymentsEnabled ? tr('مفتوح', 'open') : tr('مغلق', 'closed')}</strong></p>}
    {data && <div className="ctl-cards">{data.plans.map(p => <Row key={p.id} plan={p} tr={tr} lang={lang} say={say} onSaved={() => setTick(t => t + 1)}/>)}</div>}
  </div>;
}
