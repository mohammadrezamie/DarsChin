import type { CourseEligibilityResult, CourseRecommendation } from '../types';
import { canPrioritizeOffering } from './student-flow-stage';
import { catalogSearchKey } from '../utils/catalog-search';

export interface DiscoveryCourse {
  id: string;
  name: string;
  code: string;
  units: number;
  suggestedSemester?: number | null;
}
export type CourseDiscoveryFilter = 'all' | 'recommended' | 'selectable' | 'unconfirmed' | 'not-offered';

export function courseAvailability(groups: readonly CourseEligibilityResult[]) {
  if (!groups.length) return 'not-offered' as const;
  return groups.some(canPrioritizeOffering) ? 'selectable' as const : 'unconfirmed' as const;
}

/** Pure display projection; never changes the chart, stored choices or eligibility. */
export function discoverCourses(
  catalog: readonly DiscoveryCourse[],
  selectedIds: readonly string[],
  evaluations: readonly CourseEligibilityResult[],
  recommendations: readonly CourseRecommendation[],
  query: string,
) {
  const selected = new Set(selectedIds);
  const groups = new Map<string, CourseEligibilityResult[]>();
  for (const row of evaluations) {
    const list = groups.get(row.courseId) ?? [];
    list.push(row);
    groups.set(row.courseId, list);
  }
  const recs = new Map(recommendations.map(rec => [rec.courseId, rec]));
  const search = catalogSearchKey(query);
  const score = (rec: CourseRecommendation | undefined) => Number.isFinite(rec?.score) ? rec!.score : 0;
  return catalog.filter(course => !selected.has(course.id) &&
    (!search || [course.name, course.code].some(value => catalogSearchKey(value).includes(search))))
    .map(course => {
      const rows = groups.get(course.id) ?? [];
      return { course, groups: rows, recommendation: recs.get(course.id), availability: courseAvailability(rows) };
    }).sort((a,b) => score(b.recommendation)-score(a.recommendation) ||
      (a.course.suggestedSemester || 99)-(b.course.suggestedSemester || 99) ||
      a.course.name.localeCompare(b.course.name,'fa') || a.course.id.localeCompare(b.course.id));
}
export type DiscoveredCourse = ReturnType<typeof discoverCourses>[number];

export function matchesDiscoveryFilter(row: DiscoveredCourse, filter: CourseDiscoveryFilter): boolean {
  return filter === 'all' || (filter === 'recommended' ? Boolean(row.recommendation) : row.availability === filter);
}

/** Candidate units are not registered credits. Unknown/incomplete data never yields a numeric gap. */
export function candidateCreditSummary(catalog: readonly DiscoveryCourse[] | null, ids: readonly string[], limit: number | null | undefined) {
  if (!catalog) return {units:null,limit:null,delta:null};
  const byId = new Map(catalog.map(course => [course.id,course]));
  const unique = [...new Set(ids)];
  const known = unique.every(id => {
    const course = byId.get(id);
    return course && Number.isFinite(course.units) && course.units >= 0;
  });
  const units = known ? unique.reduce((sum,id)=>sum+byId.get(id)!.units,0) : null;
  const max = typeof limit === 'number' && Number.isFinite(limit) && limit >= 0 ? limit : null;
  return {units,limit:max,delta:units === null || max === null ? null : max-units};
}
