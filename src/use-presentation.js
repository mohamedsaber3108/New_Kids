// usePresentation (T001, P-01): the band contract for the signed-in learner.
// Server mode: GET /api/learner/presentation (LEARNER only). Browser-only demo: derived from local state,
// and off unless localStorage 'usamkids-bands' is 'on', so the flag-off behaviour stays the old one.
import {useEffect, useState} from 'react';
import {api} from './api.js';
import {effectiveBand, toContract} from './presentation.js';

export function demoPresentation(state, optIn) {
  if (!optIn) return {enabled: false, band: null, presentation: null};
  const band = effectiveBand({ageYear: state?.ageYear ?? null, ageBand: state?.ageBand, override: 0});
  return {enabled: !!band, band, presentation: band ? toContract(band) : null};
}

export function usePresentation({backend, auth, state}) {
  const [server, setServer] = useState(null);
  const learnerId = auth?.role === 'LEARNER' ? auth.learnerId : null;
  useEffect(() => {
    let alive = true;
    setServer(null);
    if (backend !== true || !learnerId) return undefined;
    api('/learner/presentation').then(r => {
      if (alive) setServer({enabled: !!r.enabled && !!r.presentation, band: r.experienceBand, presentation: r.presentation});
    }).catch(() => {
      if (alive) setServer({enabled: false, band: null, presentation: null});
    });
    return () => { alive = false; };
  }, [backend, learnerId]);
  if (backend === true) return server || {enabled: false, band: null, presentation: null};
  let optIn = false;
  try { optIn = localStorage.getItem('usamkids-bands') === 'on'; } catch { optIn = false; }
  return demoPresentation(state, optIn);
}
