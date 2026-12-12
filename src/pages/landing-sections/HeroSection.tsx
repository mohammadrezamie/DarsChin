import { VahedchiMark } from '../../brand/VahedchiMark';
import { BrandMark } from '../../components/BrandMark';
import { detectPlanConflicts } from '../../domain/plan-conflicts';
import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router-dom';
import { publicDemoEnabled } from '../../config/demo-availability';
import { AlertTriangle, ArrowLeft, BookOpen, CalendarDays, Check, Clock3, GraduationCap, LayoutGrid, ShieldCheck, Sparkles, WandSparkles } from 'lucide-react';

type DemoOffering = { id: string; name: string; code: string; units: number; day: string; time: string; start: string; end: string; tone: 'blue'|'violet'|'aqua'|'amber' };

const demoOfferings: DemoOffering[] = [
  { id: 'math-2', name: 'ریاضی عمومی ۲', code: 'نمونه درس ۰۱', units: 3, day: 'شنبه', time: '۰۸:۰۰ تا ۱۰:۰۰', start:'08:00', end:'10:00', tone:'blue' },
  { id: 'logic', name: 'مدارهای منطقی', code: 'نمونه درس ۰۲', units: 3, day: 'یکشنبه', time: '۱۰:۰۰ تا ۱۲:۰۰', start:'10:00', end:'12:00', tone:'violet' },
  { id: 'physics', name: 'فیزیک ۲', code: 'نمونه درس ۰۳', units: 3, day: 'سه‌شنبه', time: '۱۳:۰۰ تا ۱۵:۰۰', start:'13:00', end:'15:00', tone:'aqua' },
  { id: 'electronics', name: 'الکترونیک ۱', code: 'نمونه درس ۰۴', units: 3, day: 'شنبه', time: '۰۹:۰۰ تا ۱۱:۰۰', start:'09:00', end:'11:00', tone:'amber' },
];

const persianNumber = (value: number) => new Intl.NumberFormat('fa-IR').format(value);

export const HeroSection: React.FC<{brandPreview?:boolean}> = ({brandPreview=false}) => {
  const prefersReducedMotion = useReducedMotion();
  const heroAnimation = (y: number) => prefersReducedMotion ? false : { opacity: 0, y };
  const demoAnimation = prefersReducedMotion ? false : { opacity: 0, y: 24, scale: 0.985 };
  const [selectedIds, setSelectedIds] = useState<string[]>(['math-2', 'logic']);
  const selectedOfferings = useMemo(() => demoOfferings.filter((offering) => selectedIds.includes(offering.id)), [selectedIds]);
  const selectedUnits = selectedOfferings.reduce((total, offering) => total + offering.units, 0);
  const conflicts = useMemo(() => detectPlanConflicts(selectedOfferings.map(o=>({id:o.id,courseId:o.id,dayOfWeek:o.day,startTime:o.start,endTime:o.end,examDate:''}))),[selectedOfferings]);
  const conflictingIds = new Set(conflicts.flatMap(c=>c.offeringIds));
  const attendanceDays = new Set(selectedOfferings.map(o=>o.day)).size;
  const toggleOffering = (id: string) => setSelectedIds((current) =>
    current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id],
  );

  return (
    <section id="hero" dir="rtl" className={"dc-hero scroll-mt-24 relative isolate overflow-hidden px-4 pb-12 pt-24 sm:px-6 sm:pb-24 sm:pt-36 lg:px-8"+(brandPreview?" vc-demo-only":"")}>

      <div className={"mx-auto grid min-w-0 max-w-7xl items-center gap-8 lg:grid-cols-[0.92fr_1.08fr] lg:gap-16"+(brandPreview?" vc-demo-grid":"")}>
        {!brandPreview&&<div className="relative z-10 text-right">
          <motion.div initial={heroAnimation(12)} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}
            className="mb-6 inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-white/75 px-4 py-2 text-sm font-bold text-teal-800 shadow-sm backdrop-blur dark:border-teal-400/20 dark:bg-slate-900/70 dark:text-teal-300">
            <Sparkles className="h-4 w-4" /> برنامه‌ریزی تحصیلی، با دید روشن‌تر
          </motion.div>

          <motion.h1 initial={heroAnimation(18)} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.06 }}
            className="dc-display-title mb-5 max-w-2xl text-[clamp(1.9rem,7.5vw,3.65rem)] font-black leading-[1.45] text-slate-950 dark:text-white">
            مسیر تحصیلی‌ات را
            <span className="mt-1 block dc-brand-text dc-hero-accent">هوشمندانه بچین.</span>
          </motion.h1>

          <motion.p initial={heroAnimation(14)} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.12 }}
            className="mb-8 max-w-xl text-base leading-8 text-slate-600 dark:text-slate-300 sm:text-lg">
            از چارت و سوابق تحصیلی تا بررسی پیش‌نیازها، مقایسهٔ درس‌ها، برنامهٔ هفتگی و آماده‌سازی صف ثبت؛ مسیر انتخاب واحد را یک‌جا مدیریت کن.
          </motion.p>

          <motion.div initial={heroAnimation(12)} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.18 }} className="mb-4 flex flex-col gap-2.5 min-[380px]:flex-row min-[380px]:flex-wrap">
            <Link to={publicDemoEnabled ? '/demo/student' : '/register'} className="inline-flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full dc-primary-action px-4 py-3 text-center text-sm font-extrabold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-600/30 sm:flex-none sm:px-6 sm:text-base">
              {publicDemoEnabled ? 'تست رایگان پنل دانشجو' : 'شروع استفاده از درس‌چین'} <ArrowLeft className="h-4 w-4" />
            </Link>
            <Link to="/register" className="inline-flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full dc-secondary-action px-4 py-3 text-center text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-600/20 sm:flex-none sm:px-6 sm:text-base dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:hover:border-teal-600">
              ساخت حساب کاربری
            </Link>
          </motion.div>

          <p className="mb-7 flex flex-wrap items-center gap-2 text-xs font-semibold leading-6 text-slate-500 dark:text-slate-400">
            <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            دمو بدون شماره و رمز · داده‌ها نمونه‌اند · هیچ ثبت خودکاری در سامانهٔ رسمی دانشگاه انجام نمی‌شود
          </p>
          <div aria-label="مزیت‌های اصلی" className="grid max-w-xl grid-cols-3 gap-2 sm:gap-3">
            {[
              { icon: ShieldCheck, title: 'بررسی شرایط', description: 'دلایل قابل فهم برای وضعیت درس‌ها' },
              { icon: CalendarDays, title: 'برنامه هفتگی', description: 'نمایش انتخاب‌ها در کنار هم' },
              { icon: LayoutGrid, title: 'اولویت‌بندی', description: 'مدیریت ساده‌تر گزینه‌ها' },
            ].map(({ icon: Icon, title, description },index) => (
              <div key={title} className="flex min-w-0 flex-col items-center gap-2 rounded-2xl dc-hero-feature border border-slate-200/70 bg-white/65 p-2.5 text-center shadow-sm backdrop-blur-sm sm:flex-row sm:items-start sm:gap-3 sm:p-3 sm:text-right dark:border-slate-800 dark:bg-slate-900/55">
                <span data-tone={index===0?"aqua":index===1?"violet":"blue"} className="dc-feature-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"><Icon className="h-4 w-4" /></span>
                <span className="min-w-0"><span className="block break-words text-[11px] font-extrabold leading-5 text-slate-900 sm:text-sm dark:text-white">{title}</span><span className="mt-1 hidden text-xs leading-5 text-slate-500 sm:block dark:text-slate-400">{description}</span></span>
              </div>
            ))}
          </div>
        </div>}

        <motion.div initial={demoAnimation} animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.65, delay: 0.12, ease: 'easeOut' }} className="dc-hero-stage relative mx-auto w-full min-w-0 max-w-2xl">
          <div aria-hidden="true" className="dc-glass-halo absolute -inset-4 -z-10 rounded-[2.5rem]" />
          <div aria-hidden="true" className="dc-optical-layer dc-optical-layer-a" />
          <div aria-hidden="true" className="dc-optical-layer dc-optical-layer-b" />
          <div className="overflow-hidden rounded-[1.75rem] dc-hero-preview border border-slate-200/80 bg-white/90 shadow-[0_28px_90px_-32px_rgba(30,64,175,0.38)] backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-3 py-4 dark:border-slate-800 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                {brandPreview?<VahedchiMark className="h-10 w-10 shrink-0"/>:<BrandMark className="h-10 w-10 shrink-0"/>}
                <div><div className="font-black text-slate-900 dark:text-white">میز برنامه‌ریزی</div><div className="text-xs text-slate-500 dark:text-slate-400">پیش‌نمایش تعاملی محصول</div></div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300"><WandSparkles className="h-3.5 w-3.5" /> داده نمونه</span>
            </div>

            <div className="grid min-w-0 gap-5 p-3 sm:p-6">
              <div aria-label="خلاصهٔ برنامهٔ نمونه" className="grid min-w-0 grid-cols-3 gap-1.5 sm:gap-3">
                <div className="min-w-0 rounded-2xl bg-slate-50 p-2.5 sm:p-3 dark:bg-slate-800/70"><div className="mb-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"><BookOpen className="h-3.5 w-3.5" /> درس انتخابی</div><div className="text-xl font-black tabular-nums text-slate-900 dark:text-white sm:text-2xl">{persianNumber(selectedOfferings.length)}</div></div>
                <div className="min-w-0 rounded-2xl bg-teal-50/80 p-2.5 sm:p-3 dark:bg-teal-600/10"><div className="mb-2 flex items-center gap-1.5 text-xs text-teal-800 dark:text-teal-300"><GraduationCap className="h-3.5 w-3.5" /> مجموع واحد</div><div className="text-xl font-black tabular-nums text-teal-900 dark:text-teal-200 sm:text-2xl">{persianNumber(selectedUnits)}</div></div>
                <div data-tone="violet" className="dc-preview-metric min-w-0 rounded-2xl p-2.5 sm:p-3"><div className="mb-2 flex items-center gap-1.5 text-xs"><CalendarDays aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> روز حضور</div><div className="text-xl font-black tabular-nums sm:text-2xl">{persianNumber(attendanceDays)}</div></div>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between gap-3"><div><h2 className="font-black text-slate-900 dark:text-white">گزینه‌های نمونه</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">برای دیدن تغییر برنامه، درس‌ها را انتخاب یا حذف کن.</p></div><span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">ترم نمونه</span></div>
                <div className="space-y-2.5">
                  {demoOfferings.map((offering) => {
                    const selected = selectedIds.includes(offering.id);
                    return <button key={offering.id} type="button" aria-pressed={selected} onClick={() => toggleOffering(offering.id)}
                      data-tone={offering.tone} className="dc-preview-choice flex w-full min-w-0 items-center gap-2 rounded-2xl border p-3 text-right sm:gap-3 focus-visible:ring-4 focus-visible:ring-teal-600/20 sm:p-4">
                      <span className="dc-workspace-icon !h-10 !w-10 !rounded-xl">{selected ? <Check className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}</span>
                      <span className="min-w-0 flex-1"><span className="block break-words text-sm font-extrabold leading-6 text-slate-900 [overflow-wrap:anywhere] dark:text-white">{offering.name}</span><span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{offering.code} · {persianNumber(offering.units)} واحد</span></span>
                      <span className="hidden shrink-0 items-center gap-1 text-xs text-slate-500 dark:text-slate-400 sm:inline-flex"><Clock3 className="h-3.5 w-3.5" />{offering.day}</span>
                      <span className="dc-preview-choice-label shrink-0 rounded-full px-3 py-2 text-xs font-bold">{selected ? 'انتخاب شد' : 'افزودن'}</span>
                    </button>;
                  })}
                </div>
              </div>

              <div role="status" aria-live="polite" className={`dc-preview-status rounded-2xl border p-3 text-xs leading-6 ${conflicts.length?'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200':'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'}`}>
                {conflicts.length?<><strong className="flex items-center gap-2"><AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0"/> تداخل زمانی در برنامهٔ نمونه</strong><p>{selectedOfferings.filter(o=>conflictingIds.has(o.id)).map(o=>o.name).join(' و ')} · یکی از درس‌های متداخل را حذف کن.</p></>:<strong className="flex items-center gap-2"><Check aria-hidden="true" className="h-4 w-4 shrink-0"/>{selectedOfferings.length?'بدون تداخل کلاس در دادهٔ نمونه':'هنوز درسی انتخاب نشده است'}</strong>}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 font-extrabold text-slate-900 dark:text-white"><CalendarDays className="h-4 w-4 text-teal-700 dark:text-teal-400" /> برنامه انتخابی نمونه</div><span className="text-xs text-slate-500 dark:text-slate-400">{persianNumber(selectedOfferings.length)} درس</span></div>
                {selectedOfferings.length > 0 ? <div className="grid gap-2 sm:grid-cols-2">{selectedOfferings.map((offering) => <div key={offering.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900"><span className="min-w-0"><span className="block break-words text-sm font-bold leading-6 text-slate-800 [overflow-wrap:anywhere] dark:text-slate-100">{offering.name}</span><span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{offering.day} · {offering.time}</span></span><span className="shrink-0 text-xs font-extrabold text-teal-800 dark:text-teal-300">{persianNumber(offering.units)} واحد</span></div>)}</div> : <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">هنوز درسی انتخاب نکرده‌ای؛ یک گزینه را اضافه کن تا این بخش به‌روزرسانی شود.</div>}
              </div>
              <p className="text-right text-xs leading-6 text-slate-500 dark:text-slate-400">این پیش‌نمایش با موتور تشخیص تداخل کلاس و اطلاعات ساختگی کار می‌کند؛ بررسی شرایط آموزشی و ثبت رسمی را شبیه‌سازی نمی‌کند.</p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
