import {DEMO_DAYS,getSelectedCourses,getDemoTimeConflicts,type DemoDay} from './course-planner';
import type {PashoMood} from '../brand/pasho-state';

export const heroWeekHours=[8,10,12,14] as const;
const minutes=(value:string)=>{const [h,m]=value.split(':').map(Number);return h*60+m;};
/** The only source is the current synthetic selection. Never infer academic
 * eligibility, official registration or availability from this view. */
export function inspectHeroWeek(ids:readonly string[]){
  const courses=getSelectedCourses(ids),conflicts=getDemoTimeConflicts(ids);
  return DEMO_DAYS.map(day=>{
    const dayCourses=courses.filter(c=>c.day===day).sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id));
    const dayConflicts=conflicts.filter(c=>c.first.day===day);
    const cells=heroWeekHours.map(hour=>({
      hour,
      occupied:dayCourses.some(c=>minutes(c.start)<(hour+2)*60&&minutes(c.end)>hour*60),
      overlap:dayConflicts.some(({first,second})=>Math.max(minutes(first.start),minutes(second.start),hour*60)<Math.min(minutes(first.end),minutes(second.end),(hour+2)*60)),
    }));
    return {day,courses:dayCourses,conflicts:dayConflicts,cells,units:dayCourses.reduce((sum,c)=>sum+c.units,0)};
  });
}
export function heroWeekDayCue(ids:readonly string[],day:DemoDay):{mood:PashoMood;message:string}{
  const info=inspectHeroWeek(ids).find(d=>d.day===day);
  if(!info?.courses.length)return {mood:'guide',message:day+' در برنامه نمونه درسی ندارد.'};
  if(info.conflicts.length)return {mood:'review',message:'در برنامه نمونه '+day+' تداخل ساعت هست. جزئیات همان روز رو ببین.'};
  return {mood:'thinking',message:'کلاس‌های نمونه '+day+' رو ببین؛ در این روز تداخل ساعت نداریم. شرایط آموزشی جداگانه بررسی می‌شه.'};
}
