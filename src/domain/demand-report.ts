import type {AcademicRule,Curriculum,CurriculumCourse,DemandSurvey,Track} from '../../src/types';
import type {DemandReportResponse} from './demand-report-scope';
import {summarizeDemand} from './course-demand';
import {demandDependencyReport} from './demand-dependency';

export type DemandReportSource=Readonly<{
  demandResponses:readonly DemandReportResponse[];
  curricula:readonly Curriculum[];
  curriculumCourses:readonly CurriculumCourse[];
  academicRules:readonly AcademicRule[];
  tracks:readonly Track[];
}>;

/** Shared report computation; caller must already authorize the entire survey.
 * The output includes no participant identities or raw custom answers. */
export function buildDemandReport(survey:DemandSurvey,source:DemandReportSource){
  return {...summarizeDemand(survey,source.demandResponses),
    dependency:demandDependencyReport(survey,source.curricula,source.curriculumCourses,source.academicRules,source.tracks)};
}
