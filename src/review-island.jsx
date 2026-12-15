// T008 (P-05): "Review due" on the learner home, as island plants ready for watering. No punishment copy, no countdown,
// no streak: a calm count of what is ready today (already capped by the band's daily limit on the server).
import {useEffect, useState} from 'react';

export function ReviewIsland({tr, load, enabled, initialCount = null}) {
  const [count, setCount] = useState(initialCount);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    load().then(data => { if (alive) setCount(Array.isArray(data?.items) ? data.items.length : 0); }).catch(() => { if (alive) setCount(null); });
    return () => { alive = false; };
  }, [enabled, load]);
  if (!enabled || !count) return null;
  return (
    <p className="review-island" data-component="review-island" role="status">
      {tr(`نباتات جزيرتك جاهزة للسقي: ${count} ${count === 1 ? 'مراجعة' : 'مراجعات'} لليوم.`, `Your island plants are ready for watering: ${count} ${count === 1 ? 'review' : 'reviews'} for today.`)}
    </p>
  );
}
