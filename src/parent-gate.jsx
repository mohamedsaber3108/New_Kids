// SEC-07: one parent gate for every way a child leaves to the guardian account.
// Focus is trapped in the dialog and restored on close; Escape or Cancel closes it.
// The field never invites password-manager autofill (new-password + ignore flags).
import React,{useEffect,useRef,useState} from 'react';
import {api} from './api';

export function gateErrorMessage(code,tr){
 if(code==='parent_gate_failed')return tr('هذه ليست كلمة مرور ولي الأمر.','That is not the grown-up password.');
 if(code==='rate_limited')return tr('محاولات كثيرة. انتظر دقيقة.','Too many tries. Wait a minute.');
 if(code==='sign_in_required')return tr('انتهت الجلسة. اطلب من ولي الأمر تسجيل الدخول.','The session ended. Ask a grown-up to sign in.');
 return tr('تعذّر الوصول إلى الخادم. حاول مرة أخرى.','Could not reach the server. Try again.');
}

// Plain actions so tests can check them without a browser.
export function gateActions({call=api,go=p=>location.assign(p),onCancel}){
 return {
  cancel(){onCancel()},
  async submit(password){
   try{await call('/learner/return-to-guardian',{method:'POST',body:{password}});go('/guardian');return null}
   catch(err){return err?.message||'network_error'}
  }
 };
}

const FOCUSABLE='input,button,[href],select,textarea,[tabindex]:not([tabindex="-1"])';

export function ParentGate({tr,onCancel}){
 const box=useRef(null),input=useRef(null),cancelRef=useRef(onCancel),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 cancelRef.current=onCancel;
 useEffect(()=>{
  const before=document.activeElement;
  input.current?.focus();
  const onKey=e=>{
   if(e.key==='Escape'){e.preventDefault();cancelRef.current();return}
   if(e.key!=='Tab'||!box.current)return;
   const items=[...box.current.querySelectorAll(FOCUSABLE)].filter(el=>!el.disabled);
   if(!items.length)return;
   const first=items[0],last=items[items.length-1];
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  };
  window.addEventListener('keydown',onKey);
  return()=>{window.removeEventListener('keydown',onKey);if(before&&typeof before.focus==='function')before.focus()};
 },[]);
 async function submit(e){
  e.preventDefault();
  const field=input.current;setBusy(true);setError('');
  const code=await gateActions({onCancel:()=>cancelRef.current()}).submit(field.value);
  if(code){field.value='';setError(gateErrorMessage(code,tr));field.focus()}
  setBusy(false);
 }
 return <div className="parent-gate-backdrop">
  <div className="parent-gate" ref={box} role="dialog" aria-modal="true" aria-labelledby="parent-gate-title">
   <h2 id="parent-gate-title">{tr('لولي الأمر فقط','For grown-ups only')}</h2>
   <p>{tr('اكتب كلمة مرور ولي الأمر للعودة إلى حسابه.','Type the grown-up password to return to the guardian account.')}</p>
   <form onSubmit={submit}>
    <label>{tr('كلمة مرور ولي الأمر','Grown-up password')}<input ref={input} name="gatePassword" type="password" dir="ltr" required autoComplete="new-password" data-lpignore="true" data-1p-ignore="true"/></label>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="parent-gate-actions">
     <button className="btn primary" disabled={busy}>{tr('متابعة','Continue')}</button>
     <button type="button" className="btn outline" onClick={()=>cancelRef.current()}>{tr('إلغاء','Cancel')}</button>
    </div>
   </form>
  </div>
 </div>;
}
