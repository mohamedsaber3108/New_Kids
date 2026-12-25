// VP-22 (step 08): sorting, matching, ordering and building with a finger, a mouse or the keyboard. No dropdown lists.
// The answers keep the shapes the server already knows: {bins}, {pairs}, {order}, {slots}.
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {ArrowDown, ArrowUp, GripVertical} from 'lucide-react';

const textOf = (x, lang) => (x?.text ? (lang === 'ar' ? x.text.ar : x.text.en) : x?.label) || x?.id || '';
const START = 8; // pixels before a press becomes a drag, so a tap stays a tap

/** Pointer dragging. A mouse drags the whole card; a finger drags the grip, so the page still scrolls. `onDrop(id, dropKey)`. */
function useDrag(onDrop) {
  const [drag, setDrag] = useState(null); // {id, x, y, over}
  const live = useRef(null), justDragged = useRef(false), stop = useRef(null);
  useEffect(() => () => stop.current?.(), []);
  const down = id => e => {
    if (e.button > 0 || (e.pointerType !== 'mouse' && !e.target.closest('[data-grip]'))) return;
    const x0 = e.clientX, y0 = e.clientY;
    const under = ev => document.elementsFromPoint(ev.clientX, ev.clientY).find(n => n.closest('[data-drop]') && !n.closest('[data-dragging=true]'))?.closest('[data-drop]')?.dataset.drop ?? null;
    const move = ev => {
      if (!live.current && Math.hypot(ev.clientX - x0, ev.clientY - y0) < START) return;
      ev.preventDefault();
      live.current = {id, x: ev.clientX - x0, y: ev.clientY - y0, over: under(ev)};
      setDrag(live.current);
    };
    const end = ev => {
      stop.current?.();
      const was = live.current; live.current = null; setDrag(null);
      if (!was) return;
      justDragged.current = true; setTimeout(() => { justDragged.current = false; }, 0); // the click after a drag is not a tap
      if (ev.type === 'pointerup' && was.over !== null) onDrop(id, was.over);
    };
    stop.current = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); stop.current = null; };
    window.addEventListener('pointermove', move, {passive: false}); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  };
  const props = id => ({onPointerDown: down(id), 'data-dragging': drag?.id === id || undefined, style: drag?.id === id ? {transform: `translate(${drag.x}px, ${drag.y}px)`} : undefined});
  return {props, over: drag?.over ?? null, tapped: fn => () => { if (!justDragged.current) fn(); }};
}

const Grip = () => <span className="mv3-grip" data-grip aria-hidden="true"><GripVertical size={20}/></span>;

export function Sort({p, value, respond, lang, tr, say}) {
  const [picked, setPicked] = useState(null);
  const [moved, setMoved] = useState('');
  const root = useRef(null), placed = useRef(false);
  // after a card is placed the focus goes to the next one, in the same moment, so fast keys are never lost
  useLayoutEffect(() => { if (placed.current) { placed.current = false; root.current?.querySelector('.mv3-tray .mv3-card')?.focus(); } });
  const home = {};
  for (const [t, ids] of Object.entries(value?.bins || {})) for (const id of ids) home[id] = t;
  const put = (id, target) => {
    const bins = {};
    for (const t of p.targets) bins[t.id] = p.items.filter(i => (i.id === id ? target : home[i.id]) === t.id).map(i => i.id);
    setPicked(null);
    const t = p.targets.find(x => x.id === target);
    setMoved(t ? `${textOf(p.items.find(i => i.id === id), lang)}: ${textOf(t, lang)}` : tr('رجعت البطاقة', 'The card is back'));
    respond(Object.values(bins).some(x => x.length) ? {bins} : null);
    placed.current = true;
  };
  const drag = useDrag((id, target) => put(id, target === 'tray' ? null : target));
  const card = item => <button type="button" key={item.id} className="mv3-card" aria-pressed={picked === item.id} {...drag.props(item.id)}
    onClick={drag.tapped(() => { setPicked(picked === item.id ? null : item.id); say(textOf(item, lang)); if (picked !== item.id) root.current?.querySelector('.mv3-bins')?.scrollIntoView({block: 'nearest'}); })}><Grip/><span>{textOf(item, lang)}</span></button>;
  const left = p.items.filter(i => !home[i.id]);
  const arrows = e => {
    const all = [...root.current.querySelectorAll('.mv3-drop')], at = all.indexOf(e.currentTarget);
    const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key];
    if (step) { e.preventDefault(); all[(at + step + all.length) % all.length].focus(); }
  };
  return <div className="mv3-sort" ref={root}>
    <p className="mv3-how">{picked ? tr('اختر الصندوق المناسب.', 'Now choose its box.') : tr('اختر بطاقة، ثم اختر صندوقها.', 'Choose a card, then its box.')}</p>
    <p role="status" className="visually-hidden">{moved}</p>
    <div className="mv3-tray" data-drop="tray" data-over={drag.over === 'tray' || undefined}>{left.map(card)}</div>
    <div className="mv3-bins">{p.targets.map(t => <div key={t.id} className="mv3-bin" data-drop={t.id} data-over={drag.over === t.id || undefined}>
      <button type="button" className="mv3-drop" data-ready={!!picked || undefined} aria-disabled={!picked} onKeyDown={arrows} onClick={() => picked && put(picked, t.id)}
        aria-label={picked ? tr('ضع هنا', 'Put it here') + ': ' + textOf(t, lang) : textOf(t, lang)}>{textOf(t, lang)}</button>
      {p.items.filter(i => home[i.id] === t.id).map(card)}
      {picked && home[picked] === t.id && <button type="button" className="mv3-back" onClick={() => put(picked, null)}>{tr('أرجع البطاقة', 'Take it back')}</button>}
    </div>)}</div>
  </div>;
}

export function Match({p, value, respond, lang, tr, say}) {
  const [picked, setPicked] = useState(null);
  const pairs = value?.pairs || [];
  const numberOf = id => p.items.findIndex(i => i.id === id) + 1;
  const join = target => {
    if (!picked) return;
    const next = [...pairs.filter(x => x[0] !== picked), [picked, target]];
    respond({pairs: next});
    setPicked(p.items.find(i => i.id !== picked && !next.some(x => x[0] === i.id))?.id || null);
  };
  return <div>
    <p className="mv3-how">{picked ? tr('اختر ما يناسبها من الجهة الأخرى.', 'Now choose what goes with it.') : tr('اختر بطاقة من الجهة الأولى.', 'Choose a card on the first side.')}</p>
    <div className="mv3-match">
      <div>{p.items.map(i => { const done = pairs.find(x => x[0] === i.id); return <button type="button" key={i.id} className="mv3-card" aria-pressed={picked === i.id} onClick={() => { setPicked(picked === i.id ? null : i.id); say(textOf(i, lang)); }}>
        <span className="mv3-num" data-on={!!done || undefined}>{numberOf(i.id)}</span><span>{textOf(i, lang)}{done && <span className="visually-hidden"> {tr('مع', 'with')} {textOf(p.targets.find(t => t.id === done[1]), lang)}</span>}</span></button>; })}</div>
      <div>{(p.targets || []).map(t => { const mine = pairs.filter(x => x[1] === t.id); return <button type="button" key={t.id} className="mv3-card" data-ready={!!picked || undefined} aria-disabled={!picked} onClick={() => { say(textOf(t, lang)); join(t.id); }}>
        <span>{textOf(t, lang)}</span>{mine.map(x => <span key={x[0]} className="mv3-num" data-on>{numberOf(x[0])}</span>)}</button>; })}</div>
    </div>
  </div>;
}

export function Order({p, value, respond, lang, tr}) {
  const [moved, setMoved] = useState('');
  const order = value?.order || p.items.map(i => i.id);
  const label = id => textOf(p.items.find(i => i.id === id), lang);
  const place = (id, to) => {
    if (to < 0 || to >= order.length) return;
    const next = order.filter(x => x !== id); next.splice(to, 0, id);
    setMoved(`${label(id)}: ${to + 1} / ${order.length}`);
    respond({order: next});
  };
  const drag = useDrag((id, over) => place(id, order.indexOf(over)));
  return <div>
    <p className="mv3-how">{tr('اسحب البطاقة لمكانها، أو استخدم السهمين.', 'Drag a card to its place, or use the arrows.')}</p>
    <p role="status" className="visually-hidden">{moved}</p>
    <ol className="mv3-order" aria-label={tr('رتّب العناصر', 'Order the items')}>{order.map((id, i) => <li key={id} data-drop={id} data-over={drag.over === id || undefined} {...drag.props(id)}>
      <Grip/><b className="mv3-num">{i + 1}</b><span className="mv3-order-text">{label(id)}</span>
      <span className="mv3-arrows">
        <button type="button" aria-label={tr('حرّك لأعلى', 'Move up') + ': ' + label(id)} aria-disabled={i === 0} onClick={() => place(id, i - 1)}><ArrowUp size={20} aria-hidden="true"/></button>
        <button type="button" aria-label={tr('حرّك لأسفل', 'Move down') + ': ' + label(id)} aria-disabled={i === order.length - 1} onClick={() => place(id, i + 1)}><ArrowDown size={20} aria-hidden="true"/></button>
      </span></li>)}</ol>
  </div>;
}

export function Build({p, value, respond, lang, tr, say}) {
  const slots = Array.from({length: p.slots}, (_, i) => value?.slots?.[i] || '');
  const label = id => textOf(p.palette.find(x => x.id === id), lang);
  const set = (i, id) => { const next = [...slots]; next[i] = id; respond(next.some(Boolean) ? {slots: next} : null); };
  return <div>
    <p className="mv3-how">{tr('اضغط على القطع بالترتيب. اضغط على قطعة موضوعة لترجع.', 'Press the pieces in order. Press a placed piece to take it back.')}</p>
    <ol className="mv3-slots">{slots.map((id, i) => <li key={i}><button type="button" className="mv3-slot" data-full={!!id || undefined} aria-label={`${tr('الخانة', 'Slot')} ${i + 1}: ${id ? label(id) : tr('فارغة', 'empty')}`} onClick={() => id && set(i, '')}>{id ? label(id) : i + 1}</button></li>)}</ol>
    <div className="mv3-tray">{p.palette.filter(x => !slots.includes(x.id)).map(x => <button type="button" key={x.id} className="mv3-card" onClick={() => { const free = slots.indexOf(''); say(label(x.id)); if (free >= 0) set(free, x.id); }}><span>{label(x.id)}</span></button>)}</div>
  </div>;
}

/** The parts of a plan: words to type, or a choice shown as buttons. */
export function Fields({p, value, respond, lang, tr}) {
  const answers = value?.answers || {};
  const set = (id, v) => respond({...value, answers: {...answers, [id]: v}});
  return <div className="mv2-fields">{(p.fields || []).map(f => f.kind === 'choice'
    ? <fieldset key={f.id} className="mv3-field"><legend>{lang === 'ar' ? f.label.ar : f.label.en}</legend><div className="mv3-tray">{f.options.map(o => <button type="button" key={o.id} className="mv3-card" aria-pressed={answers[f.id] === o.id} onClick={() => set(f.id, o.id)}><span>{textOf(o, lang)}</span></button>)}</div></fieldset>
    : <label key={f.id}>{lang === 'ar' ? f.label.ar : f.label.en}{f.max_words ? ` (${tr('حتى', 'up to')} ${f.max_words} ${tr('كلمة', 'words')})` : ''}
      {f.kind === 'text' ? <textarea rows={3} maxLength={300} value={answers[f.id] || ''} onChange={e => set(f.id, e.target.value)}/> : <input type={f.kind === 'number' ? 'number' : 'text'} maxLength={300} value={answers[f.id] || ''} onChange={e => set(f.id, e.target.value)}/>}</label>)}
    <p className="mv2-privacy">{tr('هذا خاص بك وبأسرتك. لا تكتب اسمك أو مدرستك.', 'This stays with you and your family. Do not write your name or school.')}</p>
  </div>;
}
