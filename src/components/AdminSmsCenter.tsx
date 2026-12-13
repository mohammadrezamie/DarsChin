import React, { useEffect, useState } from 'react';
import { MessageSquare, RefreshCw, ShieldCheck, Send, ClipboardList } from 'lucide-react';
import { apiRequest } from '../utils/api';
import { useAuth } from '../context/AuthContext';

type Purpose='login'|'registration'|'password_recovery';
const purposeNames:Record<Purpose,string>={login:'ورود',registration:'ثبت‌نام',password_recovery:'بازیابی رمز'};
type Pattern={text:string;approved:boolean};
type Campaign={id:string;createdAt:string;audience:string;total:number;counts:Record<string,number>;configurationChanged:boolean;pausedReason?:'provider-rejected'|'uncertain';reportBatches:string[];deliveryCounts:Record<string,number>};
const deliveryNames:Record<string,string>={'0':'ارسال به مخابرات','1':'تحویل به گوشی','2':'تحویل نشده','3':'خطای مخابراتی','4':'خطای نامشخص','5':'دریافت توسط مخابرات','6':'دریافت نشده توسط مخابرات','7':'مسدود توسط مقصد','8':'نامشخص','9':'رد توسط مخابرات','10':'لغو اپراتور','11':'ارسال نشده','12':'تلگرام ندارد','13':'در صف اپراتور'};
const statusNames:Record<string,string>={PENDING:'در صف',DISPATCHING:'در حال ارسال',ACCEPTED:'پذیرفته‌شده توسط نیازپرداز',FAILED:'رد شده',UNCERTAIN:'نامشخص',SKIPPED:'گیرنده دیگر واجد شرایط نیست',CANCELLED:'لغو شده',LOGGED:'آزمایشی',NOT_CONFIGURED:'تنظیم نشده'};
type SmsStatus = {
  mode:'log'|'niazpardaz';senderLine:string;otpTemplate:string;otpApproved?:boolean;purposeTemplates?:Partial<Record<Purpose,Pattern>>;announcementTemplate?:string;announcementApproved?:boolean;inviteTemplate?:string;inviteApproved?:boolean;
  readiness: {
    senderConfigured:boolean;apiKeyConfigured:boolean;providerTemplateApproved:boolean;
    canDeliver:boolean;purposes?:Record<Purpose,boolean>;logMode:boolean;announcementReady?:boolean;inviteReady?:boolean;
  };
};
type SmsHistoryRow={
  id:string;purpose:string;recipientMasked:string;status:string;createdAt:string;
  provider:string;providerResultCode?:number;deliveryStatus?:number;deliveryCheckedAt?:string;reportAvailable?:boolean;
};

export const AdminSmsCenter: React.FC = () => {
  const {user}=useAuth();
  const allowed=Boolean(user?.roles.includes('super-admin') ||
    (user?.roles.includes('admin') && user.permissions?.includes('sms.manage')));
  const isRoot=user?.roles.includes('super-admin')===true;
  const [apiKey,setApiKey]=useState(''),[otpApproved,setOtpApproved]=useState(false),[announcement,setAnnouncement]=useState(''),[announcementApproved,setAnnouncementApproved]=useState(false),[invite,setInvite]=useState(''),[inviteApproved,setInviteApproved]=useState(false);
  const [purposeTemplates,setPurposeTemplates]=useState<Partial<Record<Purpose,Pattern>>>({});
  const [campaigns,setCampaigns]=useState<Campaign[]>([]);
  const [reportSelection,setReportSelection]=useState<Record<string,string>>({});
  const [campaignError,setCampaignError]=useState('');
  const loadCampaigns=async()=>{const r=await apiRequest<Campaign[]>('/api/sms-center/campaigns');if(r.success&&Array.isArray(r.data)){setCampaigns(r.data);setCampaignError('')}else setCampaignError(r.error||'صف ارسال در دسترس نیست.');};
  const [audience,setAudience]=useState<'students'|'staff'|'all'>('students');
  const [preview,setPreview]=useState<{count:number;text:string;fingerprint:string;ready:boolean}|null>(null);
  const [settings,setSettings]=useState<SmsStatus|null>(null);
  const [history,setHistory]=useState<SmsHistoryRow[]>([]);
  const [mode,setMode]=useState<'log'|'niazpardaz'>('log');
  const [line,setLine]=useState('');
  const [template,setTemplate]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const refreshHistory=async()=>{const r=await apiRequest<SmsHistoryRow[]>('/api/sms-center/history');if(r.success&&Array.isArray(r.data))setHistory(r.data);else setError(r.error||'تاریخچه دریافت نشد.');};
  const reload=async()=>{
    setError('');
    const [cfg,log]=await Promise.all([
      apiRequest<SmsStatus>('/api/sms-center/settings'),
      apiRequest<SmsHistoryRow[]>('/api/sms-center/history'),
    ]);
    if(!cfg.success || !cfg.data){setError(cfg.error||'اتصال به مرکز پیامک برقرار نشد.');return}
    setPurposeTemplates(cfg.data.purposeTemplates||{});
    if(isRoot)void loadCampaigns();
    setSettings(cfg.data);setMode(cfg.data.mode);setLine(cfg.data.senderLine);
    setTemplate(cfg.data.otpTemplate);setOtpApproved(!!cfg.data.otpApproved);setAnnouncement(cfg.data.announcementTemplate||'');setAnnouncementApproved(!!cfg.data.announcementApproved);setInvite(cfg.data.inviteTemplate||'');setInviteApproved(!!cfg.data.inviteApproved);
    if(log.success) setHistory(log.data||[]);
  };
  useEffect(()=>{if(allowed)void reload()},[allowed]);

  const save=async()=>{
    setBusy(true);setError('');setMessage('');
    try{
      const result=await apiRequest<SmsStatus>('/api/sms-center/settings',{
        method:'PUT',body:JSON.stringify({mode,senderLine:line,otpTemplate:template,otpApproved,purposeTemplates,announcementTemplate:announcement,announcementApproved,inviteTemplate:invite,inviteApproved,...(apiKey.trim()?{apiKey:apiKey.trim()}:{})}),
      });
      if(!result.success){setError(result.error||'ثبت تنظیمات ناموفق بود.');return}
      setApiKey('');setPreview(null);
      setMessage('تنظیمات ذخیره شدند. تغییر حالت به «واقعی» تنها پس از تأیید الگو و تنظیم API Key باعث ارسال خواهد شد.');
      await reload();
    }finally{setBusy(false)}
  };
  if(!allowed)return <p className="darschin-surface p-5 text-sm">برای مشاهدهٔ مرکز پیامک مجوز sms.manage لازم است.</p>;
  return <div dir="rtl" className="darschin-page space-y-5">
    <header className="darschin-surface p-4 sm:p-6">
      <h2 className="flex items-center gap-2 text-xl font-black text-slate-950 dark:text-white">
        <MessageSquare className="h-6 w-6 text-blue-700 dark:text-blue-300"/> مرکز یکپارچهٔ پیامک واحدچی
      </h2>
      <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">
        تنظیم الگوی پیامک ورود و بازیابی، وضعیت اتصال نیازپرداز و سابقهٔ ارسالها بدون نمایش کد OTP یا کلید محرمانه.
      </p>
    </header>
    {error&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">{error}</p>}
    {message&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
    <section className="darschin-surface space-y-4 p-4 sm:p-6">
      <h3 className="text-base font-black">وضعیت اتصال</h3>
      {!settings?<p className="text-sm text-slate-500">در حال خواندن تنظیمات…</p>:(
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['حالت ارسال',settings.mode==='log'?'آزمایشی — بدون تحویل':'نیازپرداز — واقعی'],
            ['کلید محرمانه نیازپرداز',settings.readiness.apiKeyConfigured?'روی سرور تنظیم شده':'تنظیم نشده'],
            ['شماره فرستنده',settings.readiness.senderConfigured?'تعریف شده':'تعریف نشده'],
            ['تأیید الگوی پیام توسط ارائه‌دهنده',settings.readiness.providerTemplateApproved?'تأیید دستی ثبت شده':'منتظر تأیید'],
            ['آمادگی تحویل واقعی',settings.readiness.canDeliver?'آماده':'آماده نیست'],
          ].map(([label,value])=><div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
            <span className="block text-xs font-bold text-slate-500 dark:text-slate-300">{label}</span>
            <strong className="mt-1 block text-sm">{value}</strong>
          </div>)}
        </div>
      )}
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-6 text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
        <ShieldCheck className="ml-2 inline-block h-4 w-4"/>
        کلید API فقط توسط مدیر ارشد ثبت می‌شود، به شکل رمزگذاری‌شده روی سرور ذخیره می‌شود و هرگز از سرور بازگردانده نمی‌شود.
      </div>
    </section>
    {isRoot&&<section className="darschin-surface space-y-4 p-4 sm:p-6">
      <h3 className="text-base font-black">تنظیمات مسیر واحد ارسال</h3>
      <label className="block text-sm font-bold">API Key<input type="password" autoComplete="off" dir="ltr" className="darschin-field mt-2" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder="برای ثبت یا تغییر کلید وارد کنید"/></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-bold">حالت
          <select className="darschin-field mt-2" value={mode} onChange={e=>setMode(e.target.value as 'log'|'niazpardaz')}>
            <option value="log">آزمایشی / بدون پیامک واقعی</option>
            <option value="niazpardaz">ارسال واقعی با نیازپرداز</option>
          </select>
        </label>
        <label className="block text-sm font-bold">شماره یا خط فرستنده
          <input dir="ltr" inputMode="numeric" className="darschin-field mt-2" value={line} onChange={e=>setLine(e.target.value)} placeholder="شماره فرستندهٔ تأییدشده"/>
        </label>
      </div>
      <label className="block text-sm font-bold">قالب کد یک‌بارمصرف
        <textarea className="darschin-field mt-2 min-h-28" rows={3} value={template} onChange={e=>{setTemplate(e.target.value);setOtpApproved(false)}} />
      </label>
      <p className="text-xs leading-6 text-slate-500 dark:text-slate-300">
        فقط یک متغیر <code dir="ltr">{'{code}'}</code> مجاز است. متنِ ارسال واقعی باید قبلاً در پنل ارائه‌دهنده تأیید شده باشد.
      </p>
      <label className="flex gap-2"><input type="checkbox" checked={otpApproved} onChange={e=>setOtpApproved(e.target.checked)}/> متن کد در نیازپرداز تأیید شده است</label>
      <div className="grid gap-3 md:grid-cols-3">{(Object.keys(purposeNames) as Purpose[]).map(p=>{const pattern=purposeTemplates[p];return <div key={p} className="space-y-2 rounded-xl border p-3"><h4 className="font-bold">{purposeNames[p]}</h4><label className="flex gap-2"><input type="checkbox" checked={!!pattern} onChange={e=>setPurposeTemplates(old=>{const next={...old};if(e.target.checked)next[p]={text:'',approved:false};else delete next[p];return next})}/> الگوی مستقل</label>{pattern?<><label className="block text-sm">متن تأییدشده<textarea className="darschin-field mt-1" value={pattern.text} onChange={e=>setPurposeTemplates(old=>({...old,[p]:{text:e.target.value,approved:false}}))}/></label><label className="flex gap-2"><input type="checkbox" checked={pattern.approved} onChange={e=>setPurposeTemplates(old=>({...old,[p]:{...pattern,approved:e.target.checked}}))}/> تأیید نیازپرداز ثبت شد</label></>:<p className="text-xs">از الگوی مشترک کد استفاده می‌شود.</p>}<p className="text-xs">وضعیت ذخیره‌شده: {settings?.readiness.purposes?.[p]?'آماده':'آماده نیست'}</p></div>})}</div>
      <label className="block text-sm font-bold">الگوی اطلاع‌رسانی همگانی<textarea className="darschin-field mt-2" value={announcement} onChange={e=>{setAnnouncement(e.target.value);setAnnouncementApproved(false)}}/></label><label className="flex gap-2"><input type="checkbox" checked={announcementApproved} onChange={e=>setAnnouncementApproved(e.target.checked)}/> متن اطلاع‌رسانی در نیازپرداز تأیید شده است</label>
      <label className="block text-sm font-bold">الگوی دعوت حساب جدید (متغیرهای {'{mobile}'} و {'{password}'})<textarea className="darschin-field mt-2" value={invite} onChange={e=>{setInvite(e.target.value);setInviteApproved(false)}}/></label><label className="flex gap-2"><input type="checkbox" checked={inviteApproved} onChange={e=>setInviteApproved(e.target.checked)}/> متن دعوت در نیازپرداز تأیید شده است</label>
      <button disabled={busy||!settings} type="button" onClick={()=>void save()} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-black text-white disabled:opacity-60"><Send className="h-4 w-4"/> ذخیره تنظیمات</button>
    </section>}
    {isRoot&&<section className="darschin-surface space-y-3 p-4 sm:p-6"><h3 className="font-black">ارسال گروهی</h3><p className="text-sm">فقط حساب‌های فعال با شماره تأییدشده؛ حداکثر ۲۰۰۰ گیرنده در هر درخواست؛ ارسال مرحله‌ای، روزانه حداکثر ۱۰۰۰ شماره و خارج از ساعت سکوت تهران. ابتدا متن و تعداد را بررسی کنید.</p><label>گیرندگان<select className="darschin-field" value={audience} onChange={e=>{setAudience(e.target.value as typeof audience);setPreview(null)}}><option value="students">دانشجویان</option><option value="staff">کارکنان</option><option value="all">همه حساب‌های واجد شرایط</option></select></label><button type="button" className="dc-secondary-action min-h-11 rounded-xl px-4" disabled={busy} onClick={async()=>{setPreview(null);const r=await apiRequest<typeof preview>('/api/sms-center/announcement/preview',{method:'POST',body:JSON.stringify({audience})});if(r.success&&r.data)setPreview(r.data);else setError(r.error||'پیش‌نمایش دریافت نشد.')}}>پیش‌نمایش ارسال</button>{preview&&<div className="space-y-2"><p>تعداد گیرنده: {preview.count.toLocaleString('fa-IR')}</p><p className="whitespace-pre-wrap">{preview.text}</p><button type="button" disabled={busy||!preview.ready} className="dc-primary-action min-h-11 rounded-xl px-4" onClick={async()=>{if(!window.confirm('ارسال پیامک برای این گروه در صف قرار گیرد؟'))return;setBusy(true);try{const r=await apiRequest<{count:number;status:string}>('/api/sms-center/announcement/send',{method:'POST',body:JSON.stringify({audience,fingerprint:preview.fingerprint,confirm:true})});setPreview(null);if(r.success&&r.data){setMessage('ارسال در صف ثبت شد؛ پذیرش یا تحویل هنوز تأیید نشده است.');void loadCampaigns();}else setError(r.error||'نتیجه مشخص نیست؛ ارسال را تکرار نکنید.');}finally{setBusy(false);}}}>تأیید و ثبت در صف</button></div>}</section>}
    {isRoot&&<section className="darschin-surface space-y-3 p-4 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-black">صف و گزارش ارسال گروهی</h3><button type="button" className="dc-secondary-action min-h-11 rounded-xl px-4" onClick={()=>void loadCampaigns()}>به‌روزرسانی صف</button></div>{campaignError&&<p role="alert">{campaignError}</p>}{!campaigns.length&&!campaignError&&<p className="text-sm">ارسال گروهی ثبت نشده است.</p>}{campaigns.map(c=><article key={c.id} className="space-y-2 rounded-xl border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{c.total.toLocaleString('fa-IR')} گیرنده</strong><time className="text-xs">{new Date(c.createdAt).toLocaleString('fa-IR')}</time></div><div className="flex flex-wrap gap-2">{Object.entries(c.counts).map(([k,v])=><span key={k} className="rounded-lg border px-2 py-1 text-xs">{statusNames[k]||k}: {v.toLocaleString('fa-IR')}</span>)}</div>{(c.configurationChanged||c.pausedReason)&&!!c.counts.PENDING&&<p className="text-sm" role="status">{c.configurationChanged?'تنظیمات تغییر کرده است.':c.pausedReason==='provider-rejected'?'نیازپرداز ارسال را رد کرده است.':'نتیجه ارسال نامشخص است.'} صف متوقف است؛ موارد باقی‌مانده را لغو کنید و قبل از ثبت درخواست تازه، وضعیت پیام‌های قبلی را بررسی کنید.</p>}{!!c.reportBatches.length&&<div className="space-y-2 border-t pt-3"><h4 className="text-sm font-bold">گزارش تحویل از نیازپرداز</h4><div className="flex flex-wrap gap-2">{Object.entries(c.deliveryCounts).map(([code,n])=><span className="rounded-lg border px-2 py-1 text-xs" key={code}>{deliveryNames[code]||('کد '+code)}: {n.toLocaleString('fa-IR')}</span>)}</div><p className="text-xs">پذیرش درخواست به معنی تحویل نیست. فقط وضعیت‌های دریافت‌شده از گزارش اپراتور در این قسمت شمارش می‌شوند.</p><label className="block text-sm">شناسه بسته<select dir="ltr" className="darschin-field mt-1" value={reportSelection[c.id]||c.reportBatches[0]} onChange={e=>setReportSelection(old=>({...old,[c.id]:e.target.value}))}>{c.reportBatches.map(batch=><option key={batch} value={batch}>{batch}</option>)}</select></label><button type="button" className="dc-secondary-action min-h-11 rounded-xl px-4" disabled={busy||c.configurationChanged} onClick={async()=>{setBusy(true);setCampaignError('');try{const r=await apiRequest<{matched:number}>('/api/sms-center/campaigns/'+encodeURIComponent(c.id)+'/delivery',{method:'POST',body:JSON.stringify({batch:reportSelection[c.id]||c.reportBatches[0]})});if(!r.success)setCampaignError(r.error||'استعلام ممکن نیست.');else{await loadCampaigns();setMessage('گزارش '+(r.data?.matched??0).toLocaleString('fa-IR')+' شماره به‌روز شد.');}}finally{setBusy(false);}}}>استعلام وضعیت تحویل</button></div>}{!!c.counts.PENDING&&<button type="button" disabled={busy} className="dc-secondary-action min-h-11 rounded-xl px-4" onClick={async()=>{if(!window.confirm('موارد ارسال‌نشده لغو شوند؟'))return;setBusy(true);try{const r=await apiRequest('/api/sms-center/campaigns/'+encodeURIComponent(c.id)+'/cancel',{method:'POST'});if(!r.success)setCampaignError(r.error||'لغو انجام نشد.');else await loadCampaigns();}finally{setBusy(false);}}}>لغو موارد باقی‌مانده</button>}</article>)}</section>}
    <section className="darschin-surface space-y-3 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-base font-black"><ClipboardList className="h-5 w-5"/> تاریخچهٔ ۲۰۰ ارسال اخیر</h3>
        <button type="button" onClick={()=>void refreshHistory()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-bold dark:border-slate-700"><RefreshCw className="h-4 w-4"/> به‌روزرسانی</button>
      </div>
      {!history.length?<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-800">هنوز گزارشی ثبت نشده است.</p>:(
        <div className="darschin-scroll-x">
          <table className="w-full min-w-[580px] text-right text-xs sm:text-sm">
            <thead><tr className="border-b border-slate-200 dark:border-slate-700">
              <th className="p-3">زمان</th><th className="p-3">گیرندهٔ مخفی‌شده</th><th className="p-3">نوع</th><th className="p-3">وضعیت</th><th className="p-3">کانال</th>
            </tr></thead>
            <tbody>{history.map(item=><tr key={item.id} className="border-b border-slate-100 dark:border-slate-800">
              <td className="p-3">{new Date(item.createdAt).toLocaleString('fa-IR')}</td>
              <td dir="ltr" className="p-3">{item.recipientMasked}</td>
              <td className="p-3">{({login:'ورود',registration:'ثبت‌نام',password_recovery:'بازیابی رمز',announcement:'همگانی',staff_invite:'دعوت حساب'} as Record<string,string>)[item.purpose]||item.purpose}</td>
              <td className="p-3">{statusNames[item.status]||item.status}{item.providerResultCode===18&&<span className="block text-xs">متن با الگوی تأییدشده یکسان نیست</span>}{item.deliveryStatus!==undefined&&<span className="block text-xs">گزارش اپراتور: {deliveryNames[String(item.deliveryStatus)]||('کد '+item.deliveryStatus)}</span>}{item.deliveryCheckedAt&&<span className="block text-xs">آخرین استعلام: {new Date(item.deliveryCheckedAt).toLocaleString('fa-IR')}</span>}{isRoot&&item.reportAvailable&&<button type="button" className="dc-secondary-action min-h-11 rounded-lg px-2 mt-1" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{const r=await apiRequest<{matched:boolean}>('/api/sms-center/history/'+encodeURIComponent(item.id)+'/delivery',{method:'POST'});if(!r.success)setError(r.error||'استعلام ممکن نیست.');else{await refreshHistory();setMessage(r.data?.matched?'گزارش تحویل به‌روز شد.':'هنوز وضعیت این گیرنده در گزارش موجود نیست.');}}finally{setBusy(false);}}}>استعلام تحویل</button>}</td><td className="p-3">{item.provider}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  </div>;
};
