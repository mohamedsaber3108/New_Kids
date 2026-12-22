import React from 'react';
import {SpaLink} from './spa-link.jsx';
import {DOMAIN_NAME, domainName} from './catalog';
import './trial.css';

// VP-2: the "Try 3 missions" entry on the public worlds page. One link per world, no account.
export function TrialStrip({tr, lang, nav}) {
  return <section className="trial-strip padded" aria-labelledby="trial-strip-h">
    <h2 id="trial-strip-h">{tr('جرّب 3 مهمات في كل عالم', 'Try 3 missions in every world')}</h2>
    <p>{tr('بدون حساب. مهمات حقيقية تلعبها الآن.', 'No account. Real missions you can play now.')}</p>
    <ul className="trial-strip-list" role="list">
      {Object.keys(DOMAIN_NAME).map(d => <li key={d}><SpaLink href={'/try/' + d} nav={nav} className="btn outline" data-domain={d}>{tr('جرّب', 'Try')} {domainName(d, lang)}</SpaLink></li>)}
    </ul>
  </section>;
}
