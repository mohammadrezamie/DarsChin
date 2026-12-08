import {describe, expect, it} from 'vitest';
import {matchesStudentEvaluationScope, readStudentEvaluationRows, readStudentPlanTerm} from '../src/domain/student-evaluation-context';

const first = {offeringId:'section-a', courseId:'course-a', startTime:'09:00'};
const second = {offeringId:'section-b', courseId:'course-a', startTime:'10:00'};

describe('student group report identities', () => {
  it('keeps a legitimate empty report and multiple distinct sections without rewriting them', () => {
    const rows = [first, second];
    expect(readStudentEvaluationRows([])).toEqual([]);
    expect(readStudentEvaluationRows(rows)).toBe(rows);
  });

  it('does not silently choose a duplicate, even if the rows look identical', () => {
    expect(readStudentEvaluationRows([first, {...first}])).toBeNull();
    expect(readStudentEvaluationRows([first, {...first, startTime:'11:11'}])).toBeNull();
    expect(readStudentEvaluationRows([first, {...first, courseId:'course-b'}])).toBeNull();
  });

  it.each([undefined, null, {}, [null], [[]], [{}], [{...first, offeringId:''}],
    [{...first, offeringId:' section-a '}], [{...first, courseId:42}]].map(value => ({value})))(
    'rejects malformed or missing identities without presenting them as an empty report',
    ({value}) => { expect(readStudentEvaluationRows(value)).toBeNull(); },
  );
});

describe('student evaluation scope', () => {
  const scope = {studentId:'student-a', termId:'term-a', curriculumId:'chart-a'};
  const data = {
    report: {...scope, results: []},
    context: {
      profile: {userId:scope.studentId}, term: {id:scope.termId}, curriculum: {id:scope.curriculumId},
    },
  };
  it('requires both the report and its presentation context to agree with the confirmed scope', () => {
    expect(matchesStudentEvaluationScope(data,scope)).toBe(true);
    for(const field of ['studentId','termId','curriculumId'] as const){
      expect(matchesStudentEvaluationScope({...data,report:{...data.report,[field]:'other'}},scope)).toBe(false);
    }
    for(const field of ['profile','term','curriculum'] as const){
      expect(matchesStudentEvaluationScope({...data,context:{...data.context,[field]:null}},scope)).toBe(false);
    }
    expect(matchesStudentEvaluationScope({...data,context:{...data.context,term:{id:'other'}}},scope)).toBe(false);
    expect(matchesStudentEvaluationScope({report:data.report},scope)).toBe(false);
    expect(matchesStudentEvaluationScope(data,null)).toBe(false);
  });

  it('binds the plan term to the student and never replaces an explicit different term', () => {
    const plan = {userId:scope.studentId, termId:scope.termId};
    expect(readStudentPlanTerm(plan,scope.studentId,scope.termId)).toBe(scope.termId);
    expect(readStudentPlanTerm(plan,scope.studentId,undefined)).toBe(scope.termId);
    expect(readStudentPlanTerm(plan,scope.studentId,'')).toBe(scope.termId);
    expect(readStudentPlanTerm(plan,scope.studentId,'other')).toBeNull();
    expect(readStudentPlanTerm(plan,'other',scope.termId)).toBeNull();
    expect(readStudentPlanTerm({...plan,termId:' '},scope.studentId,'')).toBeNull();
    expect(readStudentPlanTerm({userId:scope.studentId},scope.studentId,'')).toBeNull();
  });
});
