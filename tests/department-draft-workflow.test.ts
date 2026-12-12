import {describe,it,expect} from 'vitest';
import {applyDepartmentDraftCommand,createDepartmentDraft,currentDraftVersion,type DraftAction,type DraftCommand,type DepartmentDraftState,type PlannerActor} from '../src/domain/department-draft-workflow';
import {demoScope as scope,demoDepartmentCourses as courses,demoTeachingResources as resources,demoSections as sections} from '../src/demo/department-planner-fixture';
const snapshot={sections,resources};
const grant=(actions:DraftAction[])=>({scope,actions,expiresAt:200,revoked:false});
const manager:PlannerActor={id:'manager',grants:[grant(['save','submit'])]};
const reviewer:PlannerActor={id:'education',grants:[grant(['return','approve'])]};
const start=()=>createDepartmentDraft(scope,snapshot);
const cmd=(state:DepartmentDraftState,actor:PlannerActor,command:DraftCommand)=>applyDepartmentDraftCommand(state,actor,command,courses,100);
const next=(state:DepartmentDraftState,actor:PlannerActor,action:DraftAction,extra:Partial<DraftCommand>={})=>{
 const result=cmd(state,actor,{action,expectedRevision:currentDraftVersion(state).revision,...extra});if(result.ok===false)throw Error(result.reason);return result.state;
};
const submitted=()=>next(next(start(),manager,'save',{snapshot}),manager,'submit');
describe('department draft revision and access contract',()=>{
 it('denies other scope, expired or revoked grants and unrelated roles',()=>{
  for(const g of [{...grant(['save']),scope:{...scope,termId:'other'}},{...grant(['save']),expiresAt:100},{...grant(['save']),revoked:true}]){
   expect(cmd(start(),{id:'delegate',grants:[g]},{action:'save',expectedRevision:0,snapshot})).toEqual({ok:false,reason:'forbidden'});
  }
  expect(cmd(start(),{id:'admin',grants:[]},{action:'save',expectedRevision:0,snapshot})).toEqual({ok:false,reason:'forbidden'});
 });
 it('rejects stale revision and never changes previous state',()=>{
  const state=next(start(),manager,'save',{snapshot});const before=JSON.stringify(state);
  expect(cmd(state,manager,{action:'save',expectedRevision:0,snapshot})).toEqual({ok:false,reason:'stale-revision'});
  expect(JSON.stringify(state)).toBe(before);
 });
 it('detaches the snapshot and preserves exact historical revisions',()=>{
  const editable={sections:sections.map(s=>({...s})),resources};
  const state=next(start(),manager,'save',{snapshot:editable});
  editable.sections[0].capacity=99;
  expect(currentDraftVersion(state).snapshot.sections[0].capacity).toBe(30);
  expect(state.versions[0].snapshot.sections[0].capacity).toBe(30);
 });
 it('rejects invalid resources and unknown capacity at submit but allows draft save',()=>{
  for(const broken of [{...snapshot,sections:[{...sections[0],capacity:null}]},{...snapshot,sections:[{...sections[0],instructorId:'unknown'}]},{...snapshot,sections:[]}]){
   const state=next(start(),manager,'save',{snapshot:broken});
   expect(cmd(state,manager,{action:'submit',expectedRevision:1})).toEqual({ok:false,reason:'invalid-snapshot'});
  }
 });
 it('requires independent review and locks submitted or approved versions',()=>{
  const state=submitted();
  expect(cmd(state,manager,{action:'save',expectedRevision:2,snapshot})).toEqual({ok:false,reason:'invalid-transition'});
  expect(cmd(state,{...manager,grants:[grant(['approve'])]},{action:'approve',expectedRevision:2})).toEqual({ok:false,reason:'invalid-transition'});
  const approved=next(state,reviewer,'approve');
  expect(currentDraftVersion(approved)).toMatchObject({revision:3,status:'approved',submittedBy:'manager',actorId:'education'});
  expect(cmd(approved,manager,{action:'save',expectedRevision:3,snapshot})).toEqual({ok:false,reason:'invalid-transition'});
  expect(currentDraftVersion(state).status).toBe('submitted');
 });
 it('returns with a reason and requires a new saved revision before resubmission',()=>{
  const state=submitted();
  expect(cmd(state,reviewer,{action:'return',expectedRevision:2})).toEqual({ok:false,reason:'invalid-note'});
  const returned=next(state,reviewer,'return',{note:'Review capacity'});
  expect(cmd(returned,manager,{action:'submit',expectedRevision:3})).toEqual({ok:false,reason:'invalid-transition'});
  const resubmitted=next(next(returned,manager,'save',{snapshot}),manager,'submit');
  expect(currentDraftVersion(resubmitted)).toMatchObject({revision:5,status:'submitted'});
  expect(resubmitted.versions[3].note).toBe('Review capacity');
 });
});
