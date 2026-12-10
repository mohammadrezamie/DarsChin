import { describe, expect, it } from 'vitest';
import { createPlanOperationId, planMutationOutcome, planVersionOptions, readPlanVersion, receiptObservation } from '../src/utils/student-plan-version';

const version='a'.repeat(64), next='b'.repeat(64);
describe('student plan version protocol', () => {
  it('creates operation identifiers only for guarded requests and includes both headers', () => {
    expect(createPlanOperationId(null)).toBeNull();
    const op=createPlanOperationId(version);
    expect(op).toMatch(/^[a-f0-9]{32}$/);
    expect(createPlanOperationId(version)).not.toBe(op);
    expect(planVersionOptions(version,op)).toEqual({headers:{'X-Student-Plan-Version':version,'X-Student-Plan-Operation':op}});
    expect(planVersionOptions(null,op)).toEqual({});
  });
  it('observes only a matching receipt and requires reload for both replay responses', () => {
    const pending={userId:'a',termId:'term-a',operationId:'f'.repeat(32)};
    const row={...pending,status:'observed',planVersion:version};
    expect(receiptObservation(row,pending)).toBe('observed');
    expect(receiptObservation({...row,termId:'wrong'},pending)).toBe('unavailable');
    expect(receiptObservation({...row,operationId:'wrong'},pending)).toBe('unavailable');
    expect(receiptObservation({...row,planVersion:'invalid'},pending)).toBe('unavailable');
    expect(receiptObservation({...row,status:'missing'},pending)).toBe('missing');
    for(const code of ['PLAN_OPERATION_RECORDED','PLAN_OPERATION_MISMATCH'])
      expect(planMutationOutcome({success:false,code},version)).toBe('reload');
  });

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
