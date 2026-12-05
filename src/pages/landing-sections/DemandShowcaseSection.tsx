import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BarChart3, ClipboardList, Layers3, UsersRound } from 'lucide-react';
import { publicDemoEnabled } from '../../config/demo-availability';

export function DemandShowcaseSection(){
  return <section id="demand-showcase" dir="rtl" aria-labelledby="demand-showcase-title" className="dc-landing-band scroll-mt-24 px-4 py-14 sm:px-6 sm:py-20 lg:px-8" data-tone="aqua">
    <div className="mx-auto max-w-7xl">
      <div className="dc-landing-glass dc-demand-showcase grid min-w-0 items-center gap-6 rounded-[2rem] border p-5 sm:p-8 lg:grid-cols-[1fr_.85fr] lg:gap-10 lg:p-10">
        <div className="min-w-0">
          <span className="dc-section-tag"><ClipboardList aria-hidden="true" className="h-4 w-4"/> نیازسنجی ترم آینده</span>
          <h2 id="demand-showcase-title" className="dc-display-title mt-4 text-[clamp(1.7rem,5vw,2.7rem)]">قبل از شروع ترم، <span className="dc-section-accent">نیاز درسی را روشن کن.</span></h2>
          <p className="mt-4 text-sm leading-8 text-slate-600 dark:text-slate-300 sm:text-base">دانشجو درس‌های موردنیاز خود را اعلام می‌کند؛ مدیر گروه می‌تواند پاسخ‌ها را در محدودهٔ مجاز بررسی کند و برای ارائهٔ دروس تصمیم بگیرد.</p>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            {publicDemoEnabled?<><Link className="dc-primary-action flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-center text-sm font-bold" to="/demo/student?tab=demand">آشنایی با نیازسنجی دانشجو <ArrowLeft aria-hidden="true" className="h-4 w-4"/></Link>
              <Link className="dc-secondary-action flex min-h-12 items-center justify-center rounded-xl px-3 text-center text-sm font-bold" to="/demo/admin?tab=demand">آشنایی با گزارش مدیر گروه</Link></>:<Link to="/login" className="dc-primary-action flex min-h-12 items-center justify-center rounded-xl px-3 text-sm font-bold">ورود به حساب کاربری</Link>}
          </div>
          <p className="mt-4 text-xs leading-6 text-slate-500 dark:text-slate-400">نیازسنجی به معنی ثبت‌نام رسمی یا تضمین ارائهٔ درس نیست.</p>
        </div>
        <div className="dc-demand-flow grid min-w-0 gap-3" aria-label="مراحل نیازسنجی">
          {[
            {icon:ClipboardList,title:'اعلام نیاز دانشجو',description:'انتخاب درس‌های موردنیاز برای ترم آینده',tone:'blue'},
            {icon:Layers3,title:'تفکیک محدودهٔ آموزشی',description:'بررسی چارت و ورودی مربوط به فرم',tone:'violet'},
            {icon:BarChart3,title:'گزارش مدیر گروه',description:'مرور پاسخ‌ها و آمار دروس در حوزهٔ مجاز',tone:'aqua'},
          ].map(({icon:Icon,title,description,tone},index)=><div key={title} className="dc-landing-panel flex min-w-0 items-center gap-3 rounded-2xl border p-4" data-tone={tone}>
            <span className="dc-workspace-icon !h-12 !w-12"><Icon aria-hidden="true" className="h-6 w-6"/></span>
            <div className="min-w-0 flex-1"><h3 className="text-sm font-extrabold leading-7">{title}</h3><p className="text-xs leading-6 text-slate-600 dark:text-slate-300">{description}</p></div>
            <span aria-hidden="true" className="dc-flow-number tabular-nums">{(index+1).toLocaleString('fa-IR')}</span>
          </div>)}
          <div className="flex items-start gap-2 px-2 text-xs leading-6 text-slate-500 dark:text-slate-400"><UsersRound aria-hidden="true" className="mt-1 h-4 w-4 shrink-0"/> نمونهٔ فرایند، بدون اطلاعات واقعی دانشجویان</div>
        </div>
      </div>
    </div>
  </section>;
}
