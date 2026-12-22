import React, {useEffect, useState} from 'react';
import {CheckCircle2, Hourglass, ChevronDown} from 'lucide-react';
import {api} from './api';

// VP-10: every mission brief of the curriculum is visible. A mission that exists can be played; the others show a friendly "coming soon" card, never an empty level.

export const DOMAIN_NAME = {
  ai: ['الذكاء الاصطناعي', 'AI'], code: ['البرمجة', 'Coding'], eng: ['الإنجليزية', 'English'], ent: ['ريادة الأعمال', 'Entrepreneurship'],
  ct: ['التفكير', 'Thinking'], math: ['الرياضيات', 'Math'], life: ['الحياة والرفاه', 'Life and wellbeing'],
};
const SLOT_NAME = {
  learn: ['تعلّم', 'Learn'], practice: ['تدريب', 'Practice'], apply: ['تطبيق', 'Apply'], challenge: ['تحدٍّ', 'Challenge'],
  level_project: ['مشروع المستوى', 'Level project'], situation: ['موقف', 'Situation'], simulation: ['محاكاة', 'Simulation'],
};
// Western digits in both languages (the kit's numerals rule)
const BAND_AGES = {A: ['7–8', '7–8'], B: ['9–10', '9–10'], C: ['11–12', '11–12'], D: ['13–15', '13–15']};
export const domainName = (d, lang) => (DOMAIN_NAME[d] || [d, d])[lang === 'ar' ? 0 : 1];

/** The 16 missions of one level. `onPlay` is given a playable mission (none are playable until the first batch is published). */
export function CatalogLevelList({domain, level, tr, lang}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    setData(null); setError(false);
    api('/curriculum/catalog/' + domain + '/' + level).then(r => { if (live) setData(r.missions); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [domain, level]);
  if (error) return <p className="catalog-note" role="status">{tr('تعذّر تحميل المهمات الآن. حاول بعد قليل.', 'The missions could not be loaded now. Try again in a moment.')}</p>;
  if (!data) return <p className="catalog-note" role="status">{tr('نحمّل المهمات…', 'Loading the missions…')}</p>;
  const ready = data.filter(m => m.playable).length;
  return <div className="catalog-level">
    <p className="catalog-count" data-testid="catalog-level-count">{tr(`${ready} من ${data.length} مهمة جاهزة للعب`, `${ready} of ${data.length} missions ready to play`)}</p>
    <ul className="catalog-list">
      {data.map(m => <li key={m.id} className="catalog-card" data-status={m.status} data-slot={m.slot} data-testid="catalog-card">
        <span className="catalog-slot">{SLOT_NAME[m.slot]?.[lang === 'ar' ? 0 : 1] || m.slot}</span>
        <strong>{lang === 'ar' ? m.titleAr : m.titleEn}</strong>
        {(lang === 'ar' ? m.objectiveAr : m.objectiveEn) && <p className="catalog-objective">{lang === 'ar' ? m.objectiveAr : m.objectiveEn}</p>}
        <span className={'catalog-status ' + (m.playable ? 'is-ready' : 'is-soon')}>
          {m.playable ? <CheckCircle2 size={16} aria-hidden="true"/> : <Hourglass size={16} aria-hidden="true"/>}
          {m.playable ? tr('جاهزة للعب', 'Ready to play') : tr('قادمة قريبًا', 'Coming soon')}
        </span>
      </li>)}
    </ul>
  </div>;
}

/** /curriculum: the whole curriculum on one public page, with the number of missions that can be played. */
export function CurriculumPage({tr, lang}) {
  const [sum, setSum] = useState(null);
  const [error, setError] = useState(false);
  const [openDomain, setOpenDomain] = useState(null);
  const [openLevel, setOpenLevel] = useState(null);
  useEffect(() => {
    let live = true;
    api('/curriculum/catalog').then(r => { if (live) setSum(r); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, []);
  const pct = sum && sum.total ? Math.round((sum.playable / sum.total) * 100) : 0;
  return <div className="public-page catalog-page">
    <section className="public-section catalog-intro">
      <h1>{tr('المنهج الكامل', 'The full curriculum')}</h1>
      <p>{tr('كل مهمة في المنهج ظاهرة هنا. الجاهز منها يمكن لعبه الآن، والباقي قادم قريبًا.', 'Every mission of the curriculum is listed here. The ready ones can be played now. The rest are coming soon.')}</p>
      {error && <p className="catalog-note" role="status">{tr('تعذّر تحميل المنهج الآن. حاول بعد قليل.', 'The curriculum could not be loaded now. Try again in a moment.')}</p>}
      {!sum && !error && <p className="catalog-note" role="status">{tr('نحمّل المنهج…', 'Loading the curriculum…')}</p>}
      {sum && <div className="catalog-total">
        <p><strong data-testid="catalog-playable">{sum.playable}</strong> / <span data-testid="catalog-total">{sum.total}</span> {tr('مهمة جاهزة للعب', 'missions ready to play')}</p>
        <div className="catalog-bar" role="progressbar" aria-valuemin={0} aria-valuemax={sum.total} aria-valuenow={sum.playable} aria-label={tr('المهمات الجاهزة', 'Missions ready')}><span style={{inlineSize: Math.max(pct, sum.playable ? 2 : 0) + '%'}}/></div>
      </div>}
    </section>
    {sum && <section className="public-section catalog-worlds" aria-label={tr('العوالم', 'Worlds')}>
      {sum.domains.map(d => {
        const open = openDomain === d.domain;
        return <article key={d.domain} className="catalog-world" data-domain={d.domain}>
          <button type="button" className="catalog-world-head" aria-expanded={open} aria-controls={'cw-' + d.domain} onClick={() => { setOpenDomain(open ? null : d.domain); setOpenLevel(null); }}>
            <span><strong>{domainName(d.domain, lang)}</strong><small>{d.total} {tr('مهمة', 'missions')} · {d.levels.length} {tr('مستوى', 'levels')} · {d.playable} {tr('جاهزة', 'ready')}</small></span>
            <ChevronDown size={20} aria-hidden="true" className={open ? 'is-open' : ''}/>
          </button>
          {open && <ol className="catalog-levels" id={'cw-' + d.domain}>
            {d.levels.map(l => {
              const lv = openLevel === l.level;
              return <li key={l.level}>
                <button type="button" className="catalog-level-head" aria-expanded={lv} aria-controls={`cl-${d.domain}-${l.level}`} onClick={() => setOpenLevel(lv ? null : l.level)}>
                  <span>{tr('المستوى', 'Level')} {l.level} · {tr('الفئة', 'Band')} {l.band} · {tr('عمر', 'ages')} {BAND_AGES[l.band]?.[lang === 'ar' ? 0 : 1]}</span>
                  <small>{l.playable} / {l.total}</small>
                </button>
                {lv && <div id={`cl-${d.domain}-${l.level}`}><CatalogLevelList domain={d.domain} level={l.level} tr={tr} lang={lang}/></div>}
              </li>;
            })}
          </ol>}
        </article>;
      })}
    </section>}
  </div>;
}
