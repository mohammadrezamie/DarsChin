import type { DemandSurvey } from '../types';

// Explicit student form contract. New stored management fields stay private by default.
export function studentDemandSurvey(survey: DemandSurvey, canRespond: boolean) {
  return {
    id: survey.id,
    title: survey.title,
    description: survey.description,
    targetTermId: survey.targetTermId,
    curriculumId: survey.curriculumId,
    entryYearIds: survey.entryYearIds,
    trackIds: survey.trackIds,
    courseIds: survey.courseIds,
    questions: survey.questions,
    startsAt: survey.startsAt,
    endsAt: survey.endsAt,
    status: survey.status,
    canRespond,
  };
}

export type StudentDemandSurvey = ReturnType<typeof studentDemandSurvey>;
export const STUDENT_DEMAND_LIST = '/api/demand/surveys?view=student';
