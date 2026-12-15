// T009 (P-06): the learner home's one primary action, with a short "why this now" line (worded per band by the
// server). It offers; it never starts a mission by itself.
import {useEffect, useState} from 'react';
import {SpaLink} from './spa-link.jsx';

/** Where an action leads. Unknown types fall back to the worlds list. */
export function actionHref(a) {
  if (!a) return '/app/worlds';
  if (['REVIEW', 'REMEDIATE', 'NEXT_SKILL', 'INTEREST', 'CHALLENGE', 'NEW_MISSION'].includes(a.type)) return '/app/missions/' + encodeURIComponent(a.targetId);
  if (a.type === 'REVIEW_WORD') return '/app/english';
  if (a.type === 'PROJECT') return '/app/projects';
  return '/app/worlds';
}

export function NextBestAction({tr, nav, load, enabled, missionTitle, initialAction = null}) {
  const [act, setAct] = useState(initialAction);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    load().then(a => { if (alive) setAct(a && a.type ? a : null); }).catch(() => { if (alive) setAct(null); });
    return () => { alive = false; };
  }, [enabled, load]);
  if (!enabled || !act) return null;
  // invitations, not orders: the child chooses; nothing starts until they tap
  const labelOf = a => {
    const title = missionTitle(a.targetId);
    if (a.type === 'PROJECT') return tr('جرّب مشروعًا', 'Try a project');
    if (a.type === 'REVIEW_WORD') return tr('جرّب الكلمات', 'Try the words');
    if (a.type === 'EXPLORE') return tr('اختر عالمًا', 'Choose a world');
    return title ? tr('جرّب: ' + title.ar, 'Try: ' + title.en) : tr('جرّب الخطوة التالية', 'Try the next step');
  };
  const others = Array.isArray(act.alternatives) ? act.alternatives : [];
  return (
    <div className="next-best-action" data-component="next-best-action">
      <SpaLink href={actionHref(act)} nav={nav} className="lh-btn lh-btn--primary" data-variant="primary">{labelOf(act)}</SpaLink>
      <p className="next-best-action__why">{tr(act.reasonAr, act.reasonEn)}</p>
      {others.length > 0 && (
        <p className="next-best-action__or">{tr('أو اختر:', 'Or choose:')} {others.map((o, i) => <span key={o.targetId}>{i > 0 && ' · '}<SpaLink href={actionHref(o)} nav={nav} className="text-link">{labelOf(o)}</SpaLink></span>)}</p>
      )}
    </div>
  );
}
