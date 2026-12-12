import { brandIdentity, brandCopy } from '../brand/brand-identity';
import React from 'react';
import { ThemeToggle } from './ThemeToggle';

/** Decorative course-grid artwork is language-independent. Forms stay native. */
export function AuthPageFrame({children}:{children:React.ReactNode}){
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
