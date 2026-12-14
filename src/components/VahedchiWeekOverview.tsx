import React from 'react';
import {CalendarDays,Clock3,Layers3,AlertTriangle} from 'lucide-react';
import {summarizeVisibleWeek,WEEK_DISPLAY_START,WEEK_DISPLAY_END,type WeekOverviewEntry} from '../brand/weekly-overview-model';

const fa=(n:number)=>n.toLocaleString('fa-IR');
export function formatOccupiedMinutes(n:number){
 const hours=Math.floor(n/60),minutes=n%60;
 return [hours?fa(hours)+' ساعت':'',minutes?fa(minutes)+' دقیقه':''].filter(Boolean).join(' و ')||'۰ دقیقه';
}

export function VahedchiWeekOverview({entries}:{entries:readonly WeekOverviewEntry[]}){
 const week=summarizeVisibleWeek(entries);
 return <section className="vh-week-overview print:hidden" aria-label="نمای کلی هفته" data-visible-count={week.visible} data-outside-count={week.outside} data-occupied-minutes={week.occupiedMinutes}>
  <div className="vh-week-overview-heading"><span className="vh-week-overview-icon"><CalendarDays size={23} aria-hidden="true"/></span><div><h3>هفتهٔ من در یک نگاه</h3><p>فقط گروه‌های قابل مشاهده در بازهٔ ۷ تا ۲۰</p></div></div>
  <div className="vh-week-overview-metrics">
   <div><span><Layers3 size={16} aria-hidden="true"/> کلاس‌های زمان‌دار</span><strong>{fa(week.visible)}</strong></div>
   <div><span><CalendarDays size={16} aria-hidden="true"/> روزهای دارای کلاس</span><strong>{fa(week.daysWithClasses)}</strong></div>
   <div><span><Clock3 size={16} aria-hidden="true"/> زمان اشغال‌شده</span><strong>{formatOccupiedMinutes(week.occupiedMinutes)}</strong></div>
  </div>
  <ul className="vh-week-load" aria-label="زمان اشغال‌شده در روزهای هفته">{week.days.map(row=><li key={row.day} data-week-day={row.day} data-day-minutes={row.minutes} data-conflict={row.conflicts>0}>
   <strong>{row.day}</strong><div className="vh-week-load-track" aria-hidden="true"><span style={{width:(row.minutes/(WEEK_DISPLAY_END-WEEK_DISPLAY_START)*100)+'%'}}/></div>
   <span>{formatOccupiedMinutes(row.minutes)}</span><small>{fa(row.count)} کلاس{row.conflicts>0?' · دارای تداخل':''}</small>
  </li>)}</ul>
  <p className="vh-week-overview-note">زمان‌های هم‌پوشان فقط یک بار در مجموع زمان اشغال‌شده حساب می‌شوند. روز بدون کلاس زمان‌دار به معنی آزاد بودن قطعی آن روز نیست.</p>
  {week.outside>0&&<p className="vh-week-overview-note vh-week-outside"><AlertTriangle size={17} aria-hidden="true"/>{fa(week.outside)} کلاس با زمان نامشخص یا خارج از محدوده، جدا از این نما در پایین جدول آمده است.</p>}
 </section>;
}
