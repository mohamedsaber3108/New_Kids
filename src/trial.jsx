import React, {useEffect, useRef, useState} from 'react';
import {CheckCircle2, Play, Sparkles} from 'lucide-react';
import {api} from './api';
import {SpaLink} from './spa-link.jsx';
import {MissionPlayerV2} from './mission-player-v2/index.jsx';
import {domainName} from './catalog';
import {WorldIcon} from './ui/WorldIcon.jsx';
import './trial.css';

// VP-2: try three real missions in every world without an account. The browser keeps the list of finished missions on this device only;
// the server scores the answers and stores nothing (server/routes/trial.mjs).
const KEY = 'usam-trial-v1';
export function readTrialDone() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return Array.isArray(v.done) ? v.done.filter(x => typeof x === 'string' && x.length < 80).slice(0, 60) : [];
  } catch { return []; }
}
function saveTrialDone(ids) { try { localStorage.setItem(KEY, JSON.stringify({done: ids})); } catch { /* private mode: the trial still works, it just forgets */ } }

function SavePanel({tr, nav}) {
  return <section className="trial-save" aria-labelledby="trial-save-h">
    <Sparkles aria-hidden="true"/>
    <h2 id="trial-save-h">{tr('احفظ تقدّمك', 'Save your progress')}</h2>
    <p>{tr('اطلب من أحد والديك أن يفتح لك حسابًا مجانيًا. تحصل على المستوى الأول من كل عالم وتتذكّر المنصة ما أنجزته.', 'Ask a parent to create a free account. You get level 1 of every world, and the platform remembers what you did.')}</p>
    <SpaLink href="/signup" nav={nav} className="btn primary">{tr('أنا ولي أمر، أنشئ حسابًا مجانيًا', 'I am a parent: create a free account')}</SpaLink>
  </section>;
}

function TrialDone({missionId, domain, world, done, markDone, tr, lang, nav}) {
  const heading = useRef(null);
  useEffect(() => { markDone(missionId); heading.current?.focus(); }, [missionId]);
  const list = world?.missions || [];
  const finished = new Set([...done, missionId]);
  const next = list.find(m => !finished.has(m.id));
  const all = list.length > 0 && !next;
  return <div className="trial-done">
    <h2 ref={heading} tabIndex={-1}>{tr('أكملت المهمة!', 'Mission complete!')}</h2>
    <p>{tr(`أنجزت ${list.filter(m => finished.has(m.id)).length} من ${list.length} في عالم ${domainName(domain, 'ar')}.`, `You finished ${list.filter(m => finished.has(m.id)).length} of ${list.length} in ${domainName(domain, 'en')}.`)}</p>
    {next && <SpaLink href={`/try/${domain}/${next.id}`} nav={nav} className="btn primary">{tr('المهمة التالية', 'Next mission')}</SpaLink>}
    {all && <SavePanel tr={tr} nav={nav}/>}
    <SpaLink href="/try" nav={nav} className="btn outline">{tr('جرّب عالمًا آخر', 'Try another world')}</SpaLink>
  </div>;
}

export function TrialPage({tr, lang, nav, path}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [done, setDone] = useState(readTrialDone);
  const [tick, setTick] = useState(0);
  const parts = path.split('/').filter(Boolean);
  const domain = parts[1], missionId = parts[2];
  useEffect(() => {
    let live = true;
    setError(false);
    api('/trial/worlds').then(r => { if (live) setData(r); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [tick]);
  const markDone = id => setDone(prev => { if (prev.includes(id)) return prev; const next = [...prev, id]; saveTrialDone(next); return next; });
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const title = t => (lang === 'ar' ? t.ar : t.en);
  if (error) return <div className="trial-page" dir={dir}><p role="alert">{tr('تعذّر تحميل التجربة. حاول مرة أخرى.', 'We could not load the trial. Please try again.')}</p><button type="button" className="btn primary" onClick={() => setTick(t => t + 1)}>{tr('حاول مرة أخرى', 'Try again')}</button></div>;
  if (!data) return <div className="trial-page" dir={dir}><p role="status">{tr('نحمّل التجربة…', 'Loading the trial…')}</p></div>;
  const world = data.worlds.find(w => w.domain === domain);
  const count = w => w.missions.filter(m => done.includes(m.id)).length;

  if (domain && !world) return <div className="trial-page" dir={dir}><h1>{tr('هذا العالم غير موجود', 'This world is not here')}</h1><SpaLink href="/try" nav={nav} className="btn outline">{tr('كل العوالم', 'All worlds')}</SpaLink></div>;

  if (world && missionId) {
    if (!world.missions.some(m => m.id === missionId)) return <div className="trial-page" dir={dir}><h1>{tr('هذه المهمة غير موجودة', 'This mission is not here')}</h1><SpaLink href={`/try/${domain}`} nav={nav} className="btn outline">{tr('مهمات العالم', 'Missions of this world')}</SpaLink></div>;
    return <div className="trial-page" dir={dir} lang={lang} data-domain={domain}>
      <SpaLink href={`/try/${domain}`} nav={nav} className="back-link">{tr('رجوع إلى مهمات العالم', 'Back to the missions of this world')}</SpaLink>
      <MissionPlayerV2 key={missionId} tr={tr} lang={lang} missionId={missionId} nav={nav}
        trial={{renderDone: id => <TrialDone missionId={id} domain={domain} world={world} done={done} markDone={markDone} tr={tr} lang={lang} nav={nav}/>}}/>
    </div>;
  }

  if (world) {
    return <div className="trial-page" dir={dir} data-domain={domain}>
      <SpaLink href="/try" nav={nav} className="back-link">{tr('كل العوالم', 'All worlds')}</SpaLink>
      <h1><WorldIcon id={domain} size={48}/> {tr(`جرّب ${world.missions.length} مهمات في عالم ${domainName(domain, 'ar')}`, `Try ${world.missions.length} missions in ${domainName(domain, 'en')}`)}</h1>
      <p className="trial-note">{tr('بدون حساب. تبقى إنجازاتك في هذا المتصفح فقط.', 'No account. What you finish stays in this browser only.')}</p>
      <ol className="trial-missions">
        {world.missions.map((m, i) => <li key={m.id} className="trial-card" data-done={done.includes(m.id)}>
          <span className="trial-num" aria-hidden="true">{i + 1}</span>
          <div><h2>{title(m.title)}</h2>{m.minutes && <small>{tr(`نحو ${Math.round(m.minutes)} دقائق`, `about ${Math.round(m.minutes)} minutes`)}</small>}</div>
          {done.includes(m.id) && <span className="trial-tick"><CheckCircle2 aria-hidden="true"/><span>{tr('تمّت', 'Done')}</span></span>}
          <SpaLink href={`/try/${domain}/${m.id}`} nav={nav} className="btn primary" aria-label={(done.includes(m.id) ? tr('العب مرة أخرى: ', 'Play again: ') : tr('ابدأ: ', 'Start: ')) + title(m.title)}><Play aria-hidden="true" size={16}/> {done.includes(m.id) ? tr('العب مرة أخرى', 'Play again') : tr('ابدأ', 'Start')}</SpaLink>
        </li>)}
      </ol>
      {count(world) === world.missions.length && <SavePanel tr={tr} nav={nav}/>}
    </div>;
  }

  return <div className="trial-page" dir={dir}>
    <h1>{tr('جرّب قبل أن تسجّل', 'Try it before you sign up')}</h1>
    <p className="trial-note">{tr('ثلاث مهمات حقيقية في كل عالم. بدون حساب وبدون بيانات شخصية.', 'Three real missions in every world. No account and no personal details.')}</p>
    <ul className="trial-worlds">
      {data.worlds.map(w => <li key={w.domain} className="trial-world" data-domain={w.domain}>
        <h2><WorldIcon id={w.domain} size={40}/> {domainName(w.domain, lang)}</h2>
        <p>{count(w)} / {w.missions.length} {tr('مهمات منجزة', 'missions done')}</p>
        <SpaLink href={`/try/${w.domain}`} nav={nav} className="btn primary">{tr(`جرّب ${w.missions.length} مهمات`, `Try ${w.missions.length} missions`)}</SpaLink>
      </li>)}
    </ul>
  </div>;
}
