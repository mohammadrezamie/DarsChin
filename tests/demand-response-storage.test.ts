import {describe,expect,it,vi} from 'vitest';
import type {DemandResponse,StudentAcademicProfile,DemandSurvey} from '../src/types';
import {commitDemandResponse} from '../server/db/demand-response-storage';
import {demandResponseVersion,prepareDemandResponse} from '../server/utils/demand-response-policy';

function fixture(){
  const profile={userId:'a',campusId:'camp',majorId:'major',entryYearId:'year',isTrackSelected:false} as StudentAcademicProfile;
  const peer={...profile,userId:'b',studentNumber:'888888'};
  const survey={id:'survey',courseIds:['c','d'],questions:[]} as unknown as DemandSurvey;
  const create=(previous?:DemandResponse,studentNumber='۱۲۳۴۵۶')=>{
    const result=prepareDemandResponse(survey,profile,{id:'a',name:'Synthetic student'},
      {studentNumber,courseIds:['d','c'],anticipatedGraduation:'NO'},previous,1000);
    if(result.status!=='ready')throw Error('fixture rejected');return result.response;
  };
  const save=vi.fn<(onReplaced?:()=>void)=>void>(replaced=>replaced?.());
  const storage={data:{demandResponses:[] as DemandResponse[],studentProfiles:[profile,peer]},save};
  return {profile,peer,survey,create,storage,save};
}
describe('shared demand submission and atomic JSON persistence',()=>{
  it('normalizes identifiers, preserves historical identity and rotates opaque versions even at identical instants',()=>{
    const {create}=fixture();const first=create(),second=create(first);
    expect(first.studentNumber).toBe('123456');
    expect(second.id).toBe(first.id);expect(second.submittedAt).toBe(first.submittedAt);
    expect(second.updatedAt).toBe(first.updatedAt);
    expect(demandResponseVersion('a','survey',first)).not.toBe(demandResponseVersion('a','survey',second));
    expect(demandResponseVersion('a','survey',first)).toBe(demandResponseVersion('a','survey',Object.fromEntries(Object.entries(first).reverse()) as unknown as DemandResponse));
    expect(demandResponseVersion('a','survey',undefined)).not.toBe(demandResponseVersion('b','survey',undefined));
  });
  it('preserves course order and prevents revision into another historical cohort',()=>{
    const {profile,survey,create}=fixture();const first=create();
    expect(first.courseIds).toEqual(['d','c']);
    expect(prepareDemandResponse(survey,{...profile,entryYearId:'new'},{id:'a',name:'Synthetic'},
      {studentNumber:'123456',courseIds:[],anticipatedGraduation:'NO'},first).status).toBe('rejected');
  });
  it('rolls back both response and absent profile field on pre-replacement failure',()=>{
    const {storage,profile,create,save}=fixture();const original=storage.data.demandResponses;
    save.mockImplementationOnce(()=>{throw Error('synthetic disk failure');});
    expect(commitDemandResponse(storage,create())).toEqual({status:'not-written'});
    expect(storage.data.demandResponses).toBe(original);expect(Object.hasOwn(profile,'studentNumber')).toBe(false);
  });
  it('preserves visible response and number after late durability failure, then saves without reverting them',()=>{
    const {storage,profile,peer,create,save}=fixture();const first=create();
    expect(commitDemandResponse(storage,first).status).toBe('committed');
    const changed=create(first,'654321');
    save.mockImplementationOnce(replaced=>{replaced?.();throw Error('synthetic late flush');});
    expect(commitDemandResponse(storage,changed).status).toBe('uncertain');
    expect(storage.data.demandResponses).toEqual([changed]);expect(profile.studentNumber).toBe('654321');
    expect(peer.studentNumber).toBe('888888');storage.save();
    expect(storage.data.demandResponses).toEqual([changed]);
  });
  it('refuses ambiguous legacy scope or reused response identity without saving',()=>{
    const {storage,create,save}=fixture();const first=create();
    storage.data.demandResponses=[first,{...first,id:'duplicate'}];
    expect(commitDemandResponse(storage,first).status).toBe('ambiguous');
    storage.data.demandResponses=[{...first,userId:'b'}];
    expect(commitDemandResponse(storage,first).status).toBe('ambiguous');
    expect(save).not.toHaveBeenCalled();
  });
});
