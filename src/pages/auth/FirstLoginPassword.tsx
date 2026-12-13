import React,{useState} from 'react';
import {Navigate} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {getStoredToken} from '../../utils/api';
import {SessionRecoveryNotice} from '../../components/SessionRecoveryNotice';
import {AuthPageFrame} from '../../components/AuthPageFrame';
import {adminWorkspaceAccess} from '../../utils/admin-navigation';
export function FirstLoginPassword(){
 const {user,isLoading,changePassword,logout}=useAuth();
 const [current,setCurrent]=useState(''),[next,setNext]=useState(''),[again,setAgain]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 if(isLoading)return <p role="status">در حال بررسی نشست…</p>;
 if(!user&&getStoredToken())return <AuthPageFrame><SessionRecoveryNotice/></AuthPageFrame>;
 if(!user)return <Navigate to="/login" replace/>;
 if(!user.mustChangePassword)return <Navigate to={adminWorkspaceAccess(user).isAdmin?'/admin':'/dashboard'} replace/>;
 return <AuthPageFrame><form className="darschin-surface space-y-4 p-6 rounded-2xl" onSubmit={async e=>{
  e.preventDefault();setError('');
  if(next!==again||next.length<10||next===current){setError('رمز جدید باید متفاوت، حداقل ۱۰ کاراکتر و با تکرار آن یکسان باشد.');return;}
  setBusy(true);try{const r=await changePassword(current,next);if(!r.success)setError(r.error||'تغییر رمز انجام نشد.');}finally{setBusy(false);}
 }}>
 <h1 className="text-xl font-black">رمز عبور شخصی خود را تعیین کنید</h1><p>برای ورود به پنل، رمز موقت را تغییر دهید. اطلاعات و سطح دسترسی شما حفظ می‌شود.</p>
 {error&&<p role="alert">{error}</p>}
 <label className="block">رمز موقت<input className="darschin-field mt-1" type="password" autoComplete="current-password" value={current} required onChange={e=>setCurrent(e.target.value)}/></label>
 <label className="block">رمز جدید<input className="darschin-field mt-1" type="password" autoComplete="new-password" value={next} required minLength={10} onChange={e=>setNext(e.target.value)}/></label>
 <label className="block">تکرار رمز جدید<input className="darschin-field mt-1" type="password" autoComplete="new-password" value={again} required minLength={10} onChange={e=>setAgain(e.target.value)}/></label>
 <button className="dc-primary-action min-h-12 rounded-xl px-4" disabled={busy}>ذخیره رمز و ورود</button><button type="button" className="dc-secondary-action min-h-12 rounded-xl px-4" onClick={()=>void logout()}>خروج</button>
 </form></AuthPageFrame>;
}
