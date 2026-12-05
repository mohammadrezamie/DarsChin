import type { DemandResponse, DemandSurvey } from '../types';

export type DemandParticipantFilter = {
  cohort?: string;
  track?: string;
  trackState?: 'undeclared';
  page: number;
};

type CatalogLabels = {
  cohorts: ReadonlyMap<string, string>;
  tracks: ReadonlyMap<string, string>;
  courses: ReadonlyMap<string, { code: string; name: string }>;
};

export const DEMAND_PARTICIPANT_PAGE_SIZE = 25;

export function demandParticipants(
  survey: DemandSurvey, responses: readonly DemandResponse[], catalog: CatalogLabels, filter: DemandParticipantFilter,
) {
  const trackOf = (r: DemandResponse) => r.snapshot.isTrackSelected && r.snapshot.selectedTrackId
    ? r.snapshot.selectedTrackId : null;
  const eligible = responses.filter(r =>
    r.surveyId === survey.id && r.snapshot.campusId === survey.campusId && r.snapshot.majorId === survey.majorId &&
    (!survey.entryYearIds.length || survey.entryYearIds.includes(r.snapshot.entryYearId)) &&
    (!survey.trackIds.length || survey.trackIds.some(id => id === trackOf(r))),
  );
  const collator = new Intl.Collator('fa', { numeric: true });
  const sortText = (a: string, b: string) => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
  const options = (ids: Iterable<string>, names: ReadonlyMap<string, string>) =>
    [...new Set(ids)].map(id => ({ id, label: names.get(id) ?? id })).sort((a,b) => sortText(a.label,b.label) || sortText(a.id,b.id));
  const cohortIds = options(eligible.map(r => r.snapshot.entryYearId), catalog.cohorts);
  const withinCohort = eligible.filter(r => !filter.cohort || r.snapshot.entryYearId === filter.cohort);
  const declaredTracks = options(withinCohort.flatMap(r => {
    const id = trackOf(r);
    return id ? [id] : [];
  }), catalog.tracks);
  const relevant = withinCohort.filter(r =>
    filter.track ? trackOf(r) === filter.track : filter.trackState !== 'undeclared' || trackOf(r) === null,
  ).sort((a,b) => sortText(a.snapshot.studentName,b.snapshot.studentName) ||
    sortText(a.studentNumber,b.studentNumber) || sortText(a.id,b.id));
  const permittedCourses = new Set(survey.courseIds);
  const offset = (filter.page - 1) * DEMAND_PARTICIPANT_PAGE_SIZE;
  const rows = relevant.slice(offset,offset+DEMAND_PARTICIPANT_PAGE_SIZE).map(r => {
    const declaredTrackId = trackOf(r);
    return {
      studentName: r.snapshot.studentName,
      studentNumber: r.studentNumber,
      cohortId: r.snapshot.entryYearId,
      cohortLabel: catalog.cohorts.get(r.snapshot.entryYearId) ?? r.snapshot.entryYearId,
      declaredTrackId,
      declaredTrackLabel: declaredTrackId ? catalog.tracks.get(declaredTrackId) ?? declaredTrackId : null,
      anticipatedGraduation: r.anticipatedGraduation,
      updatedAt: r.updatedAt,
      courses: [...new Set(r.courseIds)].filter(id => permittedCourses.has(id)).map(id => {
        const course = catalog.courses.get(id);
        return { code: course?.code || id, name: course?.name ?? id };
      }),
    };
  });
  return { rows, total: relevant.length, page: filter.page, pageSize: DEMAND_PARTICIPANT_PAGE_SIZE,
    cohortIds, declaredTracks, hasUndeclared: withinCohort.some(r => trackOf(r) === null) };
}

export type DemandParticipantPage = ReturnType<typeof demandParticipants>;
