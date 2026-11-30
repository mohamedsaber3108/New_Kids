// Shared USAM logo (orders 017 and 018): the official PNG files, never traced or redrawn.
// Width and height are always set so the page does not jump while the image loads.
import React from 'react';

const SOURCES={
 nav:{src:'/brand/usam-navigation-logo.png',w:1000,h:559},
 full:{src:'/brand/usam-logo.png',w:900,h:491}
};

export function UsamLogo({variant='nav',height=32,className=''}){
 const s=SOURCES[variant]||SOURCES.nav;
 const width=Math.round(s.w*height/s.h);
 return <img className={('usam-logo '+className).trim()} src={s.src} width={width} height={height} alt="USAM" decoding="async"/>;
}
