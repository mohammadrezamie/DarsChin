import React from 'react';
import {RefreshCw,WifiOff} from 'lucide-react';
import {useAuth} from '../context/AuthContext';

/** No protected account data is rendered until server identity is confirmed. */
export function SessionRecoveryNotice(){
 const {refreshUser,logout}=useAuth();
 return <section dir="rtl" aria-labelledby="session-recovery-title" className="mx-auto my-6 w-full max-w-lg rounded-2xl darschin-surface space-y-4 p-5 sm:p-7">
  <div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-300 dark:border-slate-700"><WifiOff aria-hidden="true" size={22}/></span><h1 id="session-recovery-title" className="text-xl font-black">اتصال موقتاً برقرار نیست</h1></div>
  <p role="status" className="text-sm leading-7">ارتباط برای بررسی نشست برقرار نشد. حساب شما هنوز از مرورگر حذف نشده است. پس از برقراری اینترنت می‌توانید دوباره تلاش کنید.</p>
  <div className="flex flex-wrap gap-2"><button type="button" className="dc-primary-action min-h-11 inline-flex items-center gap-2 rounded-xl px-4" onClick={()=>void refreshUser()}><RefreshCw aria-hidden="true" size={17}/>تلاش مجدد</button><button type="button" className="dc-secondary-action min-h-11 rounded-xl px-4" onClick={()=>void logout()}>خروج</button></div>
 </section>;
}
