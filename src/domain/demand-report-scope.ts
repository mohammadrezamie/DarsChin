import type { DemandResponse, DemandSurvey } from '../types';

/** Minimum inputs for aggregate reports. No student name, student number
 * or authentication metadata is required. Full response callers retain their
 * exact subtype through the shared historical scope filter. */
export type DemandReportResponse=Pick<DemandResponse,'id'|'surveyId'|'userId'|'courseIds'|'anticipatedGraduation'|'answers'|'updatedAt'> & {
  snapshot:Omit<DemandResponse['snapshot'],'studentName'>;
};

/** Use the submission snapshot, not mutable student profiles or chart assignments. */
export function reportableDemandResponses<T extends Pick<DemandReportResponse,'surveyId'|'snapshot'>>(survey: DemandSurvey, responses: readonly T[]) {
  return responses.filter(response => {
    const snapshot = response.snapshot;
    return response.surveyId === survey.id &&
      snapshot.campusId === survey.campusId && snapshot.majorId === survey.majorId &&
      (!survey.entryYearIds.length || survey.entryYearIds.includes(snapshot.entryYearId)) &&
      (!survey.trackIds.length || (snapshot.isTrackSelected === true && !!snapshot.selectedTrackId &&
        survey.trackIds.includes(snapshot.selectedTrackId))) &&
      // Legacy rows have no chart pin; retain them without inferring one.
      (snapshot.curriculumId === undefined || snapshot.curriculumId === survey.curriculumId);
  });
}
