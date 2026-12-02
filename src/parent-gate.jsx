// SEC-07: one parent gate for every way a child leaves to the guardian account.
// The field never invites password-manager autofill (new-password + ignore flags): on a shared
// device a saved guardian password must not be offered to the child. Escape or Cancel closes it.
import React,{useEffect,useRef,useState} from 'react';
import {api} from './api';

export function ParentGate({tr,onCancel}){
 const input=useRef(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  input.current?.focus();
  const onKey=e=>{if(e.key==='Escape')onCancel()};
  window.addEventListener('keydown',onKey);
  return()=>window.removeEventListener('keydown',onKey);
 },[onCancel]);
 async function submit(e){
  e.preventDefault();
  const field=input.current;setBusy(true);setError('');
  try{await api('/learner/return-to-guardian',{method:'POST',body:{password:field.value}});location.assign('/guardian')}
  catch(err){field.value='';setError(err.message==='rate_limited'?tr('محاولات كثيرة. انتظر دقيقة.','Too many tries. Wait a minute.'):tr('هذه ليست كلمة مرور ولي الأمر.','That is not the grown-up password.'));field.focus()}
  finally{setBusy(false)}
 }
 return <div className="parent-gate-backdrop">
  <div className="parent-gate" role="dialog" aria-modal="true" aria-labelledby="parent-gate-title">
   <h2 id="parent-gate-title">{tr('لولي الأمر فقط','For grown-ups only')}</h2>
   <p>{tr('اكتب كلمة مرور ولي الأمر للعودة إلى حسابه.','Type the grown-up password to return to the guardian account.')}</p>
   <form onSubmit={submit}>
    <label>{tr('كلمة مرور ولي الأمر','Grown-up password')}<input ref={input} name="gatePassword" type="password" dir="ltr" required autoComplete="new-password" data-lpignore="true" data-1p-ignore="true"/></label>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="parent-gate-actions">
     <button className="btn primary" disabled={busy}>{tr('متابعة','Continue')}</button>
     <button type="button" className="btn outline" onClick={onCancel}>{tr('إلغاء','Cancel')}</button>
    </div>
   </form>
  </div>
 </div>;
}
