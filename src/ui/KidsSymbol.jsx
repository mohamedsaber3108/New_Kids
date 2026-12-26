import React from 'react';

// USAM Kids mark: an open book with a learning spark.
export function KidsSymbol({size = 36, className = ''}) {
  return <svg className={('kids-symbol ' + className).trim()} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect width="64" height="64" rx="18" fill="var(--usam-brand-green)"/>
    <path d="M13 18c8-4 16-3 19 3v29c-5-5-12-6-19-2z" fill="var(--usam-brand-white)"/>
    <path d="M51 18c-8-4-16-3-19 3v29c5-5 12-6 19-2z" fill="var(--usam-brand-white)"/>
    <path d="M44 6.5l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="var(--usam-brand-spark)"/>
  </svg>;
}
