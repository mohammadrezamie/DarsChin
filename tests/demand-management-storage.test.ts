import {describe,it,expect,vi} from 'vitest';
import {commitDemandManagement,type DemandManagementState} from '../server/db/demand-management-storage';
import type {AuditLog,DemandSurvey} from '../src/types';
import type {MultiCohortDraft} from '../src/domain/demand-multi-cohort';
const audit:AuditLog={id:'synthetic-audit',adminId:'synthetic-admin',action:'DEMAND_MULTI_COHORT_GROUP_CREATED',entityType:'DEMAND_SURVEY',entityId:'group',createdAt:'2026-01-01T00:00:00Z'};
const survey={id:'survey',status:'DRAFT'} as DemandSurvey;
const draft={id:'draft',revision:2,createdSurveyGroupId:'group'} as MultiCohortDraft;
function fixture(){
  const data:DemandManagementState & {unrelated:{value:number}}={demandSurveys:[],auditLogs:[],unrelated:{value:1}};
  const save=vi.fn<(onReplaced?:()=>void)=>void>(replaced=>replaced?.());
  return {data,save};
}
describe('atomic demand management storage',()=>{
  it('commits forms, draft revision and audit once while preserving unrelated state',()=>{
    const s=fixture(),old=s.data;
    expect(commitDemandManagement(s,{demandSurveys:[survey],demandMultiCohortDrafts:[draft]},audit)).toBe('committed');
    expect(s.save).toHaveBeenCalledTimes(1);
    expect(s.data).toEqual({demandSurveys:[survey],demandMultiCohortDrafts:[draft],auditLogs:[audit],unrelated:{value:1}});
    expect(s.data.unrelated).toBe(old.unrelated);expect(old.demandSurveys).toEqual([]);
    expect(Object.hasOwn(old,'demandMultiCohortDrafts')).toBe(false);expect(old.auditLogs).toEqual([]);
  });
  it('restores exact prior state and absent optional collection before replacement',()=>{
    const s=fixture(),old=s.data;
    s.save.mockImplementationOnce(()=>{throw Error('synthetic pre-replacement');});
    expect(commitDemandManagement(s,{demandSurveys:[survey],demandMultiCohortDrafts:[draft]},audit)).toBe('not-written');
    expect(s.data).toBe(old);expect(Object.hasOwn(s.data,'demandMultiCohortDrafts')).toBe(false);
  });
  it('retains the visible candidate and its audit after late replacement failure',()=>{
    const s=fixture(),old=s.data;
    s.save.mockImplementationOnce(replaced=>{replaced?.();throw Error('synthetic late flush');});
    expect(commitDemandManagement(s,{demandSurveys:[survey],demandMultiCohortDrafts:[draft]},audit)).toBe('uncertain');
    const visible=s.data;
    expect(visible.demandSurveys).toEqual([survey]);expect(visible.auditLogs).toEqual([audit]);
    expect(old.demandSurveys).toEqual([]);expect(old.auditLogs).toEqual([]);
    const later={...audit,id:'later'};
    expect(commitDemandManagement(s,{},later)).toBe('committed');
    expect(s.data.demandSurveys).toBe(visible.demandSurveys);expect(s.data.auditLogs).toEqual([audit,later]);
  });
  it('retains attempted private access audit after late failure without changing forms',()=>{
    const s=fixture();s.data.demandSurveys=[survey];const forms=s.data.demandSurveys;
    s.save.mockImplementationOnce(replaced=>{replaced?.();throw Error('synthetic late flush');});
    expect(commitDemandManagement(s,{},audit)).toBe('uncertain');
    expect(s.data.demandSurveys).toBe(forms);expect(s.data.auditLogs).toEqual([audit]);
  });
});
