import type { AcademicRule, Campus, CourseOffering, Major, Track } from '../../src/types';
import { studentCurriculumCandidates } from '../../src/domain/student-curriculum';
import { evaluateStudentEligibility } from '../../src/domain/eligibility-engine';
import { generateCourseRecommendations } from '../../src/domain/recommendation-engine';
import { resolveActiveStudentTerm } from './student-term';
import { calculateAcademicLimits, type AcademicLimitsSource } from './academic-limits';

export type StudentEvaluationSource=AcademicLimitsSource & Readonly<{
  courseOfferings:readonly CourseOffering[];
  tracks:readonly Track[];
  academicRules:readonly AcademicRule[];
  campuses:readonly Campus[];
  majors:readonly Major[];
}>;

/** Call only after authenticating the student. Storage-neutral orchestration
 * of the existing engines; no new academic rule or registration authority. */
export function buildStudentEvaluation(userId:string,plannedCourseIds:readonly string[],source:StudentEvaluationSource){
  const profile=source.studentProfiles.find(p=>p.userId===userId);
  if(!profile)return {status:'missing-profile'} as const;
  const curricula=studentCurriculumCandidates(profile,source.curricula);
  if(curricula.length!==1)return {status:curricula.length>1?'ambiguous-chart':'missing-chart'} as const;
  const curriculum=curricula[0];
  const term=resolveActiveStudentTerm(profile.currentTermId,source.academicTerms);
  if(!term)return {status:'missing-term'} as const;
  const relevantOfferings=source.courseOfferings.filter(o=>o.termId===term.id&&o.campusId===profile.campusId&&o.active);
  const passedCourses=source.studentPassedCourses.filter(row=>row.userId===userId);
  const curriculumCourses=[...source.curriculumCourses],allCourses=[...source.courses],academicRules=[...source.academicRules];
  const report=evaluateStudentEligibility({
    studentProfile:profile,curriculum,curriculumCourses,allCourses,tracks:[...source.tracks],academicRules,
    allowFinalSemesterPrerequisiteOverride:profile.isFinalSemesterOverride===true&&source.academicSettings.finalSemesterRuleEnabled,
    passedCourses,currentOfferings:relevantOfferings,plannedOfferingIdsInSameTerm:[...plannedCourseIds],
  });
  const recommendations=generateCourseRecommendations({
    curriculum,curriculumCourses,allCourses,academicRules,eligibilityResults:report.results,
    trackContext:{profile,tracks:source.tracks},
    passedCourseIds:passedCourses.filter(row=>row.status!=='FAILED'&&row.status!=='ABSENT'&&
      (row.grade===undefined||row.grade>=10)).map(row=>row.courseId),
  });
  const academicLimits=calculateAcademicLimits(userId,source);
  return {status:'ready',data:{
    report:{...report,termId:term.id},recommendations,academicLimits,
    context:{profile,curriculum,academicLimits,term,
      campus:source.campuses.find(c=>c.id===profile.campusId),
      major:source.majors.find(m=>m.id===profile.majorId),
      tracks:source.tracks.filter(t=>t.majorId===profile.majorId&&t.active)},
  }} as const;
}
