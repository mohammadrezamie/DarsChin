import type {DemandResponse,StudentAcademicProfile} from '../../src/types';

export interface DemandResponseStorage {
  data:{demandResponses:DemandResponse[];studentProfiles:StudentAcademicProfile[]};
  save(onReplaced?:()=>void):void;
}
export type DemandResponseCommit={status:'committed'|'not-written'|'uncertain'|'ambiguous'};

/** Single-process JSON store. Caller must authorize and prepare the response
 * against current state synchronously. Publish profile and response together. */
export function commitDemandResponse(storage:DemandResponseStorage,response:DemandResponse):DemandResponseCommit{
  const previous=storage.data.demandResponses;
  const matches=previous.filter(row=>row.surveyId===response.surveyId&&row.userId===response.userId);
  const profiles=storage.data.studentProfiles.filter(row=>row.userId===response.userId);
  if(matches.length>1||profiles.length!==1)return {status:'ambiguous'};
  if(matches.length===1&&matches[0].id!==response.id)return {status:'not-written'};
  if(previous.some(row=>row.id===response.id&&row!==matches[0]))return {status:'ambiguous'};
  const profile=profiles[0],hadNumber=Object.hasOwn(profile,'studentNumber'),oldNumber=profile.studentNumber;
  const candidate=matches.length?previous.map(row=>row===matches[0]?response:row):[...previous,response];
  let replaced=false;
  try{
    storage.data.demandResponses=candidate;
    profile.studentNumber=response.studentNumber;
    storage.save(()=>{replaced=true;});
    return {status:'committed'};
  }catch{
    if(replaced)return {status:'uncertain'};
    storage.data.demandResponses=previous;
    if(hadNumber)profile.studentNumber=oldNumber;else delete profile.studentNumber;
    return {status:'not-written'};
  }
}
