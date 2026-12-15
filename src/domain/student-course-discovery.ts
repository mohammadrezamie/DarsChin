import type { CourseEligibilityResult, CourseRecommendation, StudentAcademicProfile } from '../types';
import { canPrioritizeOffering } from './student-flow-stage';
import { catalogSearchKey } from '../utils/catalog-search';

export interface DiscoveryCourse {
 id:string;name:string;code:string;units:number;suggestedSemester?:number|null;
}
export type CourseDiscoveryFilter='all'|'recommended'|'selectable'|'unconfirmed'|'not-offered';
export type CourseDiscoverySort='priority'|'semester'|'name';
export function effectiveCourseDiscoverySort(sort:CourseDiscoverySort,analysisRefreshing:boolean):CourseDiscoverySort{
 return analysisRefreshing&&sort==='priority'?'semester':sort;
}
export function courseAvailability(groups:readonly CourseEligibilityResult[]){
 if(!groups.length)return 'not-offered' as const;
 return groups.some(canPrioritizeOffering)?'selectable' as const:'unconfirmed' as const;
}
/** Read-only view of the current chart and analysis, not enrollment advice. */
export function discoverCourses<T extends DiscoveryCourse>(catalog:readonly T[],selectedIds:readonly string[],evaluations:readonly CourseEligibilityResult[],recommendations:readonly CourseRecommendation[],query:string,sort:CourseDiscoverySort='priority'){
 const selected=new Set(selectedIds),groups=new Map<string,CourseEligibilityResult[]>();
 const frequency=new Map<string,number>();
 for(const row of evaluations)frequency.set(row.offeringId,(frequency.get(row.offeringId)??0)+1);
 for(const row of evaluations){
  const list=groups.get(row.courseId)??[];
  list.push(row);groups.set(row.courseId,list);
 }
 const recs=new Map(recommendations.map(rec=>[rec.courseId,rec]));
 const search=catalogSearchKey(query);
 const score=(rec:CourseRecommendation|undefined)=>Number.isFinite(rec?.score)?rec!.score:0;
 const semester=(value:number|null|undefined)=>typeof value==='number'&&Number.isFinite(value)&&value>0?value:99;
 return catalog.filter(course=>!selected.has(course.id)&&(!search||[course.name,course.code].some(value=>catalogSearchKey(value).includes(search))))
  .map(course=>{
   const rows=groups.get(course.id)??[];
   // A conflicting duplicate group cannot establish confirmed eligibility.
   const uniqueRows=rows.filter(row=>frequency.get(row.offeringId)===1);
   return {course,groups:rows,recommendation:recs.get(course.id),availability:rows.length?uniqueRows.some(canPrioritizeOffering)?'selectable' as const:'unconfirmed' as const:'not-offered' as const};
  }).sort((a,b)=>{
   const byName=()=>a.course.name.localeCompare(b.course.name,'fa')||a.course.id.localeCompare(b.course.id);
   if(sort==='name')return byName();
   const bySemester=semester(a.course.suggestedSemester)-semester(b.course.suggestedSemester);
   return (sort==='priority'?score(b.recommendation)-score(a.recommendation):0)||bySemester||byName();
  });
}
export type DiscoveredCourse=ReturnType<typeof discoverCourses>[number];
export function matchesDiscoveryFilter(row:DiscoveredCourse,filter:CourseDiscoveryFilter){
 return filter==='all'||(filter==='recommended'?Boolean(row.recommendation):row.availability===filter);
}
/** Candidate credits are not authorized credits. Missing IDs never yield a partial sum. */
export function candidateCreditSummary(catalog:readonly DiscoveryCourse[]|null,ids:readonly string[],limit:number|null|undefined){
 const max=typeof limit==='number'&&Number.isFinite(limit)&&limit>=0?limit:null;
 if(!catalog)return {units:null,limit:max,delta:null};
 const byId=new Map(catalog.map(course=>[course.id,course])),unique=[...new Set(ids)];
 const complete=byId.size===catalog.length&&unique.every(id=>{const course=byId.get(id);return course&&Number.isFinite(course.units)&&course.units>=0;});
 const sum=complete?unique.reduce((total,id)=>total+byId.get(id)!.units,0):null;
 const units=sum!==null&&Number.isFinite(sum)?sum:null;
 return {units,limit:max,delta:units===null||max===null?null:max-units};
}

/** UI lifecycle identity only. The server still authorizes each catalog read.
 * Include the profile revision and all chart-affecting fields, not just chart ID. */
export function studentCatalogContextKey(profile:StudentAcademicProfile|null,curriculumId:string|null){
 return JSON.stringify([curriculumId,profile?.userId,profile?.universityId,profile?.campusId,profile?.degreeLevelId,profile?.majorId,profile?.entryYearId,profile?.currentTermId,profile?.isTrackSelected,profile?.selectedTrackId,profile?.updatedAt]);
}

/** A local batch is only an explicit additive proposal; never overwrite a
 * changed saved basket or treat an unconfirmed offering as registration. */
export function previewWishlistAddition(catalog:readonly DiscoveryCourse[],saved:readonly string[],proposed:readonly string[],limit:number|null|undefined){
 const byId=new Map(catalog.map(c=>[c.id,c]));
 if(byId.size!==catalog.length||new Set(saved).size!==saved.length||saved.some(id=>!byId.has(id)))return null;
 const additions=[...new Set(proposed)].filter(id=>!saved.includes(id));
 if(additions.some(id=>!byId.has(id)))return null;
 const ids=[...saved,...additions];
 return {ids,additions,credits:candidateCreditSummary(catalog,ids,limit)};
}
export function summarizeSavedWishlist(catalog:readonly DiscoveryCourse[],ids:readonly string[],evaluations:readonly CourseEligibilityResult[],recommendations:readonly CourseRecommendation[]){
 const selected=new Set(ids);
 const rows=discoverCourses(catalog,[],evaluations,recommendations,'').filter(r=>selected.has(r.course.id));
 return {rows,selectable:rows.filter(r=>r.availability==='selectable').length,unconfirmed:rows.filter(r=>r.availability==='unconfirmed').length,notOffered:rows.filter(r=>r.availability==='not-offered').length,missing:ids.filter(id=>!rows.some(r=>r.course.id===id))};
}
