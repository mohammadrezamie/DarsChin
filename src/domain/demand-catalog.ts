import type { CurriculumCourse } from '../types';

/** Course membership for one chart with the current optional track scope. */
export function demandChartCourseIds(
  assignments: readonly CurriculumCourse[],
  curriculumId: string,
  trackIds: readonly string[],
): Set<string> {
  const available = new Set<string>();
  for (const assignment of assignments) {
    if (assignment.curriculumId === curriculumId && assignment.active !== false &&
        (!assignment.trackId || trackIds.includes(assignment.trackId))) {
      available.add(assignment.courseId);
    }
  }
  return available;
}
