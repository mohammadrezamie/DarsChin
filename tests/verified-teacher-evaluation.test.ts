import {describe,it,expect} from 'vitest';
import {changeEvaluationCollection,eligibleEvaluationAssignments,isEvaluationAccepting,recordVerifiedRating,publishEvaluation,type EvaluationAssignment,type EvaluationCampaign,type EvaluationManager,type ParticipationEvidence,type VerifiedRating} from '../src/domain/verified-teacher-evaluation';
import {demoScope as scope} from '../src/demo/department-planner-fixture';
const faculty:EvaluationAssignment={id:'a',sectionId:'s1',courseId:'circuits',teacherId:'t1',role:'faculty',scope};
const assistant:EvaluationAssignment={...faculty,id:'b',teacherId:'t1',role:'assistant'};
const other:EvaluationAssignment={...faculty,id:'c',sectionId:'s2'};
const assignments=[faculty,assistant,other];
const campaign:EvaluationCampaign={id:'eval',scope,assignmentIds:['a','b','c'],opensAt:100,closesAt:200,status:'open'};
const manager:EvaluationManager={id:'manager',grants:[{scope,actions:['open','close','publish'],expiresAt:500,revoked:false}]};
const scores={teachingClarity:5,courseOrganization:4,assessmentFairness:3,studentSupport:4};
const proof=(studentId:string,assignmentId='a'):ParticipationEvidence=>({studentId,assignmentId,state:'verified-attendance',source:'authoritative'});
const write=(id:string,assignmentId='a',old:VerifiedRating[]=[],at=150)=>recordVerifiedRating(campaign,id,assignmentId,scores,assignments,[proof(id,assignmentId)],old,at);
describe('verified instructor evaluation contract',()=>{
 it('permits only verified participation for a specific teacher assignment, not a selected or self-reported course',()=>{
  expect(eligibleEvaluationAssignments(campaign,'u',assignments,[proof('u')],150).map(a=>a.id)).toEqual(['a']);
  expect(eligibleEvaluationAssignments(campaign,'u',assignments,[{...proof('u'),source:'self-reported'}],150)).toEqual([]);
  expect(eligibleEvaluationAssignments(campaign,'u',assignments,[proof('u'),proof('u')],150)).toEqual([]);
  expect(eligibleEvaluationAssignments(campaign,'u',assignments,[{...proof('u'),state:'verified-completion'}],150)).toHaveLength(1);
 });
 it('rejects closed collection and out-of-window writes, accepts start but not end',()=>{
  expect(isEvaluationAccepting(campaign,100)).toBe(true);
  expect(isEvaluationAccepting(campaign,200)).toBe(false);
  expect(write('u','a',[],200)).toEqual({ok:false,reason:'not-eligible'});
  expect(recordVerifiedRating({...campaign,status:'closed'},'u','a',scores,assignments,[proof('u')],[],150)).toEqual({ok:false,reason:'not-eligible'});
 });
 it('requires explicit manager scope, unexpired unrevoked grant, and legal state transitions',()=>{
  expect(changeEvaluationCollection({...campaign,status:'draft'},manager,'open',assignments,90)?.status).toBe('open');
  for(const grant of [{...manager.grants[0],scope:{...scope,majorId:'other'}},{...manager.grants[0],expiresAt:150},{...manager.grants[0],revoked:true}]){
   expect(changeEvaluationCollection(campaign,{id:'manager',grants:[grant]},'close',assignments,150)).toBeNull();
  }
  expect(changeEvaluationCollection({...campaign,status:'published'},manager,'open',assignments,150)).toBeNull();
 });
 it('rejects cross-scope or ambiguous assignments and malformed stars',()=>{
  expect(eligibleEvaluationAssignments(campaign,'u',[...assignments,faculty],[proof('u')],150)).toEqual([]);
  expect(eligibleEvaluationAssignments(campaign,'u',[{...faculty,scope:{...scope,termId:'other'}},assistant,other],[proof('u')],150)).toEqual([]);
  expect(recordVerifiedRating(campaign,'u','a',{...scores,teachingClarity:6},assignments,[proof('u')],[],150)).toEqual({ok:false,reason:'invalid-stars'});
 });
 it('upserts only the authenticated student and assignment without mutating earlier rows',()=>{
  const first=write('u');if(first.ok===false)throw Error('fixture');
  const second=recordVerifiedRating(campaign,'u','a',{...scores,teachingClarity:1},assignments,[proof('u')],first.ratings,160);
  if(second.ok===false)throw Error('fixture');
  expect(second.ratings).toHaveLength(1);expect(second.ratings[0].scores.teachingClarity).toBe(1);expect(first.ratings[0].scores.teachingClarity).toBe(5);
 });
 it('publishes fixed role-separated aggregates, suppresses exact small counts and deduplicates students across sections',()=>{
  let ratings:VerifiedRating[]=[];
  for(const [id,assignment] of [['u1','a'],['u2','a'],['u3','a'],['u4','a'],['u5','a'],['u1','c'],['u1','b']]){
   const result=write(id,assignment,ratings);if(result.ok===false)throw Error('fixture');ratings=result.ratings;
  }
  expect(publishEvaluation(campaign,manager,assignments,ratings,201)).toBeNull();
  const closed=changeEvaluationCollection(campaign,manager,'close',assignments,201)!;
  const published=publishEvaluation(closed,manager,assignments,ratings,201)!;
  expect(published.campaign.status).toBe('published');
  expect(published.summaries.find(r=>r.role==='faculty')).toMatchObject({sampleSize:5,average:4,scores});
  expect(published.summaries.find(r=>r.role==='assistant')).toMatchObject({sampleSize:null,average:null,scores:null});
  expect(JSON.stringify(published.summaries)).not.toContain('u1');
  expect(publishEvaluation(published.campaign,manager,assignments,ratings,201)).toBeNull();
 });
});

it('rejects a stale edit and cannot publish a closed snapshot before its collection opens',()=>{
 const initial=write('u','a',[],175);if(initial.ok===false)throw Error('fixture');
 expect(write('u','a',initial.ratings,150)).toEqual({ok:false,reason:'not-eligible'});
 expect(publishEvaluation({...campaign,status:'closed'},manager,assignments,initial.ratings,99)).toBeNull();
});
it('keeps contributions from distinct campaigns or assignments separate',()=>{
 const initial=write('u');if(initial.ok===false)throw Error('fixture');
 const next=write('u','b',initial.ratings,160);if(next.ok===false)throw Error('fixture');
 expect(next.ratings.map(r=>r.assignmentId)).toEqual(['a','b']);
 expect(initial.ratings).toHaveLength(1);
});
