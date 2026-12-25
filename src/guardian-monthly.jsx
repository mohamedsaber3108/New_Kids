// Guardian Monthly report tab (order 019 6.7, matrix NEW-01, part 2).
// Reads GET /api/parents/children/:id/monthly-report. Numbers come only from the server report.
import React,{useEffect,useState} from 'react';
import {api} from './api';
import {worldById} from './learning-worlds';

const STATUS={NOT_STARTED:['لم يبدأ بعد','Not started'],LEARNING:['يتعلّم','Learning'],PRACTICING:['يتدرّب','Practising'],GETTING_STRONGER:['يتحسّن','Getting stronger'],ALMOST_MASTERED:['قريب من الإتقان','Almost mastered'],MASTERED:['أتقن','Mastered'],REVIEW_NEEDED:['يحتاج مراجعة','Needs review']};
const NOTE=['ملخص غير رسمي للنشاط المسجّل. ليس درجة اختبار وليس مقياسًا للذكاء.','Informal summary of recorded activity. Not a test score and not an IQ measure.'];
const worldName=(id,tr)=>{const w=worldById(id);return w?tr(w.ar,w.en):id};
const pct=v=>v===null||v===undefined?'—':Math.round(v*100)+'%';

export function Change({value,tr,percent=false}){
 if(value===null||value===undefined)return null;
 const shown=percent?Math.round(value*100)+'%':String(value);
 const text=value===0?tr('مثل الشهر السابق','Same as last month'):(value>0?'+':'')+shown+' '+tr('عن الشهر السابق','vs last month');
 return <small className={'monthly-change '+(value>0?'up':value<0?'down':'same')} dir="auto">{text}</small>;
}

function WorldList({ids,tr,empty}){
 return ids.length?<ul className="monthly-list">{ids.map(id=><li key={id}>{worldName(id,tr)}</li>)}</ul>:<p className="monthly-empty">{empty}</p>;
}

export function MonthlyReportView({report,tr}){
 const note=<p className="monthly-note" data-testid="monthly-note">{tr(NOTE[0],NOTE[1])}</p>;
 if(!report.hasData)return <div className="monthly-report" data-testid="monthly-report"><p className="monthly-empty" data-testid="monthly-empty">{tr('لا يوجد نشاط مسجّل في هذا الشهر.','No recorded activity this month.')}</p>{note}</div>;
 const tiles=[
  ['missionsCompleted',report.missionsCompleted,tr('مهمات أُنجزت بالكامل','Missions fully completed')],
  ['missionsTried',report.missionsTried,tr('مهمات جُرّبت','Missions tried')],
  ['totalMinutes',report.engagement.totalMinutes,tr('دقائق تعلّم','Learning minutes')],
  ['activeDays',report.engagement.activeDays,tr('أيام نشطة','Active days')]
 ];
 return <div className="monthly-report" data-testid="monthly-report">
  <div className="info-grid monthly-tiles">{tiles.map(([key,value,label])=><div className="info-tile monthly-tile" key={key} data-testid={'tile-'+key}><strong>{value}</strong><h3>{label}</h3><Change value={report.change[key]} tr={tr}/></div>)}</div>
  <p className="monthly-average">{tr('متوسط النتيجة','Average score')}: <b dir="ltr">{pct(report.averageScore)}</b> <Change value={report.change.averageScore} tr={tr} percent/></p>
  <div className="monthly-columns">
   <section><h3>{tr('نقاط القوة','Strengths')}</h3><WorldList ids={report.strengths} tr={tr} empty={tr('لا يوجد بعد، يحتاج 3 أنشطة على الأقل في عالم.','None yet: needs at least 3 activities in a world.')}/></section>
   <section><h3>{tr('مجالات للتحسين','Areas to improve')}</h3><WorldList ids={report.improvementAreas} tr={tr} empty={tr('لا يوجد.','None.')}/></section>
   <section><h3>{tr('عوالم لم تُجرَّب هذا الشهر','Worlds not tried this month')}</h3><WorldList ids={report.notTried} tr={tr} empty={tr('جرّب كل العوالم.','Tried every world.')}/></section>
  </div>
  <table className="monthly-table"><caption>{tr('النشاط حسب العالم','Activity by world')}</caption><thead><tr><th scope="col">{tr('العالم','World')}</th><th scope="col">{tr('الأنشطة','Activities')}</th><th scope="col">{tr('متوسط النتيجة','Average score')}</th><th scope="col">{tr('المهارة','Skill')}</th></tr></thead>
   <tbody>{report.byWorld.map(w=>{const skill=report.skills.find(s=>s.worldId===w.worldId);const label=STATUS[skill?.status]||[skill?.status||'',skill?.status||''];return <tr key={w.worldId}><th scope="row">{worldName(w.worldId,tr)}</th><td>{w.activities}</td><td dir="ltr">{pct(w.averageScore)}</td><td>{tr(label[0],label[1])}</td></tr>})}</tbody>
  </table>
  {note}
 </div>;
}

export function GuardianMonthly({learnerId,tr}){
 const [month,setMonth]=useState(''),[data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  if(data&&data.month===month)return;
  let live=true;setError('');
  api('/parents/children/'+learnerId+'/monthly-report'+(month?'?month='+encodeURIComponent(month):'')).then(r=>{if(!live)return;setData(r);if(!month)setMonth(r.month)}).catch(e=>{if(live)setError(e.message||'error')});
  return()=>{live=false};
 },[learnerId,month]);
 return <section className="guardian-monthly" aria-label={tr('التقرير الشهري','Monthly report')}>
  <label className="monthly-picker">{tr('الشهر','Month')} <input type="month" dir="ltr" value={month} max={data?.currentMonth} min="2020-01" onChange={e=>setMonth(e.target.value)}/></label>
  {error&&<div className="form-error" role="alert">{tr('تعذّر تحميل التقرير.','Could not load the report.')}</div>}
  {data&&data.month===month?<MonthlyReportView report={data} tr={tr}/>:!error&&<p>{tr('جارٍ التحميل…','Loading…')}</p>}
 </section>;
}
