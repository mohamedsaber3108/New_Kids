import React from 'react';

// VP-4: the one USAM Kids symbol: a green tile with a "U" that is also a smile, and a spark. Same drawing as public/favicon.svg and the app icons.
// It carries no text of its own; the wordmark next to it is live text in the heading font, so it is crisp, translatable and read by screen readers.
export function KidsSymbol({size = 36, className = ''}) {
  return <svg className={('kids-symbol ' + className).trim()} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect width="64" height="64" rx="18" fill="var(--usam-brand-green)"/>
    <path d="M20 27v8a12 12 0 0 0 24 0v-8" fill="none" stroke="var(--usam-brand-white)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M44 6.5l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="var(--usam-brand-spark)"/>
  </svg>;
}
