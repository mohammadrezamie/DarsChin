import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { demandResponseReceiptMatches, hasUnsavedDemandResponse, isDemandResponseForContext } from '../src/utils/demand-response-context';
import { createRequestEpoch } from '../src/utils/request-epoch';
import { demandDetailKey } from '../src/utils/demand-detail-context';

const response = {
  id: 'response-1', userId: 'student-A', surveyId: 'survey-A',
  studentNumber: '1403123456', anticipatedGraduation: 'NO',
  courseIds: ['circuits', 'math'], submittedAt: '2026-10-26', updatedAt: '2026-10-26',
  snapshot: { studentName: 'دانشجوی آزمایشی', campusId: 'campus', majorId: 'major', entryYearId: 'entry', isTrackSelected: false },
};

describe('demand response identity and payload trust boundary', () => {
  it('accepts a valid response only for its signed-in student and selected survey', () => {
    expect(isDemandResponseForContext(response, 'student-A', 'survey-A', ['math', 'circuits'])).toBe(true);
    expect(isDemandResponseForContext(response, 'student-B', 'survey-A', ['math', 'circuits'])).toBe(false);
    expect(isDemandResponseForContext(response, 'student-A', 'survey-B', ['math', 'circuits'])).toBe(false);
  });

  it('allows a genuinely unanswered survey only under an authenticated context', () => {
    expect(isDemandResponseForContext(null, 'student-A', 'survey-A', [])).toBe(true);
    expect(isDemandResponseForContext(null, null, 'survey-A', [])).toBe(false);
    expect(isDemandResponseForContext(null, 'student-A', '', [])).toBe(false);
    expect(isDemandResponseForContext(undefined, 'student-A', 'survey-A', [])).toBe(false);
  });

  it('accepts empty course selections and does not confuse them with missing data', () => {
    expect(isDemandResponseForContext({ ...response, courseIds: [] }, 'student-A', 'survey-A', ['math'])).toBe(true);
    expect(isDemandResponseForContext({ ...response, courseIds: undefined }, 'student-A', 'survey-A', ['math'])).toBe(false);
  });

  it('rejects duplicate, unlisted and malformed course IDs', () => {
    for (const courseIds of [['math', 'math'], ['math', 'foreign'], [42, 'math'], 'math', null]) {
      expect(isDemandResponseForContext({ ...response, courseIds }, 'student-A', 'survey-A', ['math', 'circuits'])).toBe(false);
    }
  });

  it('rejects invalid identity, missing student number and graduation values', () => {
    for (const value of [
      { ...response, userId: '' },
      { ...response, surveyId: null },
      { ...response, studentNumber: 1234 },
      { ...response, anticipatedGraduation: 'UNVERIFIED' },
      [],
      'not-a-response',
    ]) {
      expect(isDemandResponseForContext(value, 'student-A', 'survey-A', ['math', 'circuits'])).toBe(false);
    }
  });

  it('ignores a late save confirmation after selecting a different form or starting a newer save', async () => {
    const epoch = createRequestEpoch();
    const oldKey = demandDetailKey('student', 'survey-A', 0);
    let activeKey = oldKey;
    const first = epoch.begin();
    const isCurrent = (ticket: number, key: string | null) => epoch.isCurrent(ticket) && activeKey === key;
    expect(isCurrent(first, oldKey)).toBe(true);
    activeKey = demandDetailKey('student', 'survey-B', 0);
    await Promise.resolve();
    expect(isCurrent(first, oldKey)).toBe(false);
    activeKey = oldKey;
    epoch.invalidate();
    expect(isCurrent(first, oldKey)).toBe(false);
    const second = epoch.begin();
    expect(isCurrent(second, oldKey)).toBe(true);
  });

  it('rejects mismatched answer schema even if response identity and courses match', () => {
    const questions=[{id:'time',kind:'single_choice' as const,title:'زمان',
      required:true,options:['صبح','عصر']}];
    expect(isDemandResponseForContext({...response,answers:{time:'صبح'}},
      'student-A','survey-A',['math','circuits'],questions)).toBe(true);
    expect(isDemandResponseForContext({...response,answers:{time:'شب'}},
      'student-A','survey-A',['math','circuits'],questions)).toBe(false);
    expect(isDemandResponseForContext({...response,answers:{unknown:'صبح'}},
      'student-A','survey-A',['math','circuits'],questions)).toBe(false);
  });

  it('enforces the identity checks on both GET and PUT result paths', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/DemandWorkspace.tsx'), 'utf8');
    expect(source).toContain('isDemandResponseForContext(result.data, user?.id, survey.id, survey.courseIds,survey.questions||[])');
    expect(source).toContain('isDemandResponseForContext(r.data, user?.id, survey.id, survey.courseIds,survey.questions||[])');
    expect(source).toContain('activeDetailKeyRef.current === submittedKey');
    expect(source).toContain('saveRequestRef.current.isCurrent(submissionEpoch)');
    expect(source).toContain("survey?.canRespond===true&&demandWindowPhase(survey,now)==='active'");
    expect(source).toContain('? await apiRequest<DemandResponse|null>(endpoint)');
    expect(source).toContain("await apiRequest<DemandResponse>(endpoint,{method:'PUT',body:JSON.stringify(submitted)})");
    expect(source).toContain('saveRequestRef.current.invalidate()');
  });
});


describe('student demand draft changes', () => {
  const clean = { studentNumber:'1403123456', anticipatedGraduation:'UNKNOWN' as const, courseIds:[], answers:{} };
  const saved = { ...response, anticipatedGraduation:'NO' as const, answers:{pick:['Morning','Later'],note:'Text'} };

  it('only treats new student fields as unsaved, not an already recorded student number', () => {
    expect(hasUnsavedDemandResponse(clean,null,'1403123456')).toBe(false);
    expect(hasUnsavedDemandResponse({...clean,studentNumber:'1403123457'},null,'1403123456')).toBe(true);
    expect(hasUnsavedDemandResponse({...clean,anticipatedGraduation:'YES'},null,'1403123456')).toBe(true);
  });

  it('ignores reordering and empty or whitespace-only answers, but detects changed choices', () => {
    const reordered = {...saved, courseIds:['math','circuits'],answers:{empty:[],note:' Text ',pick:['Later','Morning']}};
    expect(hasUnsavedDemandResponse(reordered,saved)).toBe(false);
    expect(hasUnsavedDemandResponse({...reordered,courseIds:['math']},saved)).toBe(true);
    expect(hasUnsavedDemandResponse({...reordered,answers:{...reordered.answers,pick:['Later']}},saved)).toBe(true);
  });
});

describe('student save receipt', () => {
  const receipt = {...response, anticipatedGraduation:'NO' as const,
    answers:{time:['Morning','Later'],note:'Text'}};
  const submitted = {...receipt, studentNumber:' ۱۴۰٣۱٢٣۴۵٦ ',
    courseIds:['math','circuits'],answers:{note:'Text',time:['Later','Morning']}};

  it('accepts canonical digits and order-independent selections', () => {
    expect(demandResponseReceiptMatches(submitted,receipt)).toBe(true);
    expect(demandResponseReceiptMatches(submitted,{...receipt,studentNumber:'۱۴۰۳۱۲۳۴۵۶'})).toBe(false);
  });

  it('rejects every changed field independently even if the form identity still matches', () => {
    for(const stale of [
      {...receipt,studentNumber:'1403123457'},
      {...receipt,anticipatedGraduation:'YES' as const},
      {...receipt,courseIds:['math']},
      {...receipt,answers:{...receipt.answers,time:['Morning']}},
      {...receipt,answers:{...receipt.answers,note:'Old text'}},
    ]) expect(demandResponseReceiptMatches(submitted,stale)).toBe(false);
  });
});
