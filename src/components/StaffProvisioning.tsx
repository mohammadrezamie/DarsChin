import React,{useEffect,useState} from 'react';
import {apiRequest} from '../utils/api';
import type {StaffRequestKind} from '../types';
type Entity={id:string;name:string;active?:boolean;degreeLevelId?:string};
type Meta={campuses:Entity[];degreeLevels:Entity[];majors:Entity[]};
export function StaffProvisioning({onChanged}:{onChanged:()=>Promise<void>}){
 const [name,setName]=useState(''),[mobile,setMobile]=useState(''),[title,setTitle]=useState<StaffRequestKind>('other'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [access,setAccess]=useState<''|'panel'|'demand'>(''),[campus,setCampus]=useState(''),[degree,setDegree]=useState(''),[major,setMajor]=useState('');
 const [meta,setMeta]=useState<Meta>({campuses:[],degreeLevels:[],majors:[]});
 const [inviteStatus,setInviteStatus]=useState('');
 const [created,setCreated]=useState<{mobile:string;temporaryPassword:string}|null>(null);
 useEffect(()=>{let active=true;void apiRequest<Meta>('/api/academic/all-meta').then(r=>{if(active&&r.success&&r.data)setMeta(r.data)});return()=>{active=false}},[]);
 return <section className="mb-6 space-y-3 rounded-2xl border border-slate-300 p-4 dark:border-slate-700">
 <h4 className="font-black">ایجاد حساب غیردانشجویی</h4><p className="text-sm">حساب توسط مدیر ارشد ایجاد می‌شود؛ ورود اول فقط برای تغییر رمز موقت است. مجوزهای تکمیلی را جداگانه تنظیم کنید.</p>
 <form className="grid gap-3 sm:grid-cols-2" onSubmit={async e=>{
  e.preventDefault();setBusy(true);setError('');setCreated(null);
  try{const r=await apiRequest<{mobile:string;temporaryPassword:string}>('/api/admin-management/provision-staff',{method:'POST',body:JSON.stringify({name,mobile,title,access,...(access==='demand'?{scope:{campusId:campus,degreeLevelId:degree,majorId:major}}:{})})});
  if(!r.success||!r.data){setError(r.error||'ایجاد حساب انجام نشد.');return;}setCreated(r.data);setInviteStatus('');setName('');setMobile('');
  }finally{setBusy(false);}
 }}>
 <label>نام و نام خانوادگی<input className="darschin-field mt-1" required value={name} onChange={e=>setName(e.target.value)}/></label>
 <label>شماره همراه<input className="darschin-field mt-1" type="tel" dir="ltr" required value={mobile} onChange={e=>setMobile(e.target.value)}/></label>
 <label>سمت<select className="darschin-field mt-1" value={title} onChange={e=>setTitle(e.target.value as StaffRequestKind)}><option value="other">سایر</option><option value="department-head">مدیر گروه</option><option value="faculty">استاد</option><option value="education">کارشناس آموزش</option><option value="representative">نماینده</option></select></label>
 <label>دسترسی<select className="darschin-field mt-1" required value={access} onChange={e=>setAccess(e.target.value as typeof access)}><option value="">انتخاب کنید</option><option value="demand">نیازسنجی محدود</option><option value="panel">پنل مدیریت عمومی</option></select></label>
 {access==='demand'&&<><label>واحد<select className="darschin-field" required value={campus} onChange={e=>setCampus(e.target.value)}><option value="">انتخاب واحد</option>{meta.campuses.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>مقطع<select className="darschin-field" required value={degree} onChange={e=>{setDegree(e.target.value);setMajor('')}}><option value="">انتخاب مقطع</option>{meta.degreeLevels.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>رشته<select className="darschin-field" required value={major} onChange={e=>setMajor(e.target.value)}><option value="">انتخاب رشته</option>{meta.majors.filter(x=>x.active&&x.degreeLevelId===degree).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></>}
 <button className="dc-primary-action min-h-12 rounded-xl px-4" disabled={busy||!!created||!access}>ایجاد حساب و رمز موقت</button>
 </form>{error&&<p role="alert">{error}</p>}
 {created&&<div className="space-y-2 rounded-xl border p-3" role="status"><p>حساب ایجاد شد. این رمز فقط یک‌بار نمایش داده می‌شود. از مسیر امن به صاحب حساب تحویل دهید.</p><p dir="ltr"> {created.mobile}</p><p dir="ltr" className="break-all font-mono">{created.temporaryPassword}</p><button type="button" className="dc-primary-action min-h-11 rounded-xl px-4" disabled={busy||!!inviteStatus} onClick={async()=>{if(!window.confirm('رمز موقت با پیامک به همین شماره ارسال شود؟'))return;setBusy(true);try{const r=await apiRequest<{status:string}>('/api/sms-center/staff-invite',{method:'POST',body:JSON.stringify({mobile:created.mobile,temporaryPassword:created.temporaryPassword})});setInviteStatus(r.success&&r.data?'نتیجه درخواست: '+r.data.status:(r.error||'نتیجه نامشخص است؛ تکرار نکنید.'));}finally{setBusy(false);}}}>ارسال اطلاعات با پیامک</button>{inviteStatus&&<p role="status">{inviteStatus}</p>}<button type="button" className="dc-secondary-action min-h-11 rounded-xl px-4" onClick={()=>{setCreated(null);void onChanged();}}>اطلاعات را تحویل گرفتم؛ بستن</button></div>}
 </section>;
}
