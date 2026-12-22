// T013 (P-33): the 24-level path inside each world screen. Built from /api/curriculum/levels?path=1.
// A locked node is disabled. Earlier levels stay open for review. Nothing starts automatically.
import React, {useEffect, useState} from 'react';
import {api} from './api.js';
import {questionsForDomain} from './placement.js';
import {Check, LockKeyhole} from 'lucide-react';
import {CatalogLevelList} from './catalog.jsx';

const STATE_COPY = {
  locked: ['مغلق', 'Locked'],
  available: ['متاح', 'Available'],
  in_progress: ['جارٍ', 'In progress'],
  complete: ['مكتمل', 'Complete'],
};
const SKILL_COPY = {
  NOT_STARTED: ['لم تبدأ', 'Not started'],
  LEARNING: ['تتعلم', 'Learning'],
  PRACTISING: ['تتدرب', 'Practising'],
  STRENGTHENING: ['تقوّي', 'Strengthening'],
  NEARLY_MASTERED: ['قريب', 'Nearly there'],
  MASTERED: ['أتقنت', 'Mastered'],
  NEEDS_REVIEW: ['لنراجعها', 'Let’s revisit'],
};
const word = (map, key, tr) => (map[key] ? tr(map[key][0], map[key][1]) : key);

function DomainPlacement({tr, lang, domain, onDone}) {
  const questions = questionsForDomain(domain);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!questions.length) return null;
  const q = questions[index];

  async function choose(option) {
    if (busy) return;
    const updated = [...answers, option];
    setError('');
    if (index + 1 < questions.length) { setAnswers(updated); setIndex(index + 1); return; }
    setBusy(true);
    try {
      await api('/placement/domain', {method: 'POST', body: {domain, answers: updated}});
      onDone();
    } catch (e) { setError(e.message); setBusy(false); }
  }

  return <div className="placement-card level-path-placement">
    <span className="kicker">{tr('لنكتشف جزيرتك', 'LET’S FIND YOUR STARTING ISLAND')}</span>
    <h3>{lang === 'ar' ? q.ar : q.en}</h3>
    <p>{index + 1} / {questions.length} · {tr('لا نجاح ولا رسوب', 'no pass or fail')}</p>
    <div className="placement-options">{(lang === 'ar' ? q.optionsAr : q.optionsEn).map((option, i) =>
      <button key={i} type="button" disabled={busy} onClick={() => choose(i)}><span>{String.fromCharCode(65 + i)}</span>{option}</button>)}</div>
    {error && <div role="alert" className="form-error">{error}</div>}
  </div>;
}

export function LevelPath({tr, lang, worldId, enabled}) {
  const [levels, setLevels] = useState(null);
  const [positions, setPositions] = useState({});
  const [open, setOpen] = useState(null);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState(null);

  function load() {
    return api('/curriculum/levels?path=1').then(data => {
      setLevels(data.levels.filter(l => l.world === worldId));
      setPositions(data.positions || {});
      return data;
    }).catch(e => { setError(e.message); });
  }

  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    api('/curriculum/levels?path=1').then(data => {
      if (!live) return;
      setLevels(data.levels.filter(l => l.world === worldId));
      setPositions(data.positions || {});
    }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [enabled, worldId]);

  if (!enabled || error || (levels && levels.length === 0)) return null;
  if (!levels) return <p className="level-path-note" role="status">{tr('نحمّل مسار المستويات…', 'Loading the level path…')}</p>;

  const domain = levels[0].domain;
  return <section className="level-path" aria-label={tr('مسار المستويات', 'Level path')}>
    <div className="section-heading compact"><div><span className="kicker">{tr('مسار المستويات', 'LEVEL PATH')}</span>
      <h2>{tr('خطوة بعد خطوة', 'One step at a time')}</h2></div>
      {positions[domain] && <small>{tr('جزيرتك الآن', 'Your island now')} {positions[domain].currentLevel}</small>}
    </div>
    {!placing && <button type="button" className="btn outline" onClick={() => setPlacing(true)}>{tr('لنكتشف جزيرتي', 'Let’s find my island')}</button>}
    {placing && <DomainPlacement tr={tr} lang={lang} domain={domain} onDone={() => { setPlacing(false); setLevels(null); load(); }}/>}
    <ol className="level-path-list">
      {levels.map(l => {
        const state = l.nodeState || 'locked';
        const isOpen = open === l.id;
        return <li key={l.id} className="level-section">
          <button type="button" className="path-node" data-level={l.level} data-state={state}
            disabled={state === 'locked'} aria-expanded={isOpen} aria-controls={'level-panel-' + l.id}
            onClick={() => setOpen(isOpen ? null : l.id)}>
            <span className={'node-icon ' + (state === 'complete' ? 'complete' : '')} aria-hidden="true">
              {state === 'locked' ? <LockKeyhole size={18}/> : state === 'complete' ? <Check size={20}/> : state === 'in_progress' ? <span aria-hidden="true">●</span> : String(l.level).padStart(2, '0')}            </span>
            <span><small>{tr('المستوى', 'LEVEL')} {l.level} · {word(STATE_COPY, state, tr)}{state === 'locked' ? ' · ' + tr('أكمل المستوى السابق', 'finish the level before') : ''}</small>
              <strong>{lang === 'ar' ? l.titleAr : l.titleEn}</strong>
              <em className="level-path-skills">{(l.skills || []).map(s => word(SKILL_COPY, s.state, tr)).join(' · ')}</em>
            </span>
          </button>
          {isOpen && <div className="level-path-panel" id={'level-panel-' + l.id} data-testid="level-content">
            <h3>{lang === 'ar' ? l.titleAr : l.titleEn}</h3>
            <p>{tr('المستوى', 'Level')} {l.level}</p>
            <ul>{(l.skills || []).map(s => <li key={s.id} data-skill={s.id}>{(lang === 'ar' ? s.nameAr : s.nameEn) || s.id}: {word(SKILL_COPY, s.state, tr)}</li>)}</ul>
            <CatalogLevelList domain={l.domain} level={l.level} tr={tr} lang={lang}/>
          </div>}
        </li>;
      })}
    </ol>
  </section>;
}
