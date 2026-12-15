import {solveCohortPattern,solveExamCompleteCohortPattern,type PatternGroup,type PatternOption} from './cohort-pattern';

export type AllocatableGroup=PatternGroup&{instructor:string;groupCode:string;remainingSeats:number|null};
export type AllocationCourse={id:string;name:string;groups:readonly AllocatableGroup[]};
export type CohortAllocation={id:string;name:string;quota:number;selections:Readonly<Record<string,string>>};
export type AllocationIssue='invalid-catalog'|'invalid-cohort-size'|'invalid-pattern'|'missing-course'|'invalid-group'|'schedule-conflict'|'exam-unknown'|'capacity-unknown'|'capacity-exceeded'|'cohort-exceeded';
const positive=(n:number)=>Number.isSafeInteger(n)&&n>0;
const known=(n:number|null):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const unique=(ids:string[])=>ids.every(id=>typeof id==='string'&&id.trim().length>0)&&new Set(ids).size===ids.length;
function validCatalog(courses:readonly AllocationCourse[]){
 return courses.length>0&&courses.length<=40&&unique(courses.map(c=>c.id))&&courses.every(c=>c.groups.length<=60)&&unique(courses.flatMap(c=>c.groups.map(g=>g.id)));
}
/** Review proposed seat allocations, not official reservations. Capacity means
 * confirmed seats available to this intake before these pattern allocations. */
export function reviewCohortAllocations(courses:readonly AllocationCourse[],headcount:number,patterns:readonly CohortAllocation[]){
 const global:AllocationIssue[]=[];
 if(!validCatalog(courses))global.push('invalid-catalog');
 if(!positive(headcount))global.push('invalid-cohort-size');
 if(!unique(patterns.map(p=>p.id))||patterns.length>100)global.push('invalid-pattern');
 const used=new Map<string,number>();
 const rows=patterns.map(pattern=>{
  const issues:AllocationIssue[]=[];
  if(!positive(pattern.quota)||!pattern.name.trim()||pattern.name.length>80)issues.push('invalid-pattern');
  if(Object.keys(pattern.selections).some(id=>!courses.some(c=>c.id===id)))issues.push('invalid-group');
  const chosen=courses.map(c=>({course:c,group:c.groups.find(g=>g.id===pattern.selections[c.id])}));
  for(const {course,group} of chosen){
   if(!pattern.selections[course.id])issues.push('missing-course');
   else if(!group)issues.push('invalid-group');
   // Count each chosen group's quota even when another course is missing.
   if(group&&positive(pattern.quota))used.set(group.id,(used.get(group.id)??0)+pattern.quota);
  }
  let option:PatternOption|null=null;
  if(!issues.length&&!global.length){
   const solved=solveCohortPattern(chosen.map(({course,group})=>({id:course.id,groups:[group!],lockedGroupId:group!.id})));
   option=solved.option;
   if(!option)issues.push('schedule-conflict');
   else if(!option.examInformationComplete)issues.push('exam-unknown');
  }
  return {patternId:pattern.id,issues,option};
 });
 const groups=courses.flatMap(c=>c.groups.map(g=>({courseId:c.id,groupId:g.id,capacity:known(g.remainingSeats)?g.remainingSeats:null,allocated:used.get(g.id)??0}))).map(g=>({...g,remaining:g.capacity===null?null:g.capacity-g.allocated}));
 for(const [index,row] of rows.entries()){
  const pattern=patterns[index];
  for(const group of groups.filter(g=>pattern.selections[g.courseId]===g.groupId)){
   if(group.remaining===null)row.issues.push('capacity-unknown');
   else if(group.remaining<0)row.issues.push('capacity-exceeded');
  }
  row.issues=[...new Set(row.issues)];
 }
 const allocated=patterns.reduce((n,p)=>n+(positive(p.quota)?p.quota:0),0);
 if(!Number.isSafeInteger(allocated)||allocated>headcount)global.push('cohort-exceeded');
 const ready=global.length?0:rows.reduce((n,row,index)=>n+(row.issues.length?0:patterns[index].quota),0);
 return {global,rows,groups,allocated,ready,unallocated:positive(headcount)?Math.max(0,headcount-allocated):null,readyForHandoff:patterns.length>0&&!global.length&&rows.every(r=>!r.issues.length)};
}
/** Propose ONE additional complete pattern. No global optimum or reservation claim.
 * Manual choice and quota remain editable; repeat only after reviewing capacity. */
export function suggestNextCohortAllocation(courses:readonly AllocationCourse[],headcount:number,patterns:readonly CohortAllocation[],quota:number){
 const review=reviewCohortAllocations(courses,headcount,patterns);
 if(!positive(quota)||review.global.length||review.rows.some(row=>row.issues.length)||review.unallocated===null||quota>review.unallocated)
  return {status:'blocked' as const,option:null};
 const remaining=new Map(review.groups.map(g=>[g.groupId,g.remaining]));
 return solveExamCompleteCohortPattern(courses.map(c=>({id:c.id,groups:c.groups.filter(g=>{
  const seats=remaining.get(g.id);
  return typeof seats==='number'&&seats>=quota;
 })})));
}

/** Bounded additive batch preview. Never changes caller-owned state, and
 * the complete final allocation is re-reviewed before a caller applies it. */
export function previewCohortAllocationBatch(courses:readonly AllocationCourse[],headcount:number,patterns:readonly CohortAllocation[],quota:number,maxNew=20){
 const additions:CohortAllocation[]=[];
 const ids=new Set(patterns.map(p=>p.id));
 const limit=Number.isSafeInteger(maxNew)?Math.min(20,Math.max(0,maxNew)):0;
 let serial=1;
 for(let i=0;i<limit;i++){
  const current=[...patterns,...additions];
  const review=reviewCohortAllocations(courses,headcount,current);
  if(!positive(quota)||review.global.length||review.rows.some(row=>row.issues.length)||!review.unallocated)break;
  // A final smaller package is explicit in the preview, never silently applied.
  const nextQuota=Math.min(quota,review.unallocated);
  const proposed=suggestNextCohortAllocation(courses,headcount,current,nextQuota);
  if(!proposed.option)break;
  while(ids.has('batch-'+serial))serial++;
  const id='batch-'+serial++;
  ids.add(id);
  additions.push({id,name:'الگوی پیشنهادی '+(patterns.length+additions.length+1).toLocaleString('fa-IR'),quota:nextQuota,selections:Object.fromEntries(proposed.option.selections.map(s=>[s.courseId,s.groupId]))});
 }
 const review=reviewCohortAllocations(courses,headcount,[...patterns,...additions]);
 return {additions,review};
}
