import type {Course, Curriculum, CurriculumCourse, StudentAcademicProfile, StudentChartProgress, CourseClassification} from '../types';
import {studentCurriculumCandidates} from './student-curriculum';

const classifications:readonly CourseClassification[]=['MAJOR_REQUIRED','TRACK_REQUIRED','MAJOR_ELECTIVE','TRACK_ELECTIVE'];
/** Count distinct active assignments in the exact chart. No elective quota,
 * equivalency, degree completion or final-semester policy is inferred.
 * Conflicting or missing catalog evidence suppresses the entire summary. */
export function summarizeStudentChartProgress(profile:StudentAcademicProfile,charts:readonly Curriculum[],assignments:readonly CurriculumCourse[],courses:readonly Course[],passedIds:ReadonlySet<string>):StudentChartProgress|null{
 const matches=studentCurriculumCandidates(profile,charts);
 if(matches.length!==1)return null;
 const chart=matches[0];
 const active=assignments.filter(a=>a.curriculumId===chart.id&&a.active!==false);
 if(profile.isTrackSelected&&!profile.selectedTrackId)return null;
 const track=profile.isTrackSelected?profile.selectedTrackId:null;
 const scoped=active.filter(a=>!a.trackId||a.trackId===track);
 const chosen=new Map<string,CurriculumCourse[]>();
 for(const a of scoped){const rows=chosen.get(a.courseId)??[];rows.push(a);chosen.set(a.courseId,rows);}
 if(!chosen.size)return null;
 const catalog=new Map<string,Course[]>();
 for(const course of courses){const rows=catalog.get(course.id)??[];rows.push(course);catalog.set(course.id,rows);}
 const rows=classifications.map(classification=>({classification,courseCount:0,passedCount:0,units:0,passedUnits:0}));
 for(const [id,alternatives] of chosen){
  const common=alternatives.filter(a=>!a.trackId);
  const preferred=common.length?common:alternatives;
  if(new Set(preferred.map(a=>a.classification)).size!==1)return null;
  const category=rows.find(r=>r.classification===preferred[0].classification);
  const candidates=catalog.get(id);
  if(!category||candidates?.length!==1)return null;
  const course=candidates[0];
  if(course.active===false||!Number.isFinite(course.units)||course.units<0)return null;
  category.courseCount++;category.units+=course.units;
  if(passedIds.has(id)){category.passedCount++;category.passedUnits+=course.units;}
 }
 const sum=(key:'courseCount'|'passedCount'|'units'|'passedUnits')=>rows.reduce((n,r)=>n+r[key],0);
 if(!Number.isFinite(sum('units')))return null;
 return {curriculumId:chart.id,curriculumName:chart.name,curriculumVersion:chart.version,scope:track?'selected-track':active.some(a=>a.trackId)?'common-only':'common',rows,courseCount:sum('courseCount'),passedCount:sum('passedCount'),units:sum('units'),passedUnits:sum('passedUnits')};
}
