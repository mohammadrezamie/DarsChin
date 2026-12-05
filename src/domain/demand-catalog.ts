import type { CourseClassification } from '../types';

export type DemandAssignment = {courseId:string;active?:boolean;trackId?:string|null;classification?:CourseClassification};
type DemandTrack = {id:string;majorId?:string;active?:boolean};

export function activeDemandTrackIds(tracks:readonly DemandTrack[],majorId:string):ReadonlySet<string>{
  return new Set(tracks.filter(track=>track.active===true&&track.majorId===majorId).map(track=>track.id));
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
