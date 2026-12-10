import type {AuditLog,DemandSurvey} from '../../src/types';
import type {MultiCohortDraft} from '../../src/domain/demand-multi-cohort';

export type DemandManagementState={
  demandSurveys:DemandSurvey[];
  demandMultiCohortDrafts?:MultiCohortDraft[];
  auditLogs:AuditLog[];
};
export type DemandManagementPatch=Partial<Pick<DemandManagementState,'demandSurveys'|'demandMultiCohortDrafts'>>;
type Storage<T extends DemandManagementState>={data:T;save(onReplaced?:()=>void):void};
export type ManagementCommit='committed'|'not-written'|'uncertain';

/** Publish a complete, detached candidate with its audit event in one durable
 * replacement. The caller must authorize and validate all changed rows first.
 * Only synchronous single-process JSON storage is supported. A late flush
 * failure is not a successful durability acknowledgment: retain the visible
 * candidate, return uncertainty and never restore the obsolete snapshot.
 */
export function commitDemandManagement<T extends DemandManagementState>(
  storage:Storage<T>,patch:DemandManagementPatch,audit:AuditLog,
):ManagementCommit{
  const previous=storage.data;
  const candidate:T={...previous,...patch,auditLogs:[...previous.auditLogs,audit]};
  let replaced=false;
  try{
    storage.data=candidate;
    storage.save(()=>{replaced=true;});
    return 'committed';
  }catch{
    if(replaced)return 'uncertain';
    storage.data=previous;
    return 'not-written';
  }
}
