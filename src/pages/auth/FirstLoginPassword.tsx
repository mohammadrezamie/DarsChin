import {AuthPasswordInput,AuthError,useAuthSubmission,useAuthFeedback} from '../../components/AuthEntryControls';
import React,{useState} from 'react';
import {Navigate} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {getStoredToken} from '../../utils/api';
import {SessionRecoveryNotice} from '../../components/SessionRecoveryNotice';
import {AuthPageFrame} from '../../components/AuthPageFrame';
import {adminWorkspaceAccess} from '../../utils/admin-navigation';
export function FirstLoginPassword(){
 const {user,isLoading,changePassword,logout}=useAuth();
 const [current,setCurrent]=useState(''),[next,setNext]=useState(''),[again,setAgain]=useState('');
 const {error,setError,rejectField,clearField,fieldProps}=useAuthFeedback();
 const {busy,begin,finish,lock}=useAuthSubmission();
 if(isLoading)return <p role="status">در حال بررسی نشست…</p>;
 if(!user&&getStoredToken())return <AuthPageFrame><SessionRecoveryNotice/></AuthPageFrame>;
 if(!user)return <Navigate to="/login" replace/>;
 if(!user.mustChangePassword)return <Navigate to={adminWorkspaceAccess(user).isAdmin?'/admin':'/dashboard'} replace/>;
 return <AuthPageFrame><form className="darschin-surface dc-auth-form space-y-4 p-6 rounded-2xl" aria-busy={busy} onSubmit={async e=>{
  e.preventDefault();if(lock.current.pending)return;setError('');
  if(next.length<10||next===current){rejectField('first-next','رمز جدید باید متفاوت از رمز موقت و حداقل ۱۰ کاراکتر باشد.');return;}
  if(next!==again){rejectField('first-again','تکرار رمز جدید با رمز جدید یکسان نیست.');return;}
  if(!begin())return;try{const r=await changePassword(current,next);if(!r.success)setError(r.error||'تغییر رمز انجام نشد.');}catch{setError('ارتباط با سرور برقرار نشد. دوباره تلاش کنید.');}finally{finish();}
 }}>
 <h1 className="text-xl font-black">رمز عبور شخصی خود را تعیین کنید</h1><p>برای ورود به پنل، رمز موقت را تغییر دهید. اطلاعات و سطح دسترسی شما حفظ می‌شود.</p>
 <AuthError message={error}/>
 <div><label htmlFor="first-current" className="block">رمز موقت</label><AuthPasswordInput id="first-current" {...fieldProps("first-current")} label="رمز موقت" className="darschin-field mt-1" autoComplete="current-password" value={current} required disabled={busy} onChange={e=>{setCurrent(e.target.value);clearField("first-current");}}/></div>
 <div><label htmlFor="first-next" className="block">رمز جدید</label><AuthPasswordInput id="first-next" {...fieldProps("first-next")} label="رمز جدید" className="darschin-field mt-1" autoComplete="new-password" value={next} required minLength={10} disabled={busy} onChange={e=>{setNext(e.target.value);clearField("first-next");}}/></div>
 <div><label htmlFor="first-again" className="block">تکرار رمز جدید</label><AuthPasswordInput id="first-again" {...fieldProps("first-again")} label="تکرار رمز جدید" className="darschin-field mt-1" autoComplete="new-password" value={again} required minLength={10} disabled={busy} onChange={e=>{setAgain(e.target.value);clearField("first-again");}}/></div>
 <button className="dc-primary-action min-h-12 rounded-xl px-4" disabled={busy}>{busy?'در حال ذخیره…':'ذخیره رمز و ورود'}</button><button type="button" disabled={busy} className="dc-secondary-action min-h-12 rounded-xl px-4" onClick={()=>{if(!lock.current.pending)void logout();}}>خروج</button>
 </form></AuthPageFrame>;
}
