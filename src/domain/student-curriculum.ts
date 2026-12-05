import type { Curriculum, StudentAcademicProfile } from '../types';

export type CurriculumScope = Pick<Curriculum, 'universityId'|'campusId'|'degreeLevelId'|'majorId'|'entryYearId'>;

export function sameCurriculumScope(a: CurriculumScope, b: CurriculumScope): boolean {
  return a.universityId===b.universityId && a.campusId===b.campusId &&
    a.degreeLevelId===b.degreeLevelId && a.majorId===b.majorId && a.entryYearId===b.entryYearId;
}

/** A stored version never falls back to another chart. Legacy records retain unique-active resolution. */
export function studentCurriculumCandidates(profile: CurriculumScope & Pick<StudentAcademicProfile,'curriculumId'>,
  charts: readonly Curriculum[]): Curriculum[] {
  return charts.filter(chart=>sameCurriculumScope(profile,chart) &&
    (profile.curriculumId !== undefined && profile.curriculumId !== null
      ? chart.id===profile.curriculumId && (chart.status==='active'||chart.status==='archived')
      : chart.status==='active'));
}
