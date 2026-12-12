import React from 'react';
import { Calendar as CalendarIcon, AlertTriangle, Clock } from 'lucide-react';
import { CourseEligibilityResult } from '../types';
import { calendarExam } from '../utils/calendar';
import { compareAnnouncedExams, hasMultipleAnnouncedExamDates } from '../domain/plan-conflicts';

interface ExamCalendarProps {
  selectedItems: CourseEligibilityResult[];
}

export const ExamCalendar: React.FC<ExamCalendarProps> = ({ selectedItems }) => {
  const examGroups = new Map<string, { day: string; items: { item: CourseEligibilityResult; start: number | null; end: number | null }[] }>();
  const noExam: CourseEligibilityResult[] = [];
  const needsDateReview: CourseEligibilityResult[] = [];

  for (const item of selectedItems) {
    const exam = calendarExam(item.examDate);
    if (!exam) {
      (hasMultipleAnnouncedExamDates(item.examDate) ? needsDateReview : noExam).push(item);
      continue;
    }
    const group = examGroups.get(exam.gregorianDay) ?? { day: exam.day, items: [] };
    group.items.push({ item, start: exam.start, end: exam.end });
    examGroups.set(exam.gregorianDay, group);
  }

  const sortedDates = [...examGroups.keys()].sort();
  const scheduled=sortedDates.reduce((n,key)=>n+examGroups.get(key)!.items.length,0);
  const denseDays=sortedDates.filter(key=>examGroups.get(key)!.items.length>1).length;
  const incompleteDates=noExam.length+needsDateReview.length;
  const formatClockPart = new Intl.NumberFormat('fa-IR', { minimumIntegerDigits: 2 }).format;
  const formatClock = (minute: number) => formatClockPart(Math.floor(minute / 60)) + ':' + formatClockPart(minute % 60);

  return (
    <section aria-label="مرور تقویم امتحانات" className="dc-course-panel rounded-2xl border p-3 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center gap-3">
         <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <CalendarIcon className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              تقویم و تجمعات امتحانات پایان‌ترم
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              شناسایی روزهای پرفشار و تداخل‌های احتمالی امتحان
            </span>
          </div>
      </div>

      {selectedItems.length === 0 && (
        <p className="text-sm leading-7 text-slate-700 dark:text-slate-200">
          برای نمایش تقویم امتحانات، ابتدا گروه‌های موردنظر را به برنامه اضافه کن.
        </p>
      )}

      {selectedItems.length>0&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="خلاصه تقویم امتحانات">{[{label:'امتحان با تاریخ',n:scheduled,tone:'blue'},{label:'روز امتحانی',n:sortedDates.length,tone:'violet'},{label:'روز چندامتحانی',n:denseDays,tone:'aqua'},{label:'تاریخ نیازمند بررسی',n:incompleteDates,tone:'amber'}].map(item=><div key={item.label} data-tone={item.tone} className="dc-course-metric rounded-xl p-3"><strong className="block text-xl tabular-nums">{item.n.toLocaleString('fa-IR')}</strong><span className="text-xs leading-5">{item.label}</span></div>)}</div>}
      {sortedDates.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {sortedDates.map(key => {
            const { day, items } = examGroups.get(key)!;
            items.sort((a, b) => (a.start ?? 1440) - (b.start ?? 1440));
            const isCluster = items.length > 1;
            const needsTimeReview = new Set<string>();
            const overlaps: [CourseEligibilityResult, CourseEligibilityResult][] = [];
            for (let first = 0; first < items.length; first++) {
              const left = items[first].item;
              for (let second = first + 1; second < items.length; second++) {
                const right = items[second].item;
                if (left.courseId === right.courseId) continue;
                const relation = compareAnnouncedExams(left.examDate, right.examDate)?.relation;
                if (relation === 'overlap') overlaps.push([left, right]);
                if (relation === 'unverified') {
                  needsTimeReview.add(left.offeringId);
                  needsTimeReview.add(right.offeringId);
                }
              }
            }
            return (
              <article key={key} data-exam-density={isCluster?'multiple':'single'} className="dc-exam-day min-w-0 rounded-2xl border p-3 sm:p-4">
                {isCluster && (
                  <div className="mb-2 inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-950 dark:bg-amber-950 dark:text-amber-100">
                    <AlertTriangle className="w-3 h-3" />
                    فشرده ({items.length} امتحان)
                  </div>
                )}
                <div className="text-[13px] font-black text-slate-800 dark:text-slate-200 mb-3 border-b border-slate-200/80 dark:border-slate-700/80 pb-2">
                  {day}
                </div>
                {overlaps.length > 0 && (
                  <div data-testid="exam-calendar-confirmed-conflicts" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-6 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200">
                    <p className="font-bold">تداخل قطعی براساس ساعت‌های اعلام‌شده</p>
                    <ul className="list-inside list-disc break-words">
                      {overlaps.map(([left, right]) => (
                        <li key={JSON.stringify([left.offeringId, right.offeringId])}>
                          <bdi>{left.courseName}</bdi> و <bdi>{right.courseName}</bdi>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="space-y-3">
                  {items.map(({ item, start, end }) => {
                     const timePart = start === null ? 'نامشخص' : formatClock(start);
                     return (
                       <div key={item.offeringId} className="dc-exam-entry flex min-w-0 flex-col gap-1.5 rounded-xl border p-3">
                         <span className="break-words text-sm font-bold leading-6 text-slate-900 dark:text-white [overflow-wrap:anywhere]">{item.courseName}</span>
                         <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 font-medium">
                           <Clock className="w-3.5 h-3.5" />
                           ساعت {end === null ? timePart : <bdi dir="ltr">{timePart}–{formatClock(end)}</bdi>}
                         </span>
                       </div>
                     );
                  })}
                </div>
                {needsTimeReview.size > 0 && (
                  <p data-testid="exam-calendar-time-review" className="mt-3 break-words text-xs leading-6 text-amber-900 dark:text-amber-200">
                    ساعت این امتحان‌ها را بررسی کن:{' '}
                    {items.filter(({ item }) => needsTimeReview.has(item.offeringId)).map(({ item }, index) => (
                      <React.Fragment key={item.offeringId}>
                        {index > 0 && '، '}<bdi>{item.courseName}</bdi>
                      </React.Fragment>
                    ))}.
                    {' '}هم‌روزی به‌تنهایی تداخل قطعی نیست.
                  </p>
                )}
              </article>
            )
          })}
        </div>
      )}
      
      {needsDateReview.length > 0 && (
        <div data-testid="exam-calendar-date-review" className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
          <p>برای این درس‌ها بیش از یک تاریخ نوشته شده؛ تاریخ را از منبع بررسی کن. تا آن زمان در فایل تقویم نمی‌آیند.</p>
          <ul className="list-inside list-disc break-words">
            {needsDateReview.map(item => <li key={item.offeringId}><bdi>{item.courseName}</bdi></li>)}
          </ul>
        </div>
      )}

      {noExam.length > 0 && (
        <div className="mt-2 pt-4 border-t border-slate-100 dark:border-slate-800/60">
           <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-2 block">دروس بدون تاریخ امتحان مشخص:</span>
           <div className="flex flex-wrap gap-2">
             {noExam.map(n => (
               <span key={n.offeringId} className="bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 text-[10px] font-semibold px-2 py-1 rounded-lg shadow-xs">
                 {n.courseName}
               </span>
             ))}
           </div>
        </div>
      )}
    </section>
  );
}
