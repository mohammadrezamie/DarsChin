import {describe,it,expect} from 'vitest';
import {registrationReadiness} from '../src/domain/registration-readiness';
import type {RegistrationStep} from '../src/domain/registration-queue';
const row=(id:string,patch:Partial<RegistrationStep>={})=>({courseId:id,courseName:id,offeringId:id,ready:true,copyCode:'123',groupCode:'01',dependencyCourseIds:[],...patch} as RegistrationStep);
describe('registration checklist readiness',()=>{
 it('does not advertise a ready action before verification',()=>{
  expect(registrationReadiness([row('a')],['a','b'],new Set(),false)).toMatchObject({chosen:2,queued:1,missing:['b'],actionable:null,needsReview:null,next:undefined});
 });
 it('separates missing course, manual mark, dependencies and incomplete codes',()=>{
  const steps=[row('a'),row('b',{dependencyCourseIds:['a']}),row('c',{ready:false}),row('d',{copyCode:null})];
  expect(registrationReadiness(steps,['a','b','c','d','e','e'],new Set(),true)).toMatchObject({chosen:5,queued:4,missing:['e'],manualMarks:0,actionable:1,waitingForDependency:1,needsReview:2,next:{courseId:'a'}});
  expect(registrationReadiness(steps,['a','b','c','d','e'],new Set(['a','unknown']),true)).toMatchObject({manualMarks:1,actionable:1,waitingForDependency:0,next:{courseId:'b'}});
 });
 it('does not mistake all visible manual marks for all chosen courses being in queue',()=>{
  expect(registrationReadiness([row('a')],['a','b'],new Set(['a']),true)).toMatchObject({manualMarks:1,missing:['b'],actionable:0,next:undefined});
 });
 it('supports existing legacy direct queue without a wishlist',()=>{
  expect(registrationReadiness([row('a')],undefined,new Set(),true)).toMatchObject({chosen:1,queued:1,missing:[],actionable:1});
 });
});

it('never treats an ambiguous primary, missing course or unrelated mark as a dependency proof',()=>{
 const rows=[row('a',{ambiguousPrimary:true}),row('b',{dependencyCourseIds:['a']}),row('c')];
 expect(registrationReadiness(rows,['a','b','missing'],new Set(['a','c']),true)).toMatchObject({chosen:3,queued:2,manualMarks:0,missing:['missing'],actionable:0,waitingForDependency:1,needsReview:1,next:undefined});
});

it('classifies checklist display without changing manual marks or sequence',async()=>{
 const {registrationRowState}=await import('../src/domain/registration-readiness');
 const base=row('a',{groupCode:'01'});
 expect(registrationRowState(base,new Set(),false)).toBe('checking');
 expect(registrationRowState(base,new Set(),true)).toBe('ready');
 expect(registrationRowState({...base,dependencyCourseIds:['b']},new Set(),true)).toBe('waiting');
 expect(registrationRowState({...base,groupCode:''},new Set(),true)).toBe('review');
 expect(registrationRowState(base,new Set(['a']),true)).toBe('marked');
 expect(registrationRowState({...base,ambiguousPrimary:true},new Set(['a']),true)).toBe('review');
});

it('never offers an incomplete group identity for copy or dependency proof',()=>{
 const rows=[row('a',{groupCode:''}),row('b',{dependencyCourseIds:['a']})];
 expect(registrationReadiness(rows,undefined,new Set(['a']),true)).toMatchObject({manualMarks:0,actionable:0,needsReview:1,waitingForDependency:1,next:undefined});
});

it('preserves fallback slots with absent, foreign and duplicate report identities',async()=>{
 const {registrationAlternativeSlots}=await import('../src/domain/registration-readiness');
 const {courseId,offeringId}=row('a');
 const eligible={courseId,offeringId:'known',canSelect:true,isEligible:true,overallStatus:'AVAILABLE'} as import('../src/types').CourseEligibilityResult;
 const stored=[offeringId,'missing','known','dup','foreign','known'];
 const report=[eligible,{...eligible,offeringId:'dup'},{...eligible,offeringId:'dup'},{...eligible,offeringId:'foreign',courseId:'other'}];
 const result=registrationAlternativeSlots(courseId,offeringId,stored,report);
 expect(result.map(x=>[x.id,x.rank,x.eligible])).toEqual([['missing',2,false],['known',3,true],['dup',4,false],['foreign',5,false]]);
 expect(result.filter(x=>x.row!==null)).toHaveLength(1);
 expect(stored).toEqual([offeringId,'missing','known','dup','foreign','known']);
});
