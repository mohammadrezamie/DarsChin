import type { Curriculum, EntryYear } from '../types';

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
