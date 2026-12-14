import {DEMO_COURSES,DEMO_INITIAL_IDS,getSelectedCourses,getDemoTotalUnits} from '../demo/course-planner';

/** Local educational fixtures only, never persisted or submitted to a university. */
export const publicRecord=[
 {id:'math1',name:'ریاضی عمومی ۱',units:3,term:'ترم ۱'},
 {id:'physics1',name:'فیزیک ۱',units:3,term:'ترم ۱'},
 {id:'programming',name:'مبانی برنامه‌سازی',units:3,term:'ترم ۱'},
 {id:'logic',name:'مدارهای منطقی',units:3,term:'ترم ۲'},
] as const;
export const initialPublicRecord=['math1','physics1'] as const;
export function publicRecordSummary(ids:readonly string[]){
 const passed=publicRecord.filter(c=>ids.includes(c.id));
 return {passed:passed.length,total:publicRecord.length,units:passed.reduce((sum,c)=>sum+c.units,0)};
}
export function normalizePublicQueue(ids:readonly string[]){
 const allowed=new Set(DEMO_INITIAL_IDS);
 return [...new Set(ids.filter(id=>allowed.has(id)))];
}
export function movePublicQueue(ids:readonly string[],id:string,delta:-1|1){
 const next=normalizePublicQueue(ids),at=next.indexOf(id),target=at+delta;
 if(at<0||target<0||target>=next.length)return next;
 [next[at],next[target]]=[next[target],next[at]];
 return next;
}
export function publicQueueRows(ids:readonly string[]){
 const courses=getSelectedCourses(ids);
 return normalizePublicQueue(ids).flatMap(id=>courses.filter(c=>c.id===id));
}
export function publicQueueSummary(ids:readonly string[],marked:readonly string[]){
 const rows=publicQueueRows(ids);
 return {total:rows.length,marked:rows.filter(c=>marked.includes(c.id)).length,units:getDemoTotalUnits(rows.map(c=>c.id))};
}
export const publicGroupOptions=[
 {id:'A',courseId:'math2',label:'گروه نمونه ۱',day:'شنبه',start:'08:00',end:'10:00',instructor:'استاد نمونه ۱'},
 {id:'B',courseId:'math2',label:'گروه نمونه ۲',day:'دوشنبه',start:'13:00',end:'15:00',instructor:'استاد نمونه ۲'},
] as const;
export function publicGroupComparison(id:string){
 const group=publicGroupOptions.find(g=>g.id===id)??publicGroupOptions[0];
 const other=DEMO_COURSES.find(c=>c.id==='circuits')!;
 const overlap=group.day===other.day&&group.start<other.end&&other.start<group.end;
 return {group,other,overlap};
}
export const publicDemandRequests=[
 {entry:'۱۴۰۲',course:'ریاضی عمومی ۲'},{entry:'۱۴۰۲',course:'ریاضی عمومی ۲'},{entry:'۱۴۰۳',course:'ریاضی عمومی ۲'},
 {entry:'۱۴۰۲',course:'مدارهای الکتریکی ۱'},{entry:'۱۴۰۳',course:'مدارهای الکتریکی ۱'},
 {entry:'۱۴۰۳',course:'فیزیک ۲'},
] as const;
export type PublicDemandEntry='all'|'۱۴۰۲'|'۱۴۰۳';
export function publicDemandSummary(entry:PublicDemandEntry){
 const rows=publicDemandRequests.filter(r=>entry==='all'||r.entry===entry);
 const counts=new Map<string,number>();
 for(const r of rows)counts.set(r.course,(counts.get(r.course)??0)+1);
 return {total:rows.length,counts:[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'fa'))};
}
