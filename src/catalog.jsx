import React, {useEffect, useState} from 'react';
import {CheckCircle2, Hourglass, ChevronDown, Play, Lock} from 'lucide-react';
import {api} from './api';
import {WorldIcon} from './ui/WorldIcon.jsx';

// VP-10: every mission of the curriculum is visible. A mission that exists can be played; the others show a friendly "coming soon" card, never an empty level.
// A card shows its slot, the skill it trains and its status. The text of a brief's objective is never shown: it holds the key sentence of the lesson.

export const DOMAIN_NAME = {
  ai: ['الذكاء الاصطناعي', 'AI'], code: ['البرمجة', 'Coding'], eng: ['الإنجليزية', 'English'], ent: ['ريادة الأعمال', 'Entrepreneurship'],
  ct: ['التفكير', 'Thinking'], math: ['الرياضيات', 'Math'], life: ['الحياة والرفاه', 'Life and wellbeing'],
};
export const SLOT_NAME = {
  learn: ['تعلّم', 'Learn'], practice: ['تدريب', 'Practice'], apply: ['تطبيق', 'Apply'], challenge: ['تحدٍّ', 'Challenge'],
  level_project: ['مشروع المستوى', 'Level project'], situation: ['موقف', 'Situation'], simulation: ['محاكاة', 'Simulation'],
};
// Western digits in both languages (the kit's numerals rule). No band letter: a child reads the ages.
const AGES = {A: [7, 8], B: [9, 10], C: [11, 12], D: [13, 15]};
export const domainName = (d, lang) => (DOMAIN_NAME[d] || [d, d])[lang === 'ar' ? 0 : 1];
const agesText = (band, tr) => { const a = AGES[band]; return a ? tr(`من ${a[0]} إلى ${a[1]} سنوات`, `ages ${a[0]} to ${a[1]}`) : ''; };

/** The 16 missions of one level. One status line stays on screen so a screen reader hears when the list is ready. */
export function CatalogLevelList({domain, level, tr, lang, planLocked = false}) {
  const [data, setData] = useState(null);
  const [skills, setSkills] = useState([]);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setData(null); setError(false);
    api('/curriculum/catalog/' + domain + '/' + level).then(r => { if (live) { setData(r.missions); setSkills(r.skills || []); } }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [domain, level, tick]);
  const ready = data ? data.filter(m => m.playable).length : 0;
  const line = error ? tr('تعذّر تحميل المهمات الآن.', 'The missions could not be loaded now.')
    : !data ? tr('نحمّل المهمات…', 'Loading the missions…')
    : tr(`${ready} من ${data.length} مهمة جاهزة للعب.`, `${ready} of ${data.length} missions ready to play.`) + (ready < data.length ? ' ' + (ready ? tr('جرّب الجاهزة أولًا، والباقي يصل قريبًا.', 'Try the ready ones first. The rest arrive soon.') : tr('كلها قادمة قريبًا.', 'All of them are coming soon.')) : '');
  return <div className="catalog-level">
    <p className="catalog-count" role="status" aria-live="polite" data-testid="catalog-level-count">{line}</p>
    {error && <button type="button" className="btn outline" onClick={() => setTick(t => t + 1)}>{tr('حاول مرة أخرى', 'Try again')}</button>}
    {skills.length > 0 && <div className="catalog-skills" data-testid="catalog-skills"><strong>{tr('ماذا يتعلّم الطفل هنا', 'What a child learns here')}</strong><ul>{skills.map(k => <li key={k.id}>{lang === 'ar' ? k.nameAr : k.nameEn}</li>)}</ul></div>}
    {planLocked && <p className="catalog-lock" data-testid="catalog-lock"><Lock size={16} aria-hidden="true"/> {tr('هذا المستوى يُفتح مع باقة.', 'This level opens with a plan.')} <a href="/pricing">{tr('شاهد الباقات', 'See the plans')}</a></p>}
    {data && <ul className="catalog-list">
      {data.map(m => <li key={m.id} className="catalog-card" data-status={m.status} data-slot={m.slot} data-testid="catalog-card">
        <span className="catalog-slot">{SLOT_NAME[m.slot]?.[lang === 'ar' ? 0 : 1] || m.slot}</span>
        <h4>{(lang === 'ar' ? m.titleAr : m.titleEn) || m.titleEn || m.titleAr}</h4>
        {m.playable && m.contentId && planLocked
          ? <span className="catalog-status is-locked"><Lock size={16} aria-hidden="true"/>{tr('تُفتح مع باقة', 'Opens with a plan')}</span>
          : m.playable && m.contentId
          ? <a className="catalog-play" href={'/app/missions/v2/' + encodeURIComponent(m.contentId)}><Play size={16} aria-hidden="true"/>{tr('العب الآن', 'Play now')}</a>
          : <span className="catalog-status is-soon"><Hourglass size={16} aria-hidden="true"/>{tr('قادمة قريبًا', 'Coming soon')}</span>}
        {m.playable && m.contentId && /^[a-z]+\.L01\.s[123]-learn-1$/.test(m.contentId) && <a className="catalog-try" href={'/try/' + m.contentId.split('.')[0] + '/' + encodeURIComponent(m.contentId)}>{tr('جرّبها بدون حساب', 'Try it without an account')}</a>}
        {m.playable && <span className="catalog-status is-ready"><CheckCircle2 size={16} aria-hidden="true"/>{tr('جاهزة للعب', 'Ready to play')}</span>}
      </li>)}
    </ul>}
  </div>;
}

/** /curriculum: the whole curriculum on one public page, with the number of missions that can be played. */
export function CurriculumPage({tr, lang}) {
  const [sum, setSum] = useState(null);
  const [error, setError] = useState(false);
  const [openDomain, setOpenDomain] = useState(null);
  const [openLevel, setOpenLevel] = useState(null);
  const [tick, setTick] = useState(0);
  const [paid, setPaid] = useState(false);
  useEffect(() => { let live = true; api('/plans').then(r => { if (live) setPaid(!!r.paymentsEnabled); }).catch(() => {}); return () => { live = false; }; }, []);
  useEffect(() => {
    let live = true;
    setError(false);
    api('/curriculum/catalog').then(r => { if (live) setSum(r); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [tick]);
  const pct = sum && sum.total ? Math.round((sum.playable / sum.total) * 100) : 0;
  const comma = tr('،', ',');
  return <div className="public-page catalog-page">
    <section className="public-section catalog-intro">
      <h1>{tr('المنهج الكامل', 'The full curriculum')}</h1>
      <p>{tr('كل مهمة في المنهج ظاهرة هنا. الجاهز منها يمكن لعبه الآن، والباقي قادم قريبًا.', 'Every mission of the curriculum is listed here. The ready ones can be played now. The rest are coming soon.')}</p>
      <p className="catalog-note" role="status" aria-live="polite">{error ? tr('تعذّر تحميل المنهج الآن.', 'The curriculum could not be loaded now.') : !sum ? tr('نحمّل المنهج…', 'Loading the curriculum…') : ''}</p>
      {error && <button type="button" className="btn outline" onClick={() => setTick(t => t + 1)}>{tr('حاول مرة أخرى', 'Try again')}</button>}
      {sum && <div className="catalog-total">
        <p><strong data-testid="catalog-playable">{sum.playable}</strong> / <span data-testid="catalog-total">{sum.total}</span> {tr('مهمة جاهزة للعب', 'missions ready to play')}</p>
        <div className="catalog-bar" role="progressbar" aria-valuemin={0} aria-valuemax={sum.total} aria-valuenow={sum.playable} aria-valuetext={tr(`${sum.playable} من ${sum.total}`, `${sum.playable} of ${sum.total}`)} aria-label={tr('المهمات الجاهزة', 'Missions ready')}><span style={{inlineSize: sum.playable ? Math.max(pct, 2) + '%' : 0}}/></div>
      </div>}
    </section>
    {sum && <section className="public-section catalog-worlds" aria-label={tr('العوالم', 'Worlds')}>
      {sum.domains.map(d => {
        const open = openDomain === d.domain;
        return <article key={d.domain} className="catalog-world" data-domain={d.domain}>
          <h2><button type="button" className="catalog-world-head" aria-expanded={open} aria-controls={'cw-' + d.domain} onClick={() => { setOpenDomain(open ? null : d.domain); setOpenLevel(null); }}>
            <span className="catalog-world-name"><WorldIcon id={d.domain} size={36}/><span><strong>{domainName(d.domain, lang)}</strong><small>{d.total} {tr('مهمة', 'missions')}{comma} {d.levels.length} {tr('مستوى', 'levels')}{comma} {d.playable} {tr('جاهزة', 'ready')}</small></span></span>
            <ChevronDown size={20} aria-hidden="true" className={open ? 'is-open' : ''}/>
          </button></h2>
          <div id={'cw-' + d.domain} hidden={!open}>
            {open && <p className="catalog-sample"><a href={'/try/' + d.domain} data-testid="catalog-sample">{tr('جرّب 3 مهمات من هذا العالم بلا حساب', 'Try 3 missions of this world, no account')}</a></p>}
            {open && <ol className="catalog-levels">
              {d.levels.map(l => {
                const lv = openLevel === l.level;
                return <li key={l.level}>
                  <h3><button type="button" className="catalog-level-head" aria-expanded={lv} aria-controls={`cl-${d.domain}-${l.level}`} onClick={() => setOpenLevel(lv ? null : l.level)}>
                    <span>{tr('المستوى', 'Level')} {l.level}{comma} {agesText(l.band, tr)}</span>
                    <small>{paid && l.level > 1 && <Lock size={14} aria-label={tr('يُفتح مع باقة', 'Opens with a plan')} role="img"/>} {l.playable} / {l.total}</small>
                  </button></h3>
                  <div id={`cl-${d.domain}-${l.level}`} hidden={!lv}>{lv && <CatalogLevelList domain={d.domain} level={l.level} tr={tr} lang={lang} planLocked={paid && l.level > 1}/>}</div>
                </li>;
              })}
            </ol>}
          </div>
        </article>;
      })}
    </section>}
  </div>;
}
