import { productIdentity } from '../config/product-identity';
import { BrandMark } from '../components/BrandMark';
import { BrandWordmark } from '../components/BrandWordmark';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { landingSections, landingSectionId } from './landing-sections/landing-navigation';
import { publicDemoEnabled } from '../config/demo-availability';
import { ArrowLeft, Menu, X, LayoutGrid, ShieldCheck, Lightbulb, CalendarDays, Database, ChartNoAxesCombined } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { HeroSection } from './landing-sections/HeroSection';
import { EligibilitySection } from './landing-sections/EligibilitySection';
import { RecommendationSection } from './landing-sections/RecommendationSection';
import { ScheduleSection } from './landing-sections/ScheduleSection';
import { SyncSection } from './landing-sections/SyncSection';
import { DashboardShowcaseSection } from './landing-sections/DashboardShowcaseSection';
import { DemandShowcaseSection } from './landing-sections/DemandShowcaseSection';

const Landing: React.FC = () => {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDialogElement>(null);
  const desktopNavRef = useRef<HTMLElement>(null);
  const icons = {workspaces: LayoutGrid, eligibility: ShieldCheck, recommendations: Lightbulb, schedule: CalendarDays, 'data-flow': Database, 'demand-showcase': ChartNoAxesCombined};
  const closeMenu = () => {
    if (menuRef.current?.open) menuRef.current.close();
    setMenuOpen(false);
  };
  const dismissMenu = () => { closeMenu(); triggerRef.current?.focus(); };
  const focusSection = (hash: string) => {
    const id = landingSectionId(hash);
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    target.querySelector<HTMLElement>('h2')?.focus({preventScroll:true});
    target.scrollIntoView({block:'start',behavior:'instant'});
  };
  useEffect(() => { focusSection(location.hash); }, [location.hash]);
  const sectionDestination = (id: string) => ({pathname: '/', search: location.search, hash: '#'+id});
  const followSection = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    closeMenu();
    if (location.hash === '#'+id) {
      event.preventDefault();
      focusSection(location.hash);
    }
  };
  useEffect(() => {
    if (!menuOpen) return;
    const dialog = menuRef.current;
    if (!dialog) return;
    const oldOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const desktop = window.matchMedia('(min-width: 1280px)');
    const onDesktop = () => {
      if (!desktop.matches) return;
      if (dialog.open) dialog.close();
      setMenuOpen(false);
      desktopNavRef.current?.querySelector<HTMLElement>('a[href]')?.focus();
    };
    desktop.addEventListener('change', onDesktop);
    onDesktop();
    return () => {
      desktop.removeEventListener('change', onDesktop);
      if (dialog.open) dialog.close();
      document.body.style.overflow = oldOverflow;
    };
  }, [menuOpen]);
  const wrapTab = (event: React.KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'Tab') return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')).filter(el=>el.tabIndex>=0 && el.getClientRects().length>0);
    if (!items.length) return;
    const first = items[0], last = items[items.length-1];
    if (event.shiftKey && document.activeElement===first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement===last) { event.preventDefault(); first.focus(); }
  };

  return (
    <div dir="rtl" className="darschin-page dc-landing dc-editorial-landing min-h-screen bg-slate-50 font-[Vazirmatn] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="dc-landing-header dc-editorial-header fixed inset-x-0 top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/85">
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
          <Link to="/" aria-label={`صفحه اصلی ${productIdentity.nameFa}`} className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2.5">
            <BrandMark className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"/>
            <span><span className="block text-lg font-black leading-tight dc-brand-name"><BrandWordmark/></span><span className="hidden text-[10px] font-medium text-slate-500 dark:text-slate-400 sm:block">دستیار برنامه‌ریزی تحصیلی</span></span>
          </Link>
          </div>

          <nav ref={desktopNavRef} aria-label="ناوبری صفحه" className="hidden min-w-0 items-center gap-0.5 xl:flex">
            {landingSections.map(item => (
              <Link key={item.id} to={sectionDestination(item.id)} onClick={event=>followSection(event,item.id)}
                aria-current={location.hash==='#'+item.id?'location':undefined}
                className="dc-glass-segment inline-flex min-h-11 items-center whitespace-nowrap rounded-xl px-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-slate-200 dark:hover:bg-slate-800 aria-[current=location]:bg-teal-50 aria-[current=location]:text-teal-800 dark:aria-[current=location]:bg-teal-950 dark:aria-[current=location]:text-teal-300">{item.label}</Link>
            ))}
            <Link to="/help" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-xl px-2 text-xs font-bold text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-slate-200 dark:hover:bg-slate-800">راهنما</Link>
          </nav>

          <div className="flex min-w-0 shrink-0 items-center gap-0.5 sm:gap-2">
            <ThemeToggle />
            <Link to="/login" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-2.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:px-3 sm:text-sm dark:text-slate-200 dark:hover:bg-slate-800">ورود</Link>
            <Link to="/register" className="hidden sm:inline-flex items-center gap-2 rounded-full dc-primary-action px-3.5 py-2.5 text-sm font-extrabold transition sm:px-4">
              ثبت‌نام <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>
      <dialog ref={menuRef} id="landing-mobile-navigation" dir="rtl" aria-modal="true" aria-label="منوی اصلی صفحه"
        className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-inherit backdrop:bg-slate-950/60 [&:not([open])]:hidden"
        onCancel={event=>{event.preventDefault();dismissMenu();}} onKeyDown={wrapTab}
        onClick={event=>{if(event.target===event.currentTarget)dismissMenu();}}>
          <div className="darschin-drawer absolute inset-y-0 right-0 flex w-[min(90vw,360px)] max-w-full flex-col overflow-y-auto border-l border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-700">
              <strong className="text-lg font-black text-slate-950 dark:text-white">منوی {productIdentity.nameFa}</strong>
              <button ref={closeRef} type="button" aria-label="بستن منوی اصلی" onClick={dismissMenu}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-slate-800">
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-1 text-sm font-bold">
              <nav aria-label="بخش‌های صفحه" className="space-y-1">
                {landingSections.map(item => {
                  const Icon = icons[item.id];
                  return <Link key={item.id} to={sectionDestination(item.id)} onClick={event=>followSection(event,item.id)}
                    aria-current={location.hash==='#'+item.id?'location':undefined}
                    className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-slate-800 hover:bg-teal-50 focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-slate-100 dark:hover:bg-slate-800 aria-[current=location]:bg-teal-50 dark:aria-[current=location]:bg-teal-950">
                    <span data-tone={item.tone} className="dc-workspace-icon"><Icon aria-hidden="true" className="h-4 w-4"/></span>{item.label}
                  </Link>;
                })}
              </nav>
              {publicDemoEnabled && <div className="mt-4 space-y-2 rounded-xl bg-teal-50 p-3 dark:bg-teal-950/40">
                <p className="text-xs font-bold text-teal-950 dark:text-teal-200">ورود آزمایشی بدون شماره، رمز یا ثبت‌نام</p>
                <Link to="/demo/student" onClick={closeMenu} className="flex min-h-11 items-center justify-center rounded-full dc-primary-action">دموی دانشجو</Link>
              </div>}
              <Link to="/help" onClick={closeMenu} className="mt-3 flex min-h-12 items-center rounded-xl px-4 text-slate-800 hover:bg-teal-50 dark:text-slate-100 dark:hover:bg-slate-800">راهنمای استفاده و سؤالات متداول</Link>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
                <Link to="/login" onClick={closeMenu} className="flex min-h-12 items-center justify-center rounded-xl border border-slate-300 text-slate-900 dark:border-slate-700 dark:text-white">ورود</Link>
                <Link to="/register" onClick={closeMenu} className="flex min-h-12 items-center justify-center rounded-full dc-primary-action">ثبت‌نام</Link>
              </div>
            </div>
          </div>
      </dialog>

      <main>
        <HeroSection />
        {publicDemoEnabled && <section aria-label="انتخاب دسترسی دمو" className="darschin-demo-entry relative mx-auto -mt-3 mb-10 max-w-7xl px-3 sm:px-6 lg:px-8">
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
        <DashboardShowcaseSection />
        <EligibilitySection />
        <RecommendationSection />
        <ScheduleSection />
        <SyncSection />
        <DemandShowcaseSection />

        <section className="dc-final-cta dc-editorial-final relative overflow-hidden bg-slate-950 px-4 py-20 text-center text-white sm:px-6 sm:py-28 lg:px-8">
          <div className="relative mx-auto max-w-4xl">
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-teal-200">قدم بعدی، برنامه‌ریزی دقیق‌تر</span>
            <h2 className="mb-6 text-3xl font-black leading-tight sm:text-4xl md:text-5xl">ترم آینده، یک تصمیم آگاهانه‌تر</h2>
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

export { Landing };
