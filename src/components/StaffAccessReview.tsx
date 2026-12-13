import React,{useEffect,useState} from 'react';
import {apiRequest} from '../utils/api';
import type {User,StaffRequestKind} from '../types';
const labels:Record<StaffRequestKind,string>={'department-head':'مدیر گروه',faculty:'استاد',education:'کارشناس آموزش',representative:'نماینده',other:'سایر'};
type Entity={id:string;name:string;active?:boolean;degreeLevelId?:string};
type Meta={campuses:Entity[];degreeLevels:Entity[];majors:Entity[]};
export function StaffAccessReview({users,onChanged}:{users:User[];onChanged:()=>Promise<void>}){
  const pending=users.filter(u=>u.staffAccessRequest?.status==='pending');
  const [id,setId]=useState(''),[access,setAccess]=useState<''|'panel'|'demand'>(''),[campus,setCampus]=useState(''),[degree,setDegree]=useState(''),[major,setMajor]=useState('');
  const [meta,setMeta]=useState<Meta>({campuses:[],degreeLevels:[],majors:[]});
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const selected=pending.find(u=>u.id===id);
  useEffect(()=>{let active=true;void apiRequest<Meta>('/api/academic/all-meta').then(r=>{if(active&&r.success&&r.data)setMeta(r.data);});return()=>{active=false;};},[]);
  const reset=()=>{setAccess('');setCampus('');setDegree('');setMajor('');};
  async function review(decision:'approve'|'reject'){
    if(!selected||busy||(decision==='approve'&&!access))return;
    if(decision==='approve'&&access==='demand'&&(!campus||!degree||!major))return;
    if(!window.confirm(decision==='approve'?'دسترسی انتخاب‌شده برای این حساب فعال شود؟':'این درخواست رد شود؟'))return;
    setBusy(true);setMessage('');
    const body=decision==='reject'?{decision}:{decision,access,...(access==='demand'?{scope:{campusId:campus,degreeLevelId:degree,majorId:major}}:{})};
    try{
      const r=await apiRequest('/api/admin-management/'+encodeURIComponent(selected.id)+'/access-request',{method:'PUT',body:JSON.stringify(body)});
      if(!r.success){setMessage(r.error||'تصمیم ثبت نشد.');return;}
      setId('');reset();setMessage('تصمیم ثبت شد.');await onChanged();
    }catch{setMessage('ارتباط با سرور برقرار نشد.');}finally{setBusy(false);}
  }
  return <section aria-label="بررسی درخواست‌های دسترسی" className="mb-6 space-y-3 rounded-2xl border border-slate-300 p-4 dark:border-slate-700">
    <h4 className="font-black">درخواست‌های دسترسی غیردانشجویی ({pending.length.toLocaleString('fa-IR')})</h4>
    <p className="text-sm">نوع حساب درخواستی به معنی مجوز نیست. هویت و سمت متقاضی را مستقل بررسی کنید.</p>
    <label className="block text-sm">متقاضی<select className="darschin-field mt-1" value={id} disabled={busy} onChange={e=>{setId(e.target.value);reset();}}>
      <option value="">انتخاب درخواست</option>{pending.map(u=><option key={u.id} value={u.id}>{u.name} · {labels[u.staffAccessRequest!.kind]}</option>)}
    </select></label>
    {selected&&<><p>شماره تماس: <bdi>{selected.mobile}</bdi> · {selected.mobileVerifiedAt?'شماره تأیید شده':'تأیید شماره ثبت نشده'}</p>
      <label className="block text-sm">نوع دسترسی تأییدشده<select className="darschin-field mt-1" value={access} disabled={busy} onChange={e=>setAccess(e.target.value as typeof access)}>
        <option value="">انتخاب دسترسی</option><option value="demand">فقط نیازسنجی در محدوده مشخص</option><option value="panel">پنل مدیریت عمومی</option>
      </select></label>
      {access==='panel'&&<p className="text-sm">پنل عمومی محدود به یک گروه نیست. تنها برای مسئول مجاز انتخاب کنید؛ سایر مجوزها جداگانه واگذار می‌شوند.</p>}
      {access==='demand'&&<div className="grid gap-2 sm:grid-cols-3">
        <label>واحد<select className="darschin-field" value={campus} disabled={busy} onChange={e=>setCampus(e.target.value)}><option value="">انتخاب واحد</option>{meta.campuses.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label>مقطع<select className="darschin-field" value={degree} disabled={busy} onChange={e=>{setDegree(e.target.value);setMajor('');}}><option value="">انتخاب مقطع</option>{meta.degreeLevels.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label>رشته<select className="darschin-field" value={major} disabled={busy} onChange={e=>setMajor(e.target.value)}><option value="">انتخاب رشته</option>{meta.majors.filter(x=>x.active&&x.degreeLevelId===degree).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      </div>}
      <div className="flex flex-wrap gap-2"><button type="button" className="dc-primary-action min-h-11 rounded-xl px-4 disabled:opacity-50" disabled={busy||!access||(access==='demand'&&(!campus||!degree||!major))} onClick={()=>void review('approve')}>تأیید و فعال‌سازی</button><button type="button" className="dc-secondary-action min-h-11 rounded-xl px-4" disabled={busy} onClick={()=>void review('reject')}>رد درخواست</button></div>
    </>}
    {message&&<p role="status">{message}</p>}
  </section>;
}
