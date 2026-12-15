import {reviewDepartmentDraft,departmentCourses,type DepartmentCourse,type DepartmentScope} from './department-offering-planner';
import type {DraftStatus,DraftVersion} from './department-draft-workflow';
import {cohortCsvCell} from './cohort-handoff-csv';
import {departmentClock} from './department-slot-rules';
import {layoutDepartmentWeek} from './department-week-layout';

const exportStatus:Readonly<Record<DraftStatus,string>>={
 draft:'پیش‌نویس آزمایشی؛ غیررسمی',
 submitted:'در انتظار بررسی آزمایشی؛ غیررسمی',
 returned:'برگشت آزمایشی برای اصلاح؛ غیررسمی',
 approved:'تأیید آزمایشی؛ غیررسمی',
};

/** Export only explicitly allowlisted synthetic fields from the saved version.
 * Never serialize the snapshot, internal notes, availability or actor IDs. */
export function buildDepartmentDraftExport(scope:DepartmentScope,courses:readonly DepartmentCourse[],version:DraftVersion){
 if(version.revision<1)return null;
 const {sections,resources}=version.snapshot;
 const review=reviewDepartmentDraft(scope,courses,resources,sections);
 if(!review.readyForReview)return null;
 const status=exportStatus[version.status];
 const rows=review.timetable.flatMap(d=>d.sessions.map(s=>{
  const course=departmentCourses(scope,courses).find(c=>c.id===s.courseId)!;
  const instructor=resources.find(r=>r.id===s.instructorId)!;
  const section=sections.find(x=>x.id===s.sectionId)!;
  return {id:section.id,index:s.index+1,course:course.name,instructor:instructor.name,day:d.day,start:departmentClock(s.start),end:departmentClock(s.end),credits:course.credits,capacity:section.capacity!};
 }));
 const headers=['وضعیت','نسخه','درس','شناسه پیشنهادی گروه','جلسه','استاد','روز','شروع','پایان','واحد','ظرفیت'];
 const csv='\uFEFF'+[headers,...rows.map(r=>[status,version.revision,r.course,r.id,r.index,r.instructor,r.day,r.start,r.end,r.credits,r.capacity])].map(r=>r.map(cohortCsvCell).join(',')).join('\r\n')+'\r\n';
 const escape=(x:string|number)=>String(x).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));
 const week=layoutDepartmentWeek(review.timetable);
 const px=1.5,height=(week.end-week.start)*px;
 const ticks=Array.from({length:Math.floor((week.end-week.start)/60)+1},(_,i)=>week.start+i*60);
 const axis=ticks.map(t=>`<span style="top:${(t-week.start)*px}px">${departmentClock(t)}</span>`).join('');
 const days=week.days.map(d=>`<section class="day" style="width:${d.lanes*180}px"><h2>${escape(d.day)}</h2><div class="track" style="height:${height}px">${ticks.map(t=>`<i style="top:${(t-week.start)*px}px"></i>`).join('')}${d.blocks.map(s=>{
  const r=rows.find(x=>x.id===s.sectionId&&x.index===s.index+1)!;
  return `<article style="top:${s.offset*px}px;height:${s.duration*px}px;right:${s.lane*180}px"><bdi>${escape(r.start)}–${escape(r.end)}</bdi><strong>${escape(r.course)}</strong><span>${escape(r.instructor)}</span><small>گروه پیشنهادی ${escape(r.id)} · ${escape(r.credits)} واحد</small></article>`;
 }).join('')}</div></section>`).join('');
 const table=rows.map(r=>`<tr>${[r.course,r.id,r.index,r.instructor,r.day,r.start,r.end,r.credits,r.capacity].map(v=>`<td>${escape(v)}</td>`).join('')}</tr>`).join('');
 const html=`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>برنامه هفتگی نمونه واحدچی</title><style>*{box-sizing:border-box}body{font-family:Tahoma,Arial,sans-serif;background:#f6f8fa;color:#17233a;padding:20px;margin:0}h1{font-size:23px}p{line-height:1.8}.scroll{overflow:auto;border:1px solid #cbd5e1;background:white}.week{display:flex;width:max-content;min-width:100%}.day{flex:none;border-left:1px solid #cbd5e1}.day h2,.axis h2{height:44px;margin:0;background:#e8eef3;font-size:15px;text-align:center;padding:12px}.axis{width:64px;flex:none;position:sticky;right:0;z-index:2;background:white}.track{position:relative}.axis span{position:absolute;right:8px;font-size:12px;transform:translateY(-50%)}i{position:absolute;left:0;right:0;border-top:1px solid #dce4ec}article{position:absolute;width:176px;margin:2px;background:#e3f3ed;border:1px solid #35826a;border-radius:6px;overflow:auto;padding:5px;font-size:12px;line-height:1.6}article>*{display:block;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;margin-top:16px;background:white}td,th{border:1px solid #cbd5e1;padding:8px;text-align:right;font-size:12px}@media print{body{padding:0;background:white}.scroll{overflow:visible}.axis{position:static}article{overflow:hidden}table{break-before:page}}</style><h1>برنامه هفتگی نمونه واحدچی</h1><p>${escape(status)} · نسخه ${escape(version.revision)} · داده ساختگی؛ بدون ثبت رسمی در معیار</p><div class="scroll"><div class="week"><div class="axis"><h2>ساعت</h2><div class="track" style="height:${height}px">${axis}</div></div>${days}</div></div><h2>فهرست کامل جلسات</h2><div class="scroll"><table><thead><tr>${headers.slice(2).map(h=>`<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table></div></html>`;
 return {csv,html,rows};
}
