import {describe, expect, it} from 'vitest';
import {STUDENT_WORKSPACE_IDS, studentGuideReturn, studentGuideState} from '../src/utils/student-workspace-navigation';

const both = { demo: true, workspace: true };

describe('contextual student guide navigation', () => {
  it('returns to every supported student destination without serializing unrelated data', () => {
    for (const tab of STUDENT_WORKSPACE_IDS) {
      const state = studentGuideState('/demo/student', '?tab=' + tab + '&internal=not-a-return-parameter');
      expect(studentGuideReturn(state, both)).toEqual({tab, to: '/demo/student?tab=' + tab});
    }
  });

  it.each([
    ['review=week', 'review=week'],
    ['review=confirmed-week', 'review=confirmed-week'],
    ['edit=courses', 'edit=courses'],
    ['review=uncertain&edit=wrong', ''],
  ])('preserves only the supported registration subview (%s)', (query, expected) => {
    const state = studentGuideState('/dashboard', '?tab=registration&' + query);
    expect(studentGuideReturn(state, both)?.to).toBe('/dashboard?tab=registration' + (expected ? '&' + expected : ''));
  });

  it('keeps demo and authenticated context separate, even when both entry routes exist', () => {
    const demo = studentGuideState('/demo/student', '?tab=schedule');
    const workspace = studentGuideState('/dashboard', '?tab=schedule');
    expect(studentGuideReturn(demo, {demo: false, workspace: true})).toBeNull();
    expect(studentGuideReturn(workspace, {demo: true, workspace: false})).toBeNull();
    expect(studentGuideReturn(demo, {demo: true, workspace: false})?.to).toBe('/demo/student?tab=schedule');
    expect(studentGuideReturn(workspace, both)?.to).toBe('/dashboard?tab=schedule');
  });

  it('never accepts a public, management, external or ambiguous return destination', () => {
    for (const pathname of ['/help', '/admin', '/demo/admin', '//example.invalid/dashboard', '/dashboard/../admin']) {
      expect(studentGuideState(pathname, '?tab=support')).toBeNull();
    }
    for (const state of [null, '/dashboard', {source: '//example.invalid', tab: 'schedule'}, {source:'workspace',tab:'admin'}, {source:'workspace',tab:['schedule']}]) {
      expect(studentGuideReturn(state, both)).toBeNull();
    }
    expect(studentGuideReturn({source:'workspace',tab:'schedule',view:'confirmed-week',to:'//example.invalid'}, both)?.to).toBe('/dashboard?tab=schedule');
  });
});
