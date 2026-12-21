import React,{useEffect,useRef} from 'react';

// GAP-T014 (O10): the calm message a child sees when the server read distress words in what they wrote (flag DISTRESS_SCREEN).
// It never blames, never says what was found, and gives one number to call. The server sends it as `support` in the answer; src/api.js passes it on as an event.
export function SupportMessage({support, lang, onClose}) {
  const button = useRef(null);
  // focus moves into the dialog when it opens, so a keyboard or screen reader child lands on the message and its one button
  useEffect(() => { if (support) button.current?.focus(); }, [support]);
  if (!support || !support.message) return null;
  const ar = lang === 'ar';
  return <div className="support-dialog" role="alertdialog" aria-labelledby="support-title" aria-describedby="support-text" data-testid="support-dialog">
    <div className="support-dialog-box">
      <h2 id="support-title">{ar ? 'نحن معك' : 'We are with you'}</h2>
      <p id="support-text">{support.message[ar ? 'ar' : 'en']}</p>
      <p><b>{ar ? support.helpline.ar : support.helpline.en}: <bdi dir="ltr">{support.helpline.number}</bdi></b></p>
      <button type="button" className="btn primary" ref={button} onClick={onClose}>{ar ? 'حسنًا' : 'OK'}</button>
    </div>
  </div>;
}
