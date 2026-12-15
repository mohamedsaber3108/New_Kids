// Landing hero (UI-01, template P-LAND in kit/13_DOCS/ui/page_patterns.md section 1).
// One H1, one sentence, ONE primary action (a real link), a secondary action, three facts as text, and a playable
// 3-choice mini-mission (archetype A1 Pick, band B target sizes). Feedback follows kit feedback_states.json:
// a miss is calm grey and encouraging, never red. No decorative strip, no floating pill, Western digits only.
import {useRef, useState} from 'react';

// A real link that keeps SPA routing: modifier keys, middle click and new-tab clicks fall through to the browser.
export function SpaLink({href, nav, children, ...rest}) {
  const onClick = e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    nav(href);
  };
  return <a href={href} onClick={onClick} {...rest}>{children}</a>;
}

const CHOICES = [3, 4, 5];

export function MiniMission({tr, mascot}) {
  const [picked, setPicked] = useState(null);
  const first = useRef(null);
  const state = picked === null ? null : picked === 4 ? 'correct' : 'try_again';
  const feedback = state === 'correct'
    ? tr('أحسنت. فكرت صح: أربع مرات، مرة لكل ضلع.', 'You worked it out. Four times, once for each side.')
    : state === 'try_again'
      ? tr(`جربت ${picked}. قريب. عدّ أضلاع المربع وجرّب مرة أخرى.`, `You tried ${picked}. Close. Count the sides of a square and try again.`)
      : '';
  return (
    <div className="mini-mission" id="mini-mission" data-component="mini-mission" data-band="B" role="group" tabIndex={-1} aria-labelledby="mini-mission-title" aria-describedby="mini-mission-question">
      <div className="mini-mission__host">
        {mascot}
        <p className="mini-mission__bubble">{tr('أنا عزوز. اختر إجابة وشوف!', 'I am Azouz. Pick an answer!')}</p>
      </div>
      <h2 id="mini-mission-title">{tr('كيف يرسم الروبوت مربعًا؟', 'How can a robot draw a square?')}</h2>
      <p id="mini-mission-question">{tr('يتحرك للأمام، ثم يدور ربع دورة. كم مرة يكرر ذلك؟', 'It moves forward, then turns a quarter turn. How many times does it repeat?')}</p>
      <div className="mini-mission__choices">
        {CHOICES.map((n, i) => (
          <button key={n} type="button" ref={i === 0 ? first : null} aria-pressed={picked === n} aria-label={tr('الإجابة ' + n, 'Answer ' + n)} data-choice={n} onClick={() => setPicked(n)}>{n}</button>
        ))}
      </div>
      <p className="mini-mission__feedback" role="status" aria-live="polite" data-feedback={state || undefined}>{feedback}</p>
    </div>
  );
}

export function LandingHero({tr, nav, mascot}) {
  const tryNow = e => {
    e.preventDefault();
    const target = document.getElementById('mini-mission');
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({block: 'center', behavior: calm ? 'auto' : 'smooth'});
    target?.focus({preventScroll: true});
  };
  return (
    <section className="landing-hero" aria-labelledby="hero-title">
      <div className="landing-hero__copy">
        <h1 id="hero-title">{tr('كل سؤال بداية عالم جديد', 'Every question starts a new world')}</h1>
        <p className="landing-hero__lead">{tr('مهمات قصيرة وحكايات ومشروعات تجعل الطفل يكتشف الفكرة بنفسه، وولي الأمر يرى التقدم.', 'Short missions, stories and projects let a child discover the idea, and a parent see the progress.')}</p>
        <div className="landing-hero__actions">
          <SpaLink href="/signup" nav={nav} className="lh-btn lh-btn--primary" data-uq="primary-action" data-variant="primary">{tr('ابدأ كولي أمر', 'Start as a parent')}</SpaLink>
          <a href="#mini-mission" className="lh-btn lh-btn--secondary" data-variant="secondary" onClick={tryNow}>{tr('جرّب مهمة الآن', 'Try a mission now')}</a>
        </div>
        <ul className="landing-hero__facts" aria-label={tr('حقائق سريعة', 'Quick facts')}>
          <li>{tr('من 7 إلى 15 سنة', 'Ages 7–15')}</li>
          <li>{tr('بالعربية والإنجليزية', 'Arabic and English')}</li>
          <li>{tr('بلا إعلانات ولا دردشة عامة', 'No ads, no public chat')}</li>
        </ul>
      </div>
      <MiniMission tr={tr} mascot={mascot} />
    </section>
  );
}
