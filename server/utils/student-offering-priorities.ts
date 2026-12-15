import type { CourseOffering } from '../../src/types';

/**
 * New references must be active and scoped to the current course/campus/term.
 * A version-guarded update may retain an already saved inactive or missing
 * reference in the same course, solely as a historical preference. It cannot
 * restore a removed ID, move stale IDs between courses, reverse their relative
 * order, or retain an offering known to belong to another scope.
 * This never establishes eligibility or admits a selected offering.
 */
export function validStudentOfferingPriorities(input:{
  next:Readonly<Record<string,readonly string[]>>;
  previous:Readonly<Record<string,readonly string[]>>;
  chartCourseIds:ReadonlySet<string>;
  offerings:readonly CourseOffering[];
  campusId:string;
  termId:string;
  guarded:boolean;
}):boolean{
  const {next,previous,chartCourseIds,offerings,campusId,termId,guarded}=input;
  const byId=new Map<string,CourseOffering>();
  const duplicate=new Set<string>();
  for(const row of offerings){
    if(byId.has(row.id))duplicate.add(row.id);
    else byId.set(row.id,row);
  }
  for(const [courseId,ids] of Object.entries(next)){
    if(!chartCourseIds.has(courseId))return false;
    const old=Object.hasOwn(previous,courseId)&&Array.isArray(previous[courseId])?previous[courseId]:[];
    let lastHistorical=-1;
    for(const id of ids){
      if(duplicate.has(id))return false;
      const row=byId.get(id);
      if(row&&(row.courseId!==courseId||row.termId!==termId||row.campusId!==campusId))return false;
      if(row?.active)continue;
      if(!guarded)return false;
      const index=old.indexOf(id);
      if(index<0||index<=lastHistorical)return false;
      lastHistorical=index;
    }
  }
  return true;
}
