// T011 (P-41): the item analysis flags in the admin studio, each with a link to the mission.
// Aggregate numbers only; steps below the privacy cohort show no numbers.
import React,{useEffect,useState} from 'react';
import {api} from './api';

export const FLAG_WORDS={
  too_hard:['صعب جدًا','Too hard'],
  too_easy:['سهل جدًا','Too easy'],
  low_discrimination:['لا يميّز بين من يتقن ومن لا يتقن','Low discrimination'],
  dominant_distractor:['خيار خاطئ يجذب الكثير','One wrong option draws many'],
  high_hint_rate:['تلميحات كثيرة','Many hints'],
  high_abandonment:['توقف كثيرون هنا ولم يعودوا خلال يوم','Many stopped here, idle over a day'],
};
const pct=x=>x===null||x===undefined?'—':Math.round(x*100)+'%';
const num=x=>x===null||x===undefined?'—':String(x);

/** The measures line for one row, every number named. */
export function measuresLine(i,tr){
  const top=i.distractors?.length?Math.max(...i.distractors.map(d=>d.share)):null;
  return [
    tr('نسبة الصواب','Right')+' '+pct(i.pValue),
    tr('التمييز','Discrimination')+' '+(i.discrimination===null?tr('يحتاج 30 متعلمًا','needs 30 learners'):num(i.discrimination)),
    tr('أكثر خيار خاطئ','Top wrong option')+' '+pct(top),
    tr('التلميحات','Hints')+' '+pct(i.hintRate),
    tr('التوقف','Stopped')+' '+pct(i.abandonment),
    i.learners+' '+tr('متعلمين','learners'),
  ].join(' · ');
}

export function ItemFlags({tr,nav,load=()=>api('/admin/analytics/item-analysis'),initialReport=null}){
  const [report,setReport]=useState(initialReport),[error,setError]=useState('');
  useEffect(()=>{if(!initialReport)load().then(setReport).catch(e=>setError(e.message))},[]);
  if(error)return <p className="form-error" role="alert">{error}</p>;
  if(!report)return <p>{tr('جارٍ تحليل البنود…','Analysing items…')}</p>;
  const flagged=report.items.filter(i=>i.flags.length);
  return <section className="item-flags" aria-labelledby="item-flags-title" data-testid="item-flags">
    <h3 id="item-flags-title">{tr('بنود تحتاج مراجعة','Items to review')}</h3>
    <p>{tr('أرقام مجمّعة فقط. الخطوة التي رآها أقل من ','Aggregate numbers only. A step seen by fewer than ')}{report.minCohort}{tr(' متعلمين لا تظهر أرقامها.',' learners shows no numbers.')}</p>
    <p>{tr('لا تظهر علامة قبل 20 متعلمًا على الأقل. التمييز تقريبي: كل مهمة فيها 3 أسئلة فقط.','No flag shows before 20 learners. Discrimination is rough: each mission has only 3 questions.')}</p>
    <p>{tr('بلاغات "هذا غلط" لكل بند غير مفعّلة بعد.','"This is wrong" reports per item are not active yet.')}</p>
    {flagged.map(i=><a className="staff-row" key={i.itemId} href={i.link} onClick={e=>{e.preventDefault();nav(i.link)}}>
      <strong>{i.missionId} · {tr('الخطوة','Step')} {i.step+1} · {i.flags.map(f=>tr(...(FLAG_WORDS[f]||[f,f]))).join(' · ')}</strong>
      <small>{measuresLine(i,tr)}</small>
    </a>)}
    {!flagged.length&&<p>{tr('لا توجد بنود تتخطى الحدود الآن.','No item crosses a threshold now.')}</p>}
  </section>;
}
