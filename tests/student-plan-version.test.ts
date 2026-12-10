import { describe, expect, it } from 'vitest';
import { planMutationOutcome, planVersionOptions, readPlanVersion } from '../src/utils/student-plan-version';

const version='a'.repeat(64), next='b'.repeat(64);
describe('student plan version protocol', () => {
  it('only accepts well-formed opaque versions and leaves legacy requests unchanged', () => {
    expect(readPlanVersion(version)).toBe(version);
    for(const bad of [null,undefined,123,'a'.repeat(63),'A'.repeat(64),'x'.repeat(64)]) expect(readPlanVersion(bad)).toBeNull();
    expect(planVersionOptions(null)).toEqual({});
    expect(planVersionOptions(version)).toEqual({headers:{'X-Student-Plan-Version':version}});
  });
  it('accepts a confirmed version or a legacy response, never a downgrade after guarding', () => {
    expect(planMutationOutcome({success:true,planVersion:next},version)).toBe('accepted');
    expect(planMutationOutcome({success:true},null)).toBe('accepted');
    expect(planMutationOutcome({success:true},version)).toBe('reload');
    expect(planMutationOutcome({success:true,planVersion:'invalid'},version)).toBe('reload');
    expect(planMutationOutcome({success:true,planVersion:'invalid'},null)).toBe('reload');
  });
  it('requires a fresh read for stale or uncertain outcomes, not ordinary domain rejection', () => {
    expect(planMutationOutcome({success:false,code:'PLAN_VERSION_CONFLICT'},version)).toBe('reload');
    expect(planMutationOutcome({success:false,code:'PLAN_WRITE_UNCONFIRMED'},version)).toBe('reload');
    expect(planMutationOutcome({success:false,error:'academic rule'},version)).toBe('rejected');
  });
});
