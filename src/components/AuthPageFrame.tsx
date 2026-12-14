import { brandIdentity, brandCopy } from '../brand/brand-identity';
import React from 'react';
import { ThemeToggle } from './ThemeToggle';
import {vahedchiProduct} from '../brand/vahedchi-preview';
import {VahedchiMark} from '../brand/VahedchiMark';
import {VahedchiThemeControl} from '../brand/VahedchiThemeControl';
import {Link} from 'react-router-dom';
import {ShieldCheck,BookOpen,CalendarDays} from 'lucide-react';

/** Decorative course-grid artwork is language-independent. Forms stay native. */
export function AuthPageFrame({children}:{children:React.ReactNode}){
  if(vahedchiProduct)return <main dir="rtl" className="vh-auth" data-product-auth="true">
    <div className="vh-auth-body"><div className="vh-auth-theme"><Link to="/" className="vh-auth-home vh-auth-brand" aria-label="صفحهٔ اصلی واحدچی"><VahedchiMark/><span><strong translate="no">واحدچی</strong><small lang="en" dir="ltr" translate="no">VAHEDCHI</small></span></Link><VahedchiThemeControl segmented/></div>{import.meta.env.VITE_STATIC_PREVIEW==='true'&&<p className="vh-auth-preview-note">این نسخهٔ نمایشی است؛ ورود و ثبت‌نام واقعی در آن فعال نیست.</p>}{children}<div className="vh-auth-footer"><span><ShieldCheck size={17} aria-hidden="true"/> اطلاعات حساب را محرمانه نگه دار.</span><Link to="/help">راهنما و پشتیبانی</Link></div></div>
    <aside className="vh-auth-aside" aria-label="معرفی واحدچی"><VahedchiMark/><p className="vh-eyebrow">برنامه‌ریزی تحصیلی، یکپارچه</p><h2>ترم بعدت را<br/>با برنامه شروع کن.</h2><p>پرونده تحصیلی، درس‌ها و استادها را کنار هم ببین و برنامه‌ای متناسب با شرایط خودت بساز.</p><div className="vh-auth-aside-steps"><span><BookOpen size={22} aria-hidden="true"/> پرونده و سوابق تحصیلی</span><span><CalendarDays size={22} aria-hidden="true"/> برنامه هفتگی و اولویت‌ها</span></div></aside>
  </main>;
  return <div dir="rtl" className="darschin-page dc-auth-page min-h-screen px-4 py-6 sm:px-6 sm:py-10">
    <div className="dc-auth-layout mx-auto max-w-6xl">
      <div className="dc-auth-form-column min-w-0">
        <div className="mb-4 flex justify-end"><ThemeToggle/></div>
        {children}
      </div>
      <aside className="dc-auth-visual hidden lg:flex" aria-label={brandCopy("برنامه‌ریزی تحصیلی با درس‌چین")}>
        <div className="dc-auth-visual-inner">
          <img src={import.meta.env.BASE_URL+'art/academic-layers.svg'} alt="" aria-hidden="true" width={640} height={480} decoding="async" className="dc-auth-art"/>
          <div className="relative px-6 pb-8">
            <p className="dc-auth-eyebrow">{brandIdentity.name} · برنامه‌ریزی تحصیلی</p>
            <h2 className="dc-display-title mt-3 text-3xl">ترم بعدت را مرتب‌تر بچین.</h2>
            <p className="mt-3 text-sm leading-8 text-slate-600 dark:text-slate-300">چارت، نیازسنجی دروس و برنامهٔ هفتگی در یک محیط منظم.</p>
          </div>
        </div>
      </aside>
    </div>
  </div>;
}
