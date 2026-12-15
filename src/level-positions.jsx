// T013 (P-33): read-only level positions in the guardian dashboard.
import React from 'react';

export function LevelPositions({data, tr}) {
  if (!data) return null;
  const entries = Object.entries(data.positions || {});
  return <section className="white-panel" data-testid="guardian-level-positions">
    <h3>{tr('مستوى كل محور', 'Level in each subject')}</h3>
    <p>{tr('القراءة فقط. هذه بداية التعلم وليست حكمًا على قدرة الطفل.', 'Read only. This is a starting point, not a judgement of ability.')}</p>
    {entries.length === 0 ? <p>{tr('لم يبدأ تحديد المستوى بعد.', 'Placement has not been completed yet.')}</p> :
      <ul>{entries.sort(([a], [b]) => a.localeCompare(b)).map(([domain, p]) =>
        <li key={domain} data-domain={domain}>{domain}: {tr('المستوى', 'level')} {p.currentLevel}</li>)}</ul>}
    {data.band && <small>{tr('فئة العرض', 'Presentation band')}: {data.band}</small>}
  </section>;
}
