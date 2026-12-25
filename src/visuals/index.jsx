// VP-22 (step 10): eight small pictures drawn from data. No text inside a picture except numbers; the description is the accessible name.
import React from 'react';
import './visuals.css';

const range = n => Array.from({length: n}, (_, i) => i);
const xs = (n, w = 320) => range(n).map(i => (w / n) * (i + 0.5));
const dots = n => range(n).map(i => [(i % 4) * 13 - Math.min(n - 1, 3) * 6.5, Math.floor(i / 4) * 13 - Math.floor((n - 1) / 4) * 6.5]);

function NumberLine({min, max, step, marks}) {
  const n = Math.round((max - min) / step), at = v => 20 + (v - min) / (max - min) * 280, every = n > 10 ? 2 : 1;
  return <g><line x1="12" y1="50" x2="308" y2="50" className="vz-line"/>
    {range(n + 1).map(i => { const v = +(min + i * step).toFixed(4); return <g key={i}><line x1={at(v)} x2={at(v)} y1="43" y2="57" className="vz-line"/>{i % every === 0 && <text x={at(v)} y="78" className="vz-num">{v}</text>}</g>; })}
    {marks.map((m, i) => <path key={i} d={`M${at(m)} 40l-8-14h16z`} className="vz-a"/>)}</g>;
}
function Bars({parts, filled, bars}) {
  if (bars) { const top = Math.max(...bars); return <g><line x1="30" y1="92" x2="290" y2="92" className="vz-line"/>{xs(bars.length, 260).map((x, i) => { const h = bars[i] / top * 62; return <g key={i}><rect x={x + 30 - 14} y={92 - h} width="28" height={h} rx="4" className={i % 2 ? 'vz-b' : 'vz-a'}/><text x={x + 30} y={84 - h} className="vz-num">{bars[i]}</text></g>; })}</g>; }
  const w = 280 / parts;
  return <g>{range(parts).map(i => <rect key={i} x={20 + i * w} y="28" width={w} height="44" className={i < filled ? 'vz-a vz-edge' : 'vz-empty'}/>)}</g>;
}
const Groups = ({groups}) => <g>{xs(groups.length).map((x, i) => <g key={i}><circle cx={x} cy="50" r={Math.min(36, 150 / groups.length)} className="vz-empty"/>{dots(groups[i]).map(([dx, dy], j) => <circle key={j} cx={x + dx} cy={50 + dy} r="5" className={i % 2 ? 'vz-b' : 'vz-a'}/>)}</g>)}</g>;
const poly = (n, r, turn = -90) => range(n).map(i => { const a = (turn + 360 / n * i) * Math.PI / 180; return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`; }).join(' ');
const SHAPE = {circle: <circle r="26"/>, square: <rect x="-24" y="-24" width="48" height="48"/>, rectangle: <rect x="-24" y="-15" width="48" height="30"/>, triangle: <polygon points={poly(3, 29)}/>, pentagon: <polygon points={poly(5, 28)}/>, hexagon: <polygon points={poly(6, 28)}/>};
const Shapes = ({shapes}) => <g>{xs(shapes.length).map((x, i) => <g key={i} transform={`translate(${x} 50)`} className={i % 2 ? 'vz-b' : 'vz-a'}>{SHAPE[shapes[i]]}</g>)}</g>;
// Steps run in the direction of reading: the whole group is mirrored in Arabic and the numbers are turned back.
function Flow({steps, now, loop, rtl}) {
  const x = xs(steps), w = Math.min(44, 240 / steps);
  return <g transform={rtl ? 'translate(320 0) scale(-1 1)' : undefined}>
    {x.map((c, i) => <g key={i}><rect x={c - w / 2} y={50 - w / 2} width={w} height={w} rx="9" className={now === i + 1 ? 'vz-a' : 'vz-empty'}/><text transform={`translate(${c} 55)${rtl ? ' scale(-1 1)' : ''}`} className={'vz-num' + (now === i + 1 ? ' vz-on' : '')}>{i + 1}</text>
      {i < steps - 1 && <path d={`M${c + w / 2 + 3} 50H${x[i + 1] - w / 2 - 5}m-5-5l5 5-5 5`} className="vz-line"/>}</g>)}
    {loop && <path d={`M${x[steps - 1]} ${50 + w / 2 + 3}V90H${x[0]}V${50 + w / 2 + 6}m-5 5l5-5 5 5`} className="vz-line"/>}</g>;
}
function Balance({left, right}) {
  const tilt = Math.max(-10, Math.min(10, (right - left) * 3)), side = (n, x) => <g transform={`translate(${x} ${50 + (x < 160 ? -tilt : tilt)})`}><path d="M-44 0h88l-12 12h-64z" className="vz-empty"/>{range(n).map(i => <rect key={i} x={(i % 6) * 13 - Math.min(n, 6) * 6.5} y={-13 - Math.floor(i / 6) * 13} width="11" height="11" rx="2" className={x < 160 ? 'vz-a' : 'vz-b'}/>)}</g>;
  return <g><path d="M160 58v34M136 92h48" className="vz-line"/><line x1="80" y1={62 - tilt} x2="240" y2={62 + tilt} className="vz-line"/>{side(left, 80)}{side(right, 240)}</g>;
}
function ClueTable({rows}) {
  const c = 30, w = rows[0].length * c, h = Math.min(24, 92 / rows.length), x0 = 160 - w / 2, y0 = 50 - rows.length * h / 2;
  return <g>{rows.map((r, i) => r.map((v, j) => <g key={i + '-' + j} transform={`translate(${x0 + j * c} ${y0 + i * h})`}><rect width={c} height={h} className="vz-empty"/>
    {v === true && <path d={`M9 ${h / 2}l4 5 8-10`} className="vz-line vz-yes"/>}{v === false && <path d={`M10 ${h / 2 - 5}l10 10m0-10l-10 10`} className="vz-line"/>}{v === null && <circle cx={c / 2} cy={h / 2} r="2.5" className="vz-dot"/>}</g>))}</g>;
}
// Every object stands on y = 0 and is about 60 high and 48 wide.
const OBJECT = {
  child: <><circle cy="-46" r="12" className="vz-skin"/><path d="M-12-49a12 12 0 0 1 24 0q-12-7-24 0z" className="vz-dark"/><path d="M-13 0v-22q0-10 13-10t13 10V0z" className="vz-a"/><circle cx="-4" cy="-45" r="1.5" className="vz-dark"/><circle cx="4" cy="-45" r="1.5" className="vz-dark"/></>,
  tree: <><rect x="-4" y="-22" width="8" height="22" className="vz-wood"/><circle cy="-40" r="20" className="vz-leaf"/></>,
  house: <><rect x="-22" y="-32" width="44" height="32" className="vz-sun"/><path d="M-28-32L0-58l28 26z" className="vz-b"/><rect x="-6" y="-18" width="12" height="18" className="vz-dark"/></>,
  box: <><rect x="-22" y="-30" width="44" height="30" rx="2" className="vz-wood"/><path d="M-22-20h44M0-30v30" className="vz-line"/></>,
  book: <><path d="M0-6q-12-7-24-3v-28q12-4 24 3 12-7 24-3v28q-12-4-24 3z" className="vz-paper"/><path d="M0-34v28M-18-28q6-1 12 1M6-27q6-2 12-1M-18-20q6-1 12 1M6-19q6-2 12-1" className="vz-line"/></>,
  cup: <><path d="M-16-32h32l-4 32h-24z" className="vz-b"/><path d="M15-26q12 0 8 10-2 6-10 5" className="vz-line"/></>,
  ball: <><circle cy="-18" r="18" className="vz-sun"/><path d="M-18-18h36M0-36q-10 18 0 36M0-36q10 18 0 36" className="vz-line"/></>,
  robot: <><path d="M0-58v8" className="vz-line"/><circle cy="-59" r="3" className="vz-b"/><rect x="-15" y="-51" width="30" height="22" rx="5" className="vz-metal"/><circle cx="-6" cy="-41" r="3" className="vz-dark"/><circle cx="6" cy="-41" r="3" className="vz-dark"/><rect x="-18" y="-27" width="36" height="21" rx="4" className="vz-a"/><path d="M-9-6v6M9-6v6" className="vz-line"/></>,
  cat: <><path d="M-14 0q-4-24 14-24t14 24z" className="vz-wood"/><path d="M-13-46l4 7h18l4-7v16q0 10-13 10t-13-10z" className="vz-wood"/><circle cx="-5" cy="-31" r="1.7" className="vz-dark"/><circle cx="5" cy="-31" r="1.7" className="vz-dark"/><path d="M13-3q12-2 9-15" className="vz-line"/></>,
  bus: <><rect x="-28" y="-40" width="56" height="32" rx="6" className="vz-sun"/><path d="M-22-34h12v11h-12zM-6-34H6v11H-6zM10-34h12v11H10z" className="vz-paper"/><circle cx="-15" cy="-7" r="7" className="vz-dark"/><circle cx="15" cy="-7" r="7" className="vz-dark"/></>,
};
const Scene = ({objects}) => <g><line x1="8" y1="88" x2="312" y2="88" className="vz-line"/>{xs(objects.length).map((x, i) => <g key={i} transform={`translate(${x} 88)`}>{OBJECT[objects[i]]}</g>)}</g>;

const DRAW = {number_line: NumberLine, bars: Bars, groups: Groups, shape: Shapes, flow: Flow, balance: Balance, clue_table: ClueTable, scene: Scene};

export function Visual({visual, lang}) {
  const Draw = DRAW[visual?.type];
  if (!Draw) return null; // a mission from a newer build: the question still works
  return <svg className="visual" viewBox="0 0 320 100" role="img" data-visual={visual.type} aria-label={lang === 'ar' ? visual.alt.ar : visual.alt.en}><Draw {...visual.data} rtl={lang === 'ar'}/></svg>;
}
