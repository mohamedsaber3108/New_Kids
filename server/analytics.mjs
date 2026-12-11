const DAY=86400000;
const utcDay=value=>new Date(value).toISOString().slice(0,10);

// A cohort is a learner's first recorded UTC day. Only mature, sufficiently
// populated cohorts are shown; rates use distinct learners, not event counts.
// The smallest group the admin analytics will show (default taken, owner may change).
export const PRIVACY_MIN_COHORT=5;
export function retentionCohorts(rows,now=Date.now(),minimumSize=PRIVACY_MIN_COHORT){
 const perLearner=new Map();
 for(const row of rows){
  const instant=Date.parse(row.at);
  if(!Number.isFinite(instant)||instant>now)continue;
  if(!perLearner.has(row.learner_id))perLearner.set(row.learner_id,new Set());
  perLearner.get(row.learner_id).add(utcDay(instant));
 }
 const cohorts=new Map();
 for(const days of perLearner.values()){
  const first=[...days].sort()[0],start=Date.parse(first+'T00:00:00Z');
  if(!cohorts.has(first))cohorts.set(first,{day:first,learners:0,day1:0,day7:0,start});
  const cohort=cohorts.get(first);cohort.learners++;
  if(days.has(utcDay(start+DAY)))cohort.day1++;
  if(days.has(utcDay(start+7*DAY)))cohort.day7++;
 }
 return [...cohorts.values()].filter(x=>x.learners>=minimumSize).sort((a,b)=>b.day.localeCompare(a.day)).slice(0,12).map(({day,learners,day1,day7,start})=>({day,learners,day1Rate:now>=start+2*DAY?Math.round(day1/learners*100):null,day7Rate:now>=start+8*DAY?Math.round(day7/learners*100):null}));
}

// ADM-05: the admin overview numbers. Each one says what it counts (id and unit), over which
// period ('now' or the last periodDays days) and when it was computed. A number with no data in
// the period is null and shows as "No data", never as 0.
// The overview period, in one place (default taken, owner may change).
export const OVERVIEW_PERIOD_DAYS=30;
export function overviewKpis({guardians=[],activity=[],attempts=[],reports=[]},now=Date.now(),periodDays=OVERVIEW_PERIOD_DAYS){
 const HOUR=3600000,from=now-periodDays*DAY,inPeriod=at=>{const t=Date.parse(at);return Number.isFinite(t)&&t>=from&&t<=now};
 const updatedAt=new Date(now).toISOString(),period={days:periodDays,from:new Date(from).toISOString(),to:updatedAt};
 const hours=reports.filter(r=>r.status!=='OPEN'&&r.resolved_at&&inPeriod(r.resolved_at)).map(r=>(Date.parse(r.resolved_at)-Date.parse(r.created_at))/HOUR).filter(h=>Number.isFinite(h)&&h>=0).sort((a,b)=>a-b);
 const mid=hours.length>>1,median=!hours.length?null:hours.length%2?hours[mid]:(hours[mid-1]+hours[mid])/2;
 const kpi=(id,value,unit,scope)=>({id,value,unit,scope,period:scope==='now'?null:period,updatedAt});
 return [
  kpi('guardians',guardians.filter(g=>g.guardian_approved_at).length,'accounts','now'),
  kpi('activeChildren',new Set(activity.filter(a=>inPeriod(a.at)).map(a=>a.learner_id)).size,'children','period'),
  // A retry of the same mission by the same child counts once.
  kpi('missionsFinished',new Set(attempts.filter(a=>inPeriod(a.created_at)).map(a=>a.learner_id+'\u0000'+a.mission_id)).size,'missions','period'),
  kpi('reportsOpen',reports.filter(r=>r.status==='OPEN').length,'reports','now'),
  kpi('timeToResolve',median===null?null:Math.round(median*10)/10,'hours','period')
 ];
}
