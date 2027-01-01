import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { publicDemoEnabled } from '../config/demo-availability';
import { isOfflinePreview } from '../config/preview-boundary';

/** Static previews never collect account credentials or simulate a real CAPTCHA. */
export const staticAuthPreview = isOfflinePreview();
export function AuthPreviewNotice() {
  return <section aria-label="محدودیت ورود در پیش‌نمایش" className="dc-auth-challenge space-y-3 rounded-2xl border p-4">
    <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
      <ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0" /> ورود واقعی در این پیش‌نمایش فعال نیست
    </div>
    <p role="status" className="text-sm leading-7 text-slate-700 dark:text-slate-300">این نسخه به سرور احراز هویت و کپچا متصل نیست. شماره موبایل، رمز یا کد امنیتی واقعی وارد نکنید.</p>
    {publicDemoEnabled && <Link to="/demo/student" className="dc-primary-action inline-flex min-h-11 items-center justify-center px-4 text-sm font-bold">مشاهده محیط آزمایشی دانشجو</Link>}
  </section>;
}
