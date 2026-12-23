import React, {useEffect, useRef, useState} from 'react';
import {Character, lookForAge} from './Companion.jsx';

// VP-6 (owner decision D37): "companions look 6 to 15, the child chooses with a slider". The child moves it; the page shows the friend at once;
// the choice is saved a moment after the child stops. A whole number from 6 to 15, nothing typed.
export function LookSlider({tr, person, value, onSave}) {
  const [age, setAge] = useState(value);
  const timer = useRef(0);
  useEffect(() => setAge(value), [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = e => {
    const next = Number(e.target.value);
    setAge(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onSave(next), 500);
  };
  return <div className="look-slider" data-testid="look-slider">
    <Character person={person} size="lg" look={lookForAge(age)} mood="happy"/>
    <label>
      <span>{tr('كم يبدو عمر رفيقك؟', 'How old does your friend look?')}</span>
      <input type="range" min="6" max="15" step="1" value={age} onChange={change} aria-valuetext={tr(`${age} سنة`, `${age} years`)}/>
    </label>
    <output className="look-age"><bdi dir="ltr">{age}</bdi> {tr('سنة', 'years')}</output>
  </div>;
}
