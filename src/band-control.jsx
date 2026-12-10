// Guardian control for the experience band override (T001, P-01). Shown only when the
// EXPERIENCE_BANDS flag is on. Moves the child's experience one band up or down; never changes age or progress.
import React, {useEffect, useRef, useState} from 'react';
import {api} from './api';
import {PRESENTATION} from './presentation.js';

const NAMES = {
  explorer: ['المستكشف', 'Explorer'],
  maker: ['الصانع', 'Maker'],
  inventor: ['المخترع', 'Inventor'],
  pioneer: ['الرائد', 'Pioneer'],
};

export function useBandsEnabled() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    api('/config').then(c => { if (alive) setOn(!!c.experienceBands); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return on;
}

let recentSave = null;

export function BandOverrideControl({tr, child, onSaved}) {
  const current = Number.isInteger(child.band_override) ? child.band_override : 0;
  const [value, setValue] = useState(current);
  // The guardian page reloads after a save and remounts this form, so the confirmation is remembered briefly.
  const [state, setState] = useState(recentSave && recentSave.id === child.id && Date.now() - recentSave.at < 10000 ? 'saved' : 'idle');
  const lastChild = useRef(child.id);
  useEffect(() => {
    if (lastChild.current !== child.id) { lastChild.current = child.id; setState('idle'); }
  }, [child.id]);
  useEffect(() => { setValue(current); }, [current]);
  const band = child.experience_band && NAMES[child.experience_band] ? child.experience_band : null;
  async function save(e) {
    e.preventDefault();
    setState('saving');
    try {
      await api('/guardians/learners/' + child.id + '/band-override', {method: 'PUT', body: {override: value}});
      recentSave = {id: child.id, at: Date.now()};
      setState('saved');
      if (onSaved) await onSaved();
    } catch {
      setState('error');
    }
  }
  const options = [[-1, tr('خطوة أبسط', 'One step simpler')], [0, tr('حسب العمر', 'Match age')], [1, tr('خطوة أكثر تقدمًا', 'One step more advanced')]];
  return (
    <form className="guardian-controls" onSubmit={save} data-testid="band-override">
      <h3>{tr('مستوى تجربة الطفل', 'Experience level')}</h3>
      <p>{tr('تُضبط التجربة تلقائيًا حسب عمر الطفل. إن بدت سهلة أو صعبة، حرّكها خطوة واحدة. هذا يغيّر شكل الشاشة وعدد الاختيارات فقط، ولا يغيّر التقدم المسجل.', 'The experience is set from your child\u2019s age. If it feels too easy or too hard, move it one step. This changes how the screen looks and how many choices appear. It does not change recorded progress.')}</p>
      {band && <p><strong>{tr('الحالي', 'Now')}: {tr(NAMES[band][0], NAMES[band][1])}</strong> · {tr('عدد الاختيارات حتى', 'Up to')} {PRESENTATION[band].maxChoices} {tr('اختيارات', 'choices')}</p>}
      <fieldset>
        <legend>{tr('تعديل مستوى التجربة', 'Experience level adjustment')}</legend>
        {options.map(([v, label]) => (
          <label key={v}><input type="radio" name={'band-' + child.id} value={v} checked={value === v} onChange={() => setValue(v)} />{label}</label>
        ))}
      </fieldset>
      <button className="btn primary" disabled={state === 'saving' || value === current}>{tr('احفظ المستوى', 'Save level')}</button>
      <span className="form-success" role="status">{state === 'saved' ? tr('حُفظ المستوى.', 'Level saved.') : ''}</span>
      {state === 'error' && <span className="form-error" role="alert">{tr('تعذّر الحفظ. حاول مرة أخرى.', 'Could not save. Please try again.')}</span>}
    </form>
  );
}
