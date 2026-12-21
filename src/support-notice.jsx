import React,{useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';

// GAP-T014 (O10): the calm message a child sees when the server read distress words in what they wrote (flag DISTRESS_SCREEN).
// It never blames, never says what was found, and gives one number to call. The server sends it as `support` in the answer; src/api.js passes it on as an event.
// It is a real modal: rendered on document.body, the page behind it is inert, Escape and the button close it, and focus goes back to where it was.
export function SupportMessage({support, lang, onClose}) {
  const button = useRef(null);
  const open = !!(support && support.message);
  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const before = document.activeElement;
    const shell = document.querySelector('.site-shell');
    shell?.setAttribute('inert', '');
    button.current?.focus();
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      else if (e.key === 'Tab') { e.preventDefault(); button.current?.focus(); } // one control: focus stays on it
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      shell?.removeAttribute('inert');
      if (before && before.isConnected && typeof before.focus === 'function') before.focus();
    };
  }, [open]);
  if (!open || typeof document === 'undefined') return null;
  const ar = lang === 'ar';
  const number = String(support.helpline.number || '');
  const dialable = /^\d{3,6}$/.test(number); // a link only for a plain short number
  return createPortal(<div className="support-dialog" role="alertdialog" aria-modal="true" aria-labelledby="support-title" aria-describedby="support-text support-line" data-testid="support-dialog" dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'}>
    <div className="support-dialog-box">
      <h2 id="support-title">{ar ? 'نحن معك' : 'We are with you'}</h2>
      <p id="support-text">{support.message[ar ? 'ar' : 'en']}</p>
      <p id="support-line"><b>{ar ? support.helpline.ar : support.helpline.en}: {dialable ? <a href={'tel:' + number} dir="ltr">{number}</a> : <bdi dir="ltr">{number}</bdi>}</b></p>
      <button type="button" className="btn primary" ref={button} onClick={onClose}>{ar ? 'حسنًا' : 'OK'}</button>
    </div>
  </div>, document.body);
}
