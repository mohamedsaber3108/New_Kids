import React, {createContext, useContext, useEffect, useState} from 'react';

// VP-6: the companions as drawn 2D characters (SVG). One body, a small accessory for each companion, four moods
// (idle, happy, thinking, encouraging) and three looks by age, so a child of 6 sees a rounder, bigger-eyed friend
// and a child of 15 sees a calmer, slimmer one. The drawing has no text, so it stays decorative (aria-hidden):
// the name and the words next to it carry the meaning. The blink is a timer that toggles one attribute for a moment,
// never a looping animation, and it is off for reduced motion.

export const MOODS = ['idle', 'happy', 'thinking', 'encouraging'];
export const LOOKS = ['young', 'mid', 'older'];

/** Age band (A 7-8, B 9-10, C 11-12, D 13-15) or an age text such as "10-12" or "7" gives the look. */
export function lookForAge(value) {
  if (!value) return 'mid';
  const text = String(value).trim();
  const band = {A: 'young', B: 'mid', C: 'mid', D: 'older'}[text.toUpperCase()];
  if (band) return band;
  const age = parseInt(text, 10);
  if (!Number.isFinite(age)) return 'mid';
  if (age <= 8) return 'young';
  if (age <= 12) return 'mid';
  return 'older';
}

const LookContext = createContext('mid');
export const CompanionLook = ({look, children}) => <LookContext.Provider value={look}>{children}</LookContext.Provider>;

const LOOK = {
  young: {eye: 9.5, eyeY: 62, apart: 17, sx: 1, sy: 1, cheek: 1, brow: false},
  mid: {eye: 8, eyeY: 62, apart: 17, sx: .96, sy: 1.02, cheek: .8, brow: false},
  older: {eye: 6.5, eyeY: 63, apart: 17, sx: .9, sy: 1.05, cheek: .55, brow: true},
};

// the accessory each companion wears, so the six first friends and the six helpers are told apart at a glance
const KIND = {azouz: 'ears', luma: 'long', codey: 'antenna', nova: 'star', mira: 'curl', adam: 'cap', zein: 'cap', rami: 'goggles', faris: 'crest', tala: 'bow', byte: 'antenna', nour: 'sprout', rex: 'crest', zara: 'bow', atlas: 'phones'};

// a cap and goggles are worn in front of the head; everything else grows from behind it
const WORN = ['cap', 'goggles', 'bow', 'phones'];

function Accessory({kind}) {
  switch (kind) {
    case 'long':
      return <g className="cf-acc"><ellipse cx="38" cy="14" rx="9" ry="22" transform="rotate(-10 38 14)"/><ellipse cx="82" cy="14" rx="9" ry="22" transform="rotate(10 82 14)"/><ellipse className="cf-inner" cx="38" cy="15" rx="4" ry="14" transform="rotate(-10 38 15)"/><ellipse className="cf-inner" cx="82" cy="15" rx="4" ry="14" transform="rotate(10 82 15)"/></g>;
    case 'antenna':
      return <g className="cf-acc"><path className="cf-line" d="M60 20V6"/><circle cx="60" cy="6" r="6" className="cf-spark"/></g>;
    case 'star':
      return <g className="cf-acc"><path className="cf-spark" d="M60 -2l4.2 9.6 10.3 1-7.8 6.8 2.3 10.1L60 19.6l-9 5.9 2.3-10.1-7.8-6.8 10.3-1z"/></g>;
    case 'curl':
      return <g className="cf-acc"><path className="cf-line" d="M70 22c8-14 22-10 18 0s-12 6-9 0"/><circle cx="88" cy="12" r="4" className="cf-spark"/></g>;
    case 'cap':
      return <g className="cf-acc"><path d="M24 40c4-22 22-30 36-30s32 8 36 30z"/><path className="cf-brim" d="M20 40h80a3 3 0 0 1 0 6H20a3 3 0 0 1 0-6z"/></g>;
    case 'goggles':
      return <g className="cf-acc"><rect x="26" y="28" width="68" height="12" rx="6"/><circle className="cf-glass" cx="44" cy="34" r="9"/><circle className="cf-glass" cx="76" cy="34" r="9"/></g>;
    case 'sprout':
      return <g className="cf-acc"><path className="cf-line" d="M60 20c0-8 0-12-2-16"/><path className="cf-leaf" d="M58 6c-10-8-20-2-20 4 8 2 16 0 20-4z"/><path className="cf-leaf" d="M60 10c8-8 20-4 20 2-8 4-16 2-20-2z"/></g>;
    case 'bow':
      return <g className="cf-acc"><path d="M82 24l-14-8v16z"/><path d="M82 24l14-8v16z"/><circle cx="82" cy="24" r="4.5" className="cf-spark"/></g>;
    case 'crest':
      return <g className="cf-acc"><path d="M42 24l6-18 6 14 6-20 6 20 6-14 6 18z"/></g>;
    case 'phones':
      return <g className="cf-acc"><path className="cf-line" d="M22 66C22 22 98 22 98 66"/><rect x="12" y="56" width="14" height="26" rx="6"/><rect x="94" y="56" width="14" height="26" rx="6"/></g>;
    default:
      return <g className="cf-acc"><circle cx="30" cy="26" r="13"/><circle cx="90" cy="26" r="13"/><circle className="cf-inner" cx="30" cy="26" r="6"/><circle className="cf-inner" cx="90" cy="26" r="6"/></g>;
  }
}

function Eyes({look, mood, blink}) {
  const {eye, eyeY, apart} = look;
  const dx = mood === 'thinking' ? 2.6 : 0;
  const dy = mood === 'thinking' ? -2.4 : 0;
  const closed = mood === 'happy';
  const one = x => closed
    ? <path key={x} className="cf-closed" d={`M${x - eye} ${eyeY + 2}q${eye} -${eye * 1.5} ${eye * 2} 0`}/>
    : <g key={x}><ellipse className="cf-white" cx={x} cy={eyeY} rx={eye} ry={eye * 1.12}/><circle className="cf-pupil" cx={x + dx} cy={eyeY + dy + 1} r={eye * .58}/><circle className="cf-shine" cx={x + dx + eye * .22} cy={eyeY + dy - eye * .12} r={eye * .2}/></g>;
  return <g className="cf-eyes" data-blink={blink ? 'true' : 'false'}>{one(60 - apart)}{one(60 + apart)}</g>;
}

function Face({look, mood}) {
  const brows = look.brow || mood === 'thinking' || mood === 'encouraging';
  const lift = mood === 'encouraging' ? -3 : 0;
  return <g>
    {brows && <g className="cf-brows"><path d={mood === 'thinking' ? 'M36 48q8 -6 16 -2' : `M36 ${50 + lift}q8 -4 16 0`}/><path d={mood === 'thinking' ? 'M68 46q8 -6 16 0' : `M68 ${50 + lift}q8 -4 16 0`}/></g>}
    {mood === 'happy' && <path className="cf-mouth-open" d="M46 80q14 20 28 0z"/>}
    {mood === 'thinking' && <path className="cf-mouth" d="M52 88q8 -3 16 1"/>}
    {(mood === 'idle' || mood === 'encouraging') && <path className="cf-mouth" d={mood === 'encouraging' ? 'M46 82q14 14 28 0' : 'M49 84q11 9 22 0'}/>}
  </g>;
}

function Extras({mood}) {
  if (mood === 'happy') return <g className="cf-pop"><path className="cf-spark" d="M96 38l2.2 5 5 2.2-5 2.2-2.2 5-2.2-5-5-2.2 5-2.2z"/><path className="cf-spark" d="M18 50l1.6 3.6 3.6 1.6-3.6 1.6-1.6 3.6-1.6-3.6-3.6-1.6 3.6-1.6z"/></g>;
  if (mood === 'thinking') return <g className="cf-pop cf-dots"><circle cx="96" cy="46" r="2.4"/><circle cx="104" cy="34" r="3.4"/><circle cx="112" cy="18" r="5"/></g>;
  if (mood === 'encouraging') return <g className="cf-pop"><path className="cf-arm" d="M92 100c10-2 16-10 16-22"/><g className="cf-hand"><rect x="100" y="56" width="16" height="22" rx="6"/><path d="M104 56v-10a5 5 0 0 1 10 0v10z"/></g></g>;
  return null;
}

function useBlink(live) {
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (!live || typeof window === 'undefined') return undefined;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let wait = 0, shut = 0;
    const plan = () => {
      wait = setTimeout(() => { setBlink(true); shut = setTimeout(() => { setBlink(false); plan(); }, 140); }, 2600 + Math.random() * 3200);
    };
    plan();
    return () => { clearTimeout(wait); clearTimeout(shut); setBlink(false); };
  }, [live]);
  return blink;
}

/** A companion. `mood` is idle, happy, thinking or encouraging. `look` is young, mid or older (default: from the page). `live` turns on the blink. */
export function Character({person, size = 'md', mood = 'idle', look, live = false}) {
  const fromPage = useContext(LookContext);
  const key = LOOKS.includes(look) ? look : fromPage;
  const L = LOOK[key] || LOOK.mid;
  const m = MOODS.includes(mood) ? mood : 'idle';
  const blink = useBlink(live && m !== 'happy');
  const kind = KIND[person?.id] || 'ears';
  return <svg className={'character companion-figure ' + size} viewBox="0 0 120 130" style={{'--character': person?.color || 'var(--usam-brand-green)'}} data-companion={person?.id} data-mood={m} data-look={key} aria-hidden="true" focusable="false">
    <ellipse className="cf-shadow" cx="60" cy="124" rx="34" ry="5"/>
    <g transform={`translate(60 0) scale(${L.sx} ${L.sy}) translate(-60 ${L.sy > 1 ? -3 : 0})`}>
      {!WORN.includes(kind) && <Accessory kind={kind}/>}
      <path className="cf-body" d="M60 18C92 18 106 44 104 76 102 108 84 122 60 122 36 122 18 108 16 76 14 44 28 18 60 18z"/>
      <ellipse className="cf-belly" cx="60" cy="92" rx="26" ry="22"/>
      {WORN.includes(kind) && <Accessory kind={kind}/>}
      <Eyes look={L} mood={m} blink={blink}/>
      <g className="cf-cheeks" style={{opacity: L.cheek}}><ellipse cx="34" cy="78" rx="7" ry="4.5"/><ellipse cx="86" cy="78" rx="7" ry="4.5"/></g>
      <Face look={L} mood={m}/>
      <Extras mood={m}/>
    </g>
  </svg>;
}
