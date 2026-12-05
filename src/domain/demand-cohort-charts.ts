import type { Course, Curriculum, EntryYear } from '../types';
import { demandChartCourseIds, type DemandAssignment } from './demand-catalog';

export type DemandCohortBinding = { entryYearId: string; curriculumId: string };
type Scope = Pick<Curriculum, 'universityId' | 'campusId' | 'degreeLevelId' | 'majorId'>;
type Chart = Scope & Pick<Curriculum, 'id' | 'entryYearId' | 'status'>;

type Result<T> =
  | { ok: true; chartsByCohort: ReadonlyMap<string, T> }
  | { ok: false; reason: 'ambiguous-binding' | 'chart-unavailable' | 'cohort-unavailable' };

/** Resolve explicit chart identities, not inferred course or cohort eligibility. */
export function resolveDemandCohortCharts<T extends Chart>(
  scope: Scope, bindings: readonly DemandCohortBinding[], curricula: readonly T[],
  years: readonly Pick<EntryYear, 'id' | 'active'>[], requireActiveChart: boolean,
): Result<T> {
  const resolved = new Map<string,T>();
  const chartIds = new Set<string>();
  if(!bindings.length)return {ok:false,reason:'ambiguous-binding'};
  for(const binding of bindings){
    if(resolved.has(binding.entryYearId)||chartIds.has(binding.curriculumId))
      return {ok:false,reason:'ambiguous-binding'};
    const charts=curricula.filter(chart=>chart.id===binding.curriculumId);
    if(charts.length!==1)return {ok:false,reason:'chart-unavailable'};
    const chart=charts[0];
    if(chart.universityId!==scope.universityId||chart.campusId!==scope.campusId||
       chart.degreeLevelId!==scope.degreeLevelId||chart.majorId!==scope.majorId||
       (chart.status!=='active'&&(requireActiveChart||chart.status!=='draft')))
      return {ok:false,reason:'chart-unavailable'};
    const matchingYears=years.filter(year=>year.id===binding.entryYearId);
    if(chart.entryYearId!==binding.entryYearId||matchingYears.length!==1||matchingYears[0].active!==true)
      return {ok:false,reason:'cohort-unavailable'};
    chartIds.add(chart.id);
    resolved.set(binding.entryYearId,chart);
  }
  return {ok:true,chartsByCohort:resolved};
}

type CohortChoices = {
  entryYearId: string;
  courseIds: readonly string[];
  recommendedMinimumByCourse: Readonly<Record<string, number>>;
};

/** Freeze the offered catalog separately for each validated cohort binding. */
export function demandChoicesMatchCohortCharts(
  chartsByCohort: ReadonlyMap<string, Pick<Chart, 'id'>>,
  offers: readonly CohortChoices[],
  assignments: readonly (DemandAssignment & {curriculumId:string})[],
  courses: readonly Pick<Course, 'id' | 'active'>[],
  trackIds: readonly string[],
  availableTrackIds: ReadonlySet<string>,
): boolean {
  if(!offers.length||offers.length!==chartsByCohort.size||trackIds.some(id=>!availableTrackIds.has(id)))return false;
  const seen=new Set<string>();
  const byId=new Map<string,boolean>();
  for(const course of courses)byId.set(course.id, !byId.has(course.id)&&course.active===true);
  for(const offer of offers){
    const chart=chartsByCohort.get(offer.entryYearId);
    if(!chart||seen.has(offer.entryYearId))return false;
    seen.add(offer.entryYearId);
    const requested=new Set(offer.courseIds);
    if(!requested.size||requested.size!==offer.courseIds.length||
      Object.keys(offer.recommendedMinimumByCourse).some(id=>!requested.has(id)))return false;
    const available=demandChartCourseIds(assignments,chart.id,trackIds,availableTrackIds);
    if(offer.courseIds.some(id=>!available.has(id)||byId.get(id)!==true))return false;
  }
  return true;
}
