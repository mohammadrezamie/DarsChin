import type { DemandFormQuestion, DemandSurvey } from '../types';
import { parseDemandQuestions } from './demand-form';

type DraftFields = Pick<DemandSurvey,
  'title'|'description'|'targetTermId'|'curriculumId'|'courseIds'|'recommendedMinimumByCourse'|'startsAt'|'endsAt'
> & { questions: DemandFormQuestion[] };

export type StandaloneDemandDraft = DraftFields & Pick<DemandSurvey,
  'universityId'|'campusId'|'degreeLevelId'|'majorId'|'entryYearIds'|'trackIds'
>;

function exactIds(actual: unknown, expected: readonly string[]): boolean {
  return Array.isArray(actual) && actual.length===expected.length &&
    expected.every((id,index)=>actual[index]===id);
}

/** Match editable values without trusting unrelated data from the returned object. */
export function matchesDemandDraftFields(row: Partial<DemandSurvey>, expected: DraftFields): boolean {
  const minimums=row.recommendedMinimumByCourse;
  const questions=parseDemandQuestions(row.questions);
  return row.status==='DRAFT' && row.curriculumId===expected.curriculumId &&
    row.title===expected.title && row.description===expected.description && row.targetTermId===expected.targetTermId &&
    exactIds(row.courseIds,expected.courseIds) && !!minimums && typeof minimums==='object' &&
    !Array.isArray(minimums) && Object.keys(minimums).length===expected.courseIds.length &&
    expected.courseIds.every(id=>Object.hasOwn(minimums,id)&&minimums[id]===expected.recommendedMinimumByCourse[id]) &&
    Array.isArray(row.questions) && questions.ok &&
    JSON.stringify(questions.questions)===JSON.stringify(expected.questions) &&
    row.startsAt===expected.startsAt && row.endsAt===expected.endsAt &&
    typeof row.updatedAt==='string' && Number.isFinite(Date.parse(row.updatedAt));
}

export function matchesNewStandaloneDraft(
  row: Partial<DemandSurvey>, expected: StandaloneDemandDraft, knownIds: ReadonlySet<string>,
): boolean {
  return typeof row.id==='string' && row.id.trim()===row.id && row.id.length>0 && !knownIds.has(row.id) &&
    !row.multiCohortGroupId && typeof row.createdAt==='string' && Number.isFinite(Date.parse(row.createdAt)) &&
    row.universityId===expected.universityId && row.campusId===expected.campusId &&
    row.degreeLevelId===expected.degreeLevelId && row.majorId===expected.majorId &&
    exactIds(row.entryYearIds,expected.entryYearIds) && exactIds(row.trackIds,expected.trackIds) &&
    matchesDemandDraftFields(row,expected);
}
