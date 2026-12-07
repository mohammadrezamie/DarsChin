import {describe, expect, it} from 'vitest';
import {readStudentEvaluationRows} from '../src/domain/student-evaluation-context';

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
