import type { Course, CourseClassification } from '../types';

export type DemandAssignment = {courseId:string;active?:boolean;trackId?:string|null;classification?:CourseClassification};
type DemandTrack = {id:string;majorId?:string;active?:boolean};

export function activeDemandTrackIds(tracks:readonly DemandTrack[],majorId:string):ReadonlySet<string>{
  const seen=new Set<string>(), active=new Set<string>();
  for(const track of tracks){
    // Track IDs are global; a second row makes the identity unusable even if inactive.
    if(seen.has(track.id))active.delete(track.id);
    else if(track.active===true&&track.majorId===majorId)active.add(track.id);
    seen.add(track.id);
  }
  return active;
}

/** Exclude every row for a repeated term identity, even an inactive duplicate. */
export function uniqueDemandTerms<T extends {id:string}>(terms:readonly T[]):T[] {
  const counts=new Map<string,number>();
  for(const term of terms)counts.set(term.id,(counts.get(term.id)??0)+1);
  return terms.filter(term=>counts.get(term.id)===1);
}

/** Survey choices do not establish enrollment eligibility or major requirements. */
export function demandAssignmentIsSelectable(
  row:DemandAssignment, trackIds:readonly string[], activeTrackIds:ReadonlySet<string>,
):boolean {
  if(row.active===false)return false;
  if(!row.trackId)return true;
  if(!activeTrackIds.has(row.trackId))return false;
  return trackIds.length>0 ? trackIds.includes(row.trackId) : row.classification==='TRACK_ELECTIVE';
}

/** Course membership for one chart with the current optional track scope. */
export function demandChartCourseIds(
  assignments: readonly (DemandAssignment & {curriculumId:string})[],
  curriculumId: string,
  trackIds: readonly string[],
  activeTrackIds: ReadonlySet<string>,
): Set<string> {
  const available = new Set<string>();
  for (const assignment of assignments) {
    if (assignment.curriculumId===curriculumId && demandAssignmentIsSelectable(assignment,trackIds,activeTrackIds)) {
      available.add(assignment.courseId);
    }
  }
  return available;
}

/** A course is selectable only when its catalog identity is unique and active. */
export function uniqueActiveDemandCourses(courses: readonly Pick<Course,'id'|'active'>[]): ReadonlyMap<string,boolean> {
  const byId=new Map<string,boolean>();
  for(const course of courses)byId.set(course.id, !byId.has(course.id)&&course.active===true);
  return byId;
}
