import {landingChapters} from '../brand/landing-chapters';
import {useLandingChapters} from '../brand/use-landing-chapters';
import { scrollPreviewSection } from '../brand/preview-section-navigation';
import { vahedchiLandingPreview, vahedchiProduct } from '../brand/vahedchi-preview';
import {VahedchiProductLanding} from './VahedchiProductLanding';
import { VahedchiLockup } from '../brand/VahedchiMark';
import { VahedchiWelcome } from './landing-sections/VahedchiWelcome';
import { BrandMark } from '../components/BrandMark';
import { BrandWordmark } from '../components/BrandWordmark';
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { publicDemoEnabled } from '../config/demo-availability';
import { ArrowLeft, Menu, X } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { HeroSection } from './landing-sections/HeroSection';
import { EligibilitySection } from './landing-sections/EligibilitySection';
import { RecommendationSection } from './landing-sections/RecommendationSection';
import { ScheduleSection } from './landing-sections/ScheduleSection';
import { SyncSection } from './landing-sections/SyncSection';
import { DashboardShowcaseSection } from './landing-sections/DashboardShowcaseSection';
import { DemandShowcaseSection } from './landing-sections/DemandShowcaseSection';

const LegacyLanding: React.FC = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const mainRef=useRef<HTMLElement>(null);
  const headerRef=useRef<HTMLElement>(null);
  const readingRef=useRef<HTMLSpanElement>(null);
  const activeChapter=useLandingChapters(vahedchiLandingPreview,mainRef,headerRef,readingRef);
  const chapterLabel=landingChapters.find(chapter=>chapter.id===activeChapter)?.label;
  const closeMenu = () => setMenuOpen(false);
  useEffect(() => {
    if (!menuOpen) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMenu();
        triggerRef.current?.focus();
      }
      if (event.key !== 'Tab') return;
      const elements = menuRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!elements?.length) return;
      const first = elements[0], last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div dir="rtl" className={"darschin-page dc-landing min-h-screen bg-slate-50 font-[Vazirmatn] text-slate-900 dark:bg-slate-950 dark:text-slate-100"+(vahedchiLandingPreview?" vc-landing":"")}>
      <header ref={headerRef} data-active-chapter={vahedchiLandingPreview?activeChapter:undefined} className="dc-landing-header fixed inset-x-0 top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex h-[4.25rem] max-w-7xl min-w-0 items-center justify-between gap-1.5 px-2.5 min-[380px]:px-3 sm:gap-2 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <button
              ref={triggerRef}
              type="button"
              aria-label="بازکردن منوی اصلی"
              aria-expanded={menuOpen}
              aria-controls="landing-mobile-navigation"
              onClick={() => setMenuOpen(true)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 focus-visible:ring-2 focus-visible:ring-teal-600 xl:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>
          <Link to="/" aria-label={vahedchiLandingPreview?"صفحه اصلی واحدچی":"صفحه اصلی درس‌چین"} className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2.5">
            {vahedchiLandingPreview?<VahedchiLockup/>:<><BrandMark className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"/>
            <span><span className="block text-lg font-black leading-tight dc-brand-name"><BrandWordmark/></span><span className="hidden text-[10px] font-medium text-slate-500 dark:text-slate-400 sm:block">دستیار برنامه‌ریزی تحصیلی</span></span></>}
          </Link>
          </div>

          <nav aria-label="ناوبری صفحه" className="hidden items-center gap-1 xl:flex">
            {vahedchiLandingPreview&&<a href="#vc-studio" aria-current={activeChapter==='vc-studio'?'location':undefined} onClick={scrollPreviewSection} className="rounded-lg px-2 py-2 text-sm font-semibold">آزمایشگاه</a>}
            <Link to="/help" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-teal-300">راهنمای استفاده</Link>
            <a href="#eligibility" aria-current={vahedchiLandingPreview&&activeChapter==='eligibility'?'location':undefined} onClick={scrollPreviewSection} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-teal-300">قوانین آموزشی</a>
            <a href="#recommendations" aria-current={vahedchiLandingPreview&&activeChapter==='recommendations'?'location':undefined} onClick={scrollPreviewSection} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-teal-300">پیشنهاد درس</a>
            <a href="#schedule" aria-current={vahedchiLandingPreview&&activeChapter==='schedule'?'location':undefined} onClick={scrollPreviewSection} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-teal-300">برنامه هفتگی</a>
            <a href="#data-flow" aria-current={vahedchiLandingPreview&&activeChapter==='data-flow'?'location':undefined} onClick={scrollPreviewSection} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-teal-300">ورود داده</a>
            <a href="#workspaces" aria-current={vahedchiLandingPreview&&activeChapter==='workspaces'?'location':undefined} onClick={scrollPreviewSection} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-teal-300">امکانات سامانه</a>
          </nav>

          <div className="flex min-w-0 shrink-0 items-center gap-0.5 sm:gap-2">
            <ThemeToggle />
            {publicDemoEnabled && <Link to="/demo/student" className="hidden lg:inline-flex min-h-10 items-center rounded-xl border border-teal-200 bg-teal-50 px-3 text-sm font-extrabold text-teal-800 hover:bg-teal-100 dark:border-teal-900 dark:bg-teal-950 dark:text-teal-200">تست رایگان دمو</Link>}
            <Link to="/login" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-2.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:px-3 sm:text-sm dark:text-slate-200 dark:hover:bg-slate-800">ورود</Link>
            <Link to="/register" className="hidden sm:inline-flex items-center gap-2 rounded-full dc-primary-action px-3.5 py-2.5 text-sm font-extrabold transition sm:px-4">
              ثبت‌نام <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </div>
        {vahedchiLandingPreview&&<div className="vc-reading-track" aria-hidden="true"><span ref={readingRef} data-read-fraction="0"/></div>}
      </header>
      {menuOpen && (
        <div className="fixed inset-0 z-[80] xl:hidden" dir="rtl">
          <div role="presentation" className="absolute inset-0 bg-slate-950/60"
            onClick={() => { closeMenu(); triggerRef.current?.focus(); }} />
          <nav
            ref={menuRef}
            id="landing-mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="منوی اصلی صفحه"
            className="darschin-drawer absolute inset-y-0 right-0 flex w-[min(90vw,360px)] max-w-full flex-col overflow-y-auto border-l border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-700">
              <strong className="text-lg font-black text-slate-950 dark:text-white">{vahedchiLandingPreview?"منوی واحدچی":"منوی درس‌چین"}</strong>
              <button ref={closeRef} type="button" aria-label="بستن منوی اصلی" onClick={() => { closeMenu(); triggerRef.current?.focus(); }}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-slate-800">
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-1 text-sm font-bold">
              {vahedchiLandingPreview&&<p className="vc-drawer-chapter">بخش فعلی: <strong>{chapterLabel}</strong></p>}
              {(vahedchiLandingPreview?landingChapters.map(chapter=>({href:'#'+chapter.id,label:chapter.label})) : [
                { href: '#eligibility', label: 'قوانین آموزشی' },
                { href: '#recommendations', label: 'پیشنهاد درس' },
                { href: '#schedule', label: 'برنامه هفتگی' },
                { href: '#data-flow', label: 'ورود داده' },
                { href: '#workspaces', label: 'امکانات سامانه' },
                { href: '#demand-showcase', label: 'ابزار نیازسنجی' },
              ]).map(item => (
                <a key={item.href} href={item.href} onClick={event=>{scrollPreviewSection(event);closeMenu();}} aria-current={vahedchiLandingPreview&&item.href==='#'+activeChapter?'location':undefined}
                  className="flex min-h-12 items-center rounded-xl px-4 text-slate-800 hover:bg-teal-50 dark:text-slate-100 dark:hover:bg-slate-800">
                  {item.label}
                </a>
              ))}
              <div className="mt-4 space-y-2 rounded-xl bg-teal-50 p-3 dark:bg-teal-950/40">
                <p className="text-xs font-bold text-teal-950 dark:text-teal-200">ورود آزمایشی بدون شماره، رمز یا ثبت‌نام</p>
                {publicDemoEnabled && <Link to="/demo/student" onClick={closeMenu} className="flex min-h-11 items-center justify-center rounded-xl bg-teal-800 text-white">دموی دانشجو</Link>}
              </div>
              <Link to="/help" onClick={closeMenu} className="mt-3 flex min-h-12 items-center rounded-xl px-4 text-slate-800 hover:bg-teal-50 dark:text-slate-100 dark:hover:bg-slate-800">راهنمای استفاده و سؤالات متداول</Link>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
                <Link to="/login" onClick={closeMenu} className="flex min-h-12 items-center justify-center rounded-xl border border-slate-300 text-slate-900 dark:border-slate-700 dark:text-white">ورود</Link>
                <Link to="/register" onClick={closeMenu} className="flex min-h-12 items-center justify-center rounded-full dc-primary-action">ثبت‌نام</Link>
              </div>
            </div>
          </nav>
        </div>
      )}

      <main ref={mainRef} className={vahedchiLandingPreview?'vc-main':undefined}>
        {vahedchiLandingPreview&&<VahedchiWelcome/>}
        {!vahedchiLandingPreview&&<HeroSection brandPreview={vahedchiLandingPreview} />}
        {publicDemoEnabled && !vahedchiLandingPreview && <section aria-label="انتخاب دسترسی دمو" className="darschin-demo-entry relative mx-auto -mt-3 mb-10 max-w-7xl px-3 sm:px-6 lg:px-8">
          <div className="darschin-demo-entry__body dc-demo-entry grid min-w-0 gap-4 rounded-[1.75rem] border border-teal-200/80 p-4 shadow-[0_22px_60px_-32px_rgba(37,99,235,0.35)] sm:grid-cols-[1fr_auto] sm:items-center sm:p-7 dark:border-teal-950/70">
            <div>
              <p className="text-xs font-black tracking-wide text-teal-800 dark:text-teal-300">پایلوت دانشگاه آزاد · مهندسی برق کارشناسی · علوم و تحقیقات</p>
              <h2 className="mt-2 text-xl font-black text-slate-950 sm:text-2xl dark:text-white">بدون ساخت حساب، میز کار دانشجو را امتحان کن</h2>
              <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">دموی دانشجو با اطلاعات ساختگی کار می‌کند؛ می‌توانی بدون رمز، شماره یا ثبت‌نام امتحانش کنی. هیچ درسی در دانشگاه ثبت نمی‌شود.</p>
            </div>
            <div className="darschin-demo-entry__actions sm:justify-end">
              <Link to="/demo/student" className="inline-flex min-h-12 min-w-0 flex-[1_1_130px] items-center justify-center rounded-full dc-primary-action px-4 text-center text-sm font-black leading-6 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:flex-none sm:px-5">ورود دمو دانشجو</Link>
              <Link to="/demo" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full dc-secondary-action px-4 text-sm font-bold sm:flex-none">برنامه‌ریز ساده</Link>
            </div>
          </div>
        </section>}
        <div id={vahedchiLandingPreview?'hero':undefined} className={vahedchiLandingPreview?'vc-feature-chapter':undefined}>
          <DashboardShowcaseSection />
        </div>
        <EligibilitySection />
        <RecommendationSection />
        <ScheduleSection />
        <SyncSection />
        <DemandShowcaseSection />

        <section id={vahedchiLandingPreview?'vc-next':undefined} className="dc-final-cta relative overflow-hidden bg-slate-950 px-4 py-20 text-center text-white sm:px-6 sm:py-28 lg:px-8">
          <div className="relative mx-auto max-w-4xl">
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-teal-200">قدم بعدی، برنامه‌ریزی دقیق‌تر</span>
            <h2 className="mb-6 text-3xl font-black leading-tight sm:text-4xl md:text-5xl">مسیر تحصیلی‌ات را یک‌جا ببین</h2>
            <p className="mx-auto mb-9 max-w-2xl text-base leading-8 text-slate-300 sm:text-lg">
              سوابق درسی، وضعیت ارائه‌ها و انتخاب‌های برنامه هفتگی را در یک فضای منظم دنبال کن. نتیجه نهایی به کامل‌بودن و صحت اطلاعات آموزشی وابسته است.
            </p>
            <Link to="/register" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3 font-black text-teal-800 transition hover:-translate-y-0.5 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30">
              ساخت حساب کاربری <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      
    </div>
  );
};

export const Landing: React.FC=()=>vahedchiProduct?<VahedchiProductLanding/>:<LegacyLanding/>;
