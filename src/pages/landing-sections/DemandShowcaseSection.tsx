import React from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, ArrowLeft } from 'lucide-react';
import { publicDemoEnabled } from '../../config/demo-availability';

/** A supporting module, not the product's primary positioning. */
export function DemandShowcaseSection(){
  return <section id="demand-showcase" dir="rtl" aria-labelledby="demand-showcase-title" className="scroll-mt-24 mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8" data-tone="aqua">
    <div className="dc-landing-panel flex min-w-0 flex-col gap-4 rounded-3xl border p-5 sm:p-6 lg:flex-row lg:items-center">
      <span className="dc-workspace-icon !h-12 !w-12"><ClipboardList aria-hidden="true" className="h-6 w-6"/></span>
      <div className="min-w-0 flex-1">
        <h2 tabIndex={-1} id="demand-showcase-title" className="text-lg font-extrabold">ابزار نیازسنجی ترم آینده</h2>
        <p className="mt-1 text-sm leading-7 text-slate-600 dark:text-slate-300">اعلام نیاز درسی دانشجویان و بررسی گزارش‌های مجاز توسط مدیر گروه.</p>
        <p className="mt-1 text-xs leading-6 text-slate-500 dark:text-slate-400">نیازسنجی به معنی ثبت‌نام رسمی یا تضمین ارائهٔ درس نیست.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {publicDemoEnabled?<><Link className="dc-secondary-action flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold" to="/demo/student?tab=demand">آشنایی با نیازسنجی دانشجو <ArrowLeft aria-hidden="true" className="h-4 w-4"/></Link>
        {import.meta.env.VITE_STATIC_PREVIEW === 'true' && <Link className="dc-secondary-action flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-bold" to="/demo/admin?tab=demand">آشنایی با گزارش مدیر گروه</Link>}</>:<Link to="/login" className="dc-secondary-action flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-bold">ورود به حساب کاربری</Link>}
      </div>
    </div>
  </section>;
}
