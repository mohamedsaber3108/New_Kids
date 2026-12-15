// T011 (P-41): the item analysis flags in the admin studio, each with a link to the mission step.
// Aggregate numbers only; steps below the privacy cohort show no numbers.
import React,{useEffect,useState} from 'react';
import {api} from './api';

const FLAG_WORDS={
  too_hard:['صعب جدًا','Too hard'],
  too_easy:['سهل جدًا','Too easy'],
  low_discrimination:['لا يميّز بين المتعلمين','Low discrimination'],
  dominant_distractor:['خيار خاطئ يجذب الكثير','One wrong option draws many'],
  high_hint_rate:['تلميحات كثيرة','Many hints'],
  high_abandonment:['ترك كثير عند هذه الخطوة','Many stop here'],
};

export function ItemFlags({tr,nav}){
  const [report,setReport]=useState(null),[error,setError]=useState('');
  useEffect(()=>{api('/admin/analytics/item-analysis').then(setReport).catch(e=>setError(e.message))},[]);
  if(error)return <p className="form-error" role="alert">{error}</p>;
  if(!report)return <p>{tr('جارٍ تحليل البنود…','Analysing items…')}</p>;
  const flagged=report.items.filter(i=>i.flags.length);
  return <section className="item-flags" aria-labelledby="item-flags-title" data-testid="item-flags">
    <h3 id="item-flags-title">{tr('بنود تحتاج مراجعة','Items to review')}</h3>
    <p>{tr('أرقام مجمّعة فقط. الخطوة التي رآها أقل من ','Aggregate numbers only. A step seen by fewer than ')}{report.minCohort}{tr(' متعلمين لا تظهر أرقامها.',' learners shows no numbers.')}</p>
    {flagged.map(i=><a className="staff-row" key={i.itemId} href={i.link} onClick={e=>{e.preventDefault();nav(i.link)}}>
      <strong>{i.missionId} · {tr('الخطوة','Step')} {i.step+1}</strong>
      <small>{i.flags.map(f=>tr(...(FLAG_WORDS[f]||[f,f]))).join(' · ')} · p {i.pValue} · {i.learners} {tr('متعلمين','learners')}</small>
    </a>)}
    {!flagged.length&&<p>{tr('لا توجد بنود تتخطى الحدود الآن.','No item crosses a threshold now.')}</p>}
  </section>;
}
