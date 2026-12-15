// T013 (P-33): the 24-level path inside each world screen. Built from /api/curriculum/levels.
// A locked node is disabled. Earlier levels stay open for review. Nothing starts automatically.
import React, {useEffect, useState} from 'react';
import {api} from './api.js';
import {Check, LockKeyhole, Play} from 'lucide-react';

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
  NEEDS_REVIEW: ['راجع', 'Needs review'],
};
const word = (map, key, tr) => (map[key] ? tr(map[key][0], map[key][1]) : key);

export function LevelPath({tr, lang, worldId, enabled}) {
  const [levels, setLevels] = useState(null);
  const [positions, setPositions] = useState({});
  const [open, setOpen] = useState(null);
  const [error, setError] = useState(null);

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
      {positions[domain] && <small>{tr('مستواك', 'Your level')} {positions[domain].currentLevel}</small>}
    </div>
    <ol className="level-path-list">
      {levels.map(l => {
        const state = l.nodeState || 'available';
        const isOpen = open === l.id;
        return <li key={l.id} className="level-section">
          <button type="button" className="path-node" data-level={l.level} data-state={state}
            disabled={state === 'locked'} aria-expanded={isOpen} aria-controls={'level-panel-' + l.id}
            onClick={() => setOpen(isOpen ? null : l.id)}>
            <span className={'node-icon ' + (state === 'complete' ? 'complete' : '')} aria-hidden="true">
              {state === 'locked' ? <LockKeyhole size={18}/> : state === 'complete' ? <Check size={20}/> : state === 'in_progress' ? <Play size={18}/> : String(l.level).padStart(2, '0')}
            </span>
            <span><small>{tr('المستوى', 'LEVEL')} {l.level} · {word(STATE_COPY, state, tr)}</small>
              <strong>{lang === 'ar' ? l.titleAr : l.titleEn}</strong>
              <em className="level-path-skills">{(l.skills || []).map(s => word(SKILL_COPY, s.state, tr)).join(' · ')}</em>
            </span>
          </button>
          {isOpen && <div className="level-path-panel" id={'level-panel-' + l.id} data-testid="level-content">
            <h3>{lang === 'ar' ? l.titleAr : l.titleEn}</h3>
            <p>{tr('الفئة', 'Band')} {l.band} · {tr('المستوى', 'Level')} {l.level}</p>
            <ul>{(l.skills || []).map(s => <li key={s.id} data-skill={s.id}>{s.id}: {word(SKILL_COPY, s.state, tr)}</li>)}</ul>
          </div>}
        </li>;
      })}
    </ol>
  </section>;
}
