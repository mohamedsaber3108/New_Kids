import React from 'react';

// VP-4: one illustrated icon per world, in the world's own colour. Drawn as SVG (no text characters), 48 x 48, white shapes with a warm yellow accent.
// The ids are the seven curriculum worlds (ai, code, eng, ent, ct, math, life) and the older world ids (english, coding, thinking, creativity).
const ALIAS = {english: 'eng', coding: 'code', thinking: 'ct', creativity: 'art', entrepreneurship: 'ent'};
const Y = 'var(--wi-accent)';
const W = 'var(--wi-fg)';
const PINK = 'var(--wi-pink)';

const ART = {
  ai: <>
    <rect x="9" y="16" width="30" height="22" rx="7" fill={W}/>
    <circle cx="19" cy="26" r="3.6" fill="var(--wi-bg)"/><circle cx="29" cy="26" r="3.6" fill="var(--wi-bg)"/>
    <path d="M20 33.2h8" stroke="var(--wi-bg)" strokeWidth="2.6" strokeLinecap="round"/>
    <path d="M24 16v-5" stroke={W} strokeWidth="2.6" strokeLinecap="round"/><circle cx="24" cy="9" r="3.2" fill={Y}/>
    <rect x="4" y="23" width="4" height="9" rx="2" fill={W}/><rect x="40" y="23" width="4" height="9" rx="2" fill={W}/>
  </>,
  code: <>
    <path d="M19 10c-5 0-5 3-5 7v3c0 2.4-2.4 4-5 4 2.600 0 5 1.600 5 4v3c0 4 0 7 5 7" fill="none" stroke={W} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M29 10c5 0 5 3 5 7v3c0 2.400 2.400 4 5 4-2.600 0-5 1.600-5 4v3c0 4 0 7-5 7" fill="none" stroke={W} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="24" cy="24" r="3.4" fill={Y}/>
  </>,
  eng: <>
    <path d="M13 9h22a6 6 0 0 1 6 6v13a6 6 0 0 1-6 6H25l-8 7v-7h-4a6 6 0 0 1-6-6V15a6 6 0 0 1 6-6z" fill={W}/>
    <path d="M17.500 28l6.500-13 6.500 13M20 23.500h8" fill="none" stroke="var(--wi-bg)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="38" cy="10" r="3" fill={Y}/>
  </>,
  ent: <>
    <circle cx="24" cy="20" r="11" fill={W}/>
    <rect x="18.500" y="30" width="11" height="6" rx="2.400" fill={W}/><rect x="20" y="38" width="8" height="3.600" rx="1.800" fill={W}/>
    <path d="M20 22l4-5 4 5" fill="none" stroke="var(--wi-bg)" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M24 4v3M8 12l2.200 2.200M40 12l-2.200 2.200" stroke={Y} strokeWidth="3" strokeLinecap="round"/>
  </>,
  ct: <>
    <circle cx="21" cy="21" r="11" fill="none" stroke={W} strokeWidth="4.400"/>
    <path d="M29.500 29.500L40 40" stroke={W} strokeWidth="5" strokeLinecap="round"/>
    <path d="M21 14.500l1.800 4 4 1.800-4 1.800-1.800 4-1.800-4-4-1.800 4-1.800z" fill={Y}/>
  </>,
  math: <>
    <rect x="6" y="6" width="16" height="16" rx="5" fill={W}/><rect x="26" y="6" width="16" height="16" rx="5" fill={W}/>
    <rect x="6" y="26" width="16" height="16" rx="5" fill={W}/><rect x="26" y="26" width="16" height="16" rx="5" fill={Y}/>
    <path d="M14 10.500v7M10.500 14h7" stroke="var(--wi-bg)" strokeWidth="2.600" strokeLinecap="round"/>
    <path d="M30.500 14h7" stroke="var(--wi-bg)" strokeWidth="2.600" strokeLinecap="round"/>
    <path d="M10.500 30.500l7 7M17.500 30.500l-7 7" stroke="var(--wi-bg)" strokeWidth="2.600" strokeLinecap="round"/>
    <path d="M30.500 32h7M30.500 36.500h7" stroke="var(--wi-bg)" strokeWidth="2.600" strokeLinecap="round"/>
  </>,
  life: <>
    <path d="M24 41S8 31 8 20.500A8.500 8.500 0 0 1 24 16a8.500 8.500 0 0 1 16 4.500C40 31 24 41 24 41z" fill={W}/>
    <circle cx="38" cy="9" r="5" fill={Y}/><path d="M38 1.500v2M38 14.500v2M30.500 9h2M43.500 9h2" stroke={Y} strokeWidth="2.200" strokeLinecap="round"/>
  </>,
  art: <>
    <path d="M24 6C13 6 6 14 6 23c0 9 7 17 15 17 3 0 4-2 3-4-1-3 1-5 4-5h6c5 0 8-3 8-8C42 13 34 6 24 6z" fill={W}/>
    <circle cx="16" cy="22" r="3" fill={Y}/><circle cx="24" cy="15" r="3" fill="var(--wi-bg)"/><circle cx="33" cy="20" r="3" fill={PINK}/>
  </>,
};

export function WorldIcon({id, size = 48, className = ''}) {
  const key = ART[id] ? id : ART[ALIAS[id]] ? ALIAS[id] : 'life';
  return <span className={('world-icon ' + className).trim()} data-world={key} style={{width: size, height: size}} aria-hidden="true">
    <svg width={size} height={size} viewBox="0 0 48 48" focusable="false">{ART[key]}</svg>
  </span>;
}
