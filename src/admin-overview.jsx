import React from 'react';

// ADM-05: the admin overview numbers. Each card names what is counted, the period and the time
// it was computed. Loading, error and "no data" are their own states: a failure never shows as 0.
export const KPI_TEXT={
 guardians:{label:['أولياء الأمور','Guardians'],def:['حسابات أولياء أمور تمت الموافقة عليها.','Guardian accounts approved by staff.']},
 activeChildren:{label:['أطفال نشطون','Active children'],def:['أطفال لهم مهمة أو نشاط واحد على الأقل في الفترة.','Children with at least one mission or activity in the period.']},
 missionsFinished:{label:['مهمات منتهية','Missions finished'],def:['مهمات مختلفة أنهاها كل طفل وحُفظت نتيجتها في الفترة؛ إعادة المهمة نفسها تُحسب مرة واحدة.','Different missions each child finished with a saved result in the period; a retry of the same mission counts once.']},
 reportsOpen:{label:['بلاغات مفتوحة','Reports open'],def:['بلاغات تنتظر قرار المراجعة الآن.','Reports waiting for a review decision now.']},
 timeToResolve:{label:['وقت الحل','Time to resolve'],def:['الوسيط بالساعات من البلاغ حتى القرار، للبلاغات المغلقة في الفترة.','Median hours from report to decision, for reports closed in the period.']}
};
// Times show in Cairo time (Africa/Cairo), as YYYY-MM-DD HH:MM.
export function cairoStamp(iso){if(iso===null||iso===undefined||iso==='')return '';const d=new Date(iso);if(Number.isNaN(d.getTime()))return '';const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));return parts.year+'-'+parts.month+'-'+parts.day+' '+parts.hour+':'+parts.minute}
export function kpiValue(k,tr){
 if(k.value===null||k.value===undefined)return tr('لا توجد بيانات','No data');
 return k.unit==='hours'?k.value+' '+tr('ساعة','h'):String(k.value);
}
export function kpiPeriod(k,tr){
 return k.scope==='now'?tr('الآن','Right now'):tr('آخر '+k.period.days+' يومًا','Last '+k.period.days+' days');
}
export function AdminKpis({overview,error,tr}){
 if(error&&!overview)return <div className="form-error" role="alert" data-testid="kpi-error">{tr('تعذّر تحميل الأرقام. هذه ليست أصفارًا.','Could not load the numbers. They are not zero.')}</div>;
 if(!overview)return <p role="status" data-testid="kpi-loading">{tr('جارٍ تحميل الأرقام…','Loading the numbers…')}</p>;
 const kpis=overview.kpis||[];
 if(!kpis.length)return <p role="status" data-testid="kpi-empty">{tr('لا توجد أرقام بعد.','No numbers yet.')}</p>;
 return <div data-testid="kpi-grid"><div className="staff-stats">{kpis.map(k=>{const text=KPI_TEXT[k.id];return <div key={k.id} data-testid={'kpi-'+k.id}><strong>{kpiValue(k,tr)}</strong><span>{text?tr(...text.label):k.id}</span><small>{text?tr(...text.def):''}</small><small>{kpiPeriod(k,tr)} · {tr('آخر تحديث','Updated')} <bdi dir="ltr">{cairoStamp(k.updatedAt)}</bdi> {tr('بتوقيت القاهرة','Cairo time')}</small></div>})}</div></div>;
}
