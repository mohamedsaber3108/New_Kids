// VP-16: which parts of the mission page are open (flags of the owner, from /api/config). The answer is kept for the life of the page.
import {useEffect, useState} from 'react';
import {api} from '../api.js';

let known = null, asked = null;
export function usePlay() {
  const [value, setValue] = useState(known || {});
  useEffect(() => {
    let live = true;
    asked = asked || api('/config').then(c => { known = c || {}; return known; }, () => { asked = null; return {}; });
    asked.then(c => { if (live) setValue(c); });
    return () => { live = false; };
  }, []);
  return value;
}
