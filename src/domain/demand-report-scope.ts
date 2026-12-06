import type { DemandResponse, DemandSurvey } from '../types';

/** Use the submission snapshot, not mutable student profiles or chart assignments. */
export function reportableDemandResponses(survey: DemandSurvey, responses: readonly DemandResponse[]) {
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
