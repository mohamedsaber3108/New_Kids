import React, {useEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight} from 'lucide-react';
import {api} from './api';
import {SpaLink} from './spa-link.jsx';
import {WorldIcon} from './ui/WorldIcon.jsx';
import {DOMAIN_NAME} from './catalog';
import {egp} from './pricing.jsx';

// VP-5: the sections of the landing page below the hero. Motion is a gentle reveal while scrolling (opacity and a short move, once, never repeating) and it is off
// for people who asked for reduced motion. Content is visible without JavaScript; the page only hides what is below the fold after it has loaded.

/** Fades a block in once, when it first comes into view. Blocks already on screen, and every block with reduced motion, are left as they are. */
export function Reveal({className = '', children, as: Tag = 'div', ...rest}) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    if (el.getBoundingClientRect().top < window.innerHeight) return undefined;
    el.classList.add('reveal-pending');
    let frame = 0;
    const show = () => { el.classList.remove('reveal-pending'); seen.disconnect(); window.removeEventListener('scroll', onScroll); };
    const seen = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) show(); }, {rootMargin: '0px 0px -8% 0px'});
    // a block the reader jumped past (anchor link, fast scroll) never meets the observer: show it once it is above the screen
    const onScroll = () => { if (frame) return; frame = requestAnimationFrame(() => { frame = 0; if (el.getBoundingClientRect().bottom <= 0) show(); }); };
    seen.observe(el);
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => { seen.disconnect(); window.removeEventListener('scroll', onScroll); if (frame) cancelAnimationFrame(frame); };
  }, []);
  return <Tag ref={ref} className={('reveal ' + className).trim()} {...rest}>{children}</Tag>;
}

const WORLD_LINE = {
  ai: ['افهم كيف ترى الآلة وتسمع وتتعلم.', 'See how machines see, hear and learn.'],
  code: ['رتّب الخطوات وكرّرها لتصنع برنامجًا صغيرًا.', 'Put steps in order and repeat them to make a small program.'],
  eng: ['كلمات جديدة وجمل قصيرة تقولها بثقة.', 'New words and short sentences you can say with confidence.'],
  ent: ['ابتكر فكرة، جرّبها، ثم طوّرها.', 'Invent an idea, try it, then make it better.'],
  ct: ['قارن وصنّف واختر السبب الجيد.', 'Compare, group and pick the good reason.'],
  math: ['أعداد وحسابات تفهمها بدل أن تحفظها.', 'Numbers and sums you understand instead of memorising.'],
  life: ['سمِّ مشاعرك، اهدأ، واطلب المساعدة بثقة.', 'Name your feelings, calm down, and ask for help with confidence.'],
};
const WORLD_ORDER = ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life'];

/** The seven worlds as drawn cards. Each one starts a real trial of three missions, with no account. */
export function LandingWorlds({tr, lang, nav}) {
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;
  return <section className="section world-section" aria-labelledby="worlds-title">
    <Reveal className="section-heading"><div>
      <span className="kicker">{tr('عوالم تنتظرك', 'WORLDS TO EXPLORE')}</span>
      <h2 id="worlds-title">{tr('فضولك له', 'Your curiosity')}<br/><em>{tr('أكثر من طريق.', 'has many paths.')}</em></h2>
    </div><SpaLink href="/curriculum" nav={nav} className="text-link">{tr('كل المهمات', 'All missions')} <Arrow size={17} aria-hidden="true"/></SpaLink></Reveal>
    <ul className="world-grid world-grid--seven">
      {WORLD_ORDER.map((d, i) => <li key={d}>
        <Reveal as="div" className="world-card world-card--try" style={{'--reveal-delay': (i % 4) * 60 + 'ms'}}>
          <SpaLink href={'/try/' + d} nav={nav} className="world-card-link" data-domain={d}>
            <WorldIcon id={d} size={64}/>
            <h3>{DOMAIN_NAME[d][lang === 'ar' ? 0 : 1]}</h3>
            <p>{tr(...WORLD_LINE[d])}</p>
            <span className="world-card-footer"><span>{tr('جرّب 3 مهمات بلا حساب', 'Try 3 missions, no account')}</span><span className="round-arrow"><Arrow size={18} aria-hidden="true"/></span></span>
          </SpaLink>
        </Reveal>
      </li>)}
    </ul>
  </section>;
}

/** The plans in three short cards. Prices come from the plans table; while payments are closed it says so. */
export function LandingPlans({tr, lang, nav}) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    api('/plans').then(r => { if (live) setData(r); }).catch(() => { /* the section simply stays short: the link to /pricing is always there */ });
    return () => { live = false; };
  }, []);
  const name = p => (lang === 'ar' ? p.nameAr : p.nameEn);
  return <section className="section landing-plans" aria-labelledby="plans-title">
    <Reveal className="section-heading"><div>
      <span className="kicker">{tr('الباقات', 'PLANS')}</span>
      <h2 id="plans-title">{tr('ابدأ مجانًا.', 'Start free.')}<br/><em>{tr('وافتح كل المستويات عندما تحتاج.', 'Open every level when you need it.')}</em></h2>
    </div><SpaLink href="/pricing" nav={nav} className="text-link">{tr('كل التفاصيل', 'All the details')}</SpaLink></Reveal>
    {data && <ul className="landing-plan-grid">
      {data.plans.map(p => {
        const paid = p.id !== 'FREE';
        return <li key={p.id}><Reveal className="landing-plan" data-plan={p.id}>
          <h3>{name(p)}</h3>
          <p className="landing-plan-price"><strong>{paid ? egp(p.priceMonthMinor) : '0'}</strong> {tr('جنيه', 'EGP')}{paid && <small> {tr('/ شهر', '/ month')}</small>}</p>
          <p>{p.levelsOpen == null ? tr('كل المستويات في العوالم السبعة', 'Every level of all 7 worlds') : tr('المستوى الأول في كل عالم', 'Level 1 of every world')}</p>
        </Reveal></li>;
      })}
    </ul>}
    {data && !data.paymentsEnabled && <p className="landing-plan-note">{tr('الدفع لم يُفتح بعد. كل شيء مفتوح الآن للعائلات.', 'Payments are not open yet. Everything is open for families for now.')}</p>}
    <p className="landing-plan-note">{tr('الأسعار بالجنيه المصري وتشمل الضريبة. بلا تجديد تلقائي.', 'Prices are in Egyptian pounds and include VAT. No automatic renewal.')}</p>
  </section>;
}
