import {reviewCohortAllocations,type AllocationCourse,type CohortAllocation} from './cohort-allocation';

// Excel/CSV readers may interpret even quoted text as formulas. Escape every
// textual cell, including names with leading whitespace/control characters.
export function cohortCsvCell(value:string|number):string{
 let text=String(value);
 if(typeof value==='string'&&/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
}

/** Synthetic handoff only. Re-evaluate the exact input, not a cached UI flag. */
export function buildCohortHandoffCsv(courses:readonly AllocationCourse[],headcount:number,patterns:readonly CohortAllocation[]):string|null{
 const review=reviewCohortAllocations(courses,headcount,patterns);
 if(!review.readyForHandoff)return null;
 const rows:(string|number)[][]=[['نوع بسته','تعداد ورودی','سهمیه قابل بررسی','باقی‌مانده','الگو','سهمیه الگو','درس','کد گروه','استاد','جلسات','امتحان']];
 for(const pattern of patterns)for(const course of courses){
  const group=course.groups.find(g=>g.id===pattern.selections[course.id]);
  if(!group||group.exam==='unknown')return null;
  const exam=group.exam==='not-required'?'بدون امتحان طبق داده نمونه':group.exam.date+' '+group.exam.start+'–'+group.exam.end;
  rows.push(['نمونه؛ بدون رزرو یا ثبت رسمی',headcount,review.ready,review.unallocated??'',pattern.name,pattern.quota,course.name,group.groupCode,group.instructor,group.sessions.map(s=>s.day+' '+s.start+'–'+s.end+' ('+(s.mode==='physical'?'حضوری':'مجازی')+')').join('؛ '),exam]);
 }
 return '\uFEFF'+rows.map(row=>row.map(cohortCsvCell).join(',')).join('\r\n')+'\r\n';
}
