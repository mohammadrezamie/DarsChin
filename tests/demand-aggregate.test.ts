import {describe,it,expect} from 'vitest';
import type {DemandSurvey,DemandResponse} from '../src/types';
import {aggregateDemand,validAggregateSelection} from '../src/domain/demand-aggregate';
const survey=(id:string,year:string):DemandSurvey=>({id,title:id,description:'',targetTermId:'term',universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',entryYearIds:[year],trackIds:[],courseIds:['a','b'],recommendedMinimumByCourse:{},status:'CLOSED',createdBy:'manager',createdAt:'2026-01-01',updatedAt:'2026-01-01'});
const response=(s:DemandSurvey,userId:string,id:string,courseIds:string[],updatedAt='2026-01-02'):DemandResponse=>({id,surveyId:s.id,userId,studentNumber:'synthetic-number',anticipatedGraduation:'UNKNOWN',courseIds,snapshot:{studentName:'Synthetic',campusId:'c',majorId:'m',entryYearId:s.entryYearIds[0],isTrackSelected:false},submittedAt:'2026-01-01',updatedAt});
describe('same-term unique demand aggregation',()=>{
 it('unions latest form choices by account, not number, and separates conflicting historical cohorts',()=>{
  const a=survey('s1','1402'),b=survey('s2','1403');
  const r=aggregateDemand([a,b],[response(a,'x','1',['b'],'2026-01-01'),response(a,'x','2',['a']),response(b,'x','3',['a','b']),response(a,'y','4',[]),response(b,'z','5',['outside']),{...response(b,'foreign','6',['a']),snapshot:{...response(b,'foreign','6',['a']).snapshot,campusId:'elsewhere'}}]);
  expect(r.participantCount).toBe(3);expect(r.submittedResponseCount).toBe(4);
  expect(r.withRequests).toBe(1);expect(r.withoutRequests).toBe(2);
  expect(r.byCourse).toEqual([{courseId:'a',count:1},{courseId:'b',count:1}]);
  expect(r.cohorts.find(g=>g.entryYearId===null)?.participantCount).toBe(1);
  expect(r.cohorts.reduce((n,g)=>n+g.participantCount,0)).toBe(3);
  expect(JSON.stringify(r)).not.toContain('synthetic-number');
 });
 it('excludes a captured chart pin that contradicts the selected form',()=>{
  const a={...survey('s1','1402'),curriculumId:'chart-one'},b=survey('s2','1403');
  const good=response(a,'valid','1',['a']);
  const wrong={...response(a,'invalid','2',['b']),snapshot:{...good.snapshot,curriculumId:'wrong-chart'}};
  const r=aggregateDemand([a,b],[good,wrong]);
  expect(r.participantCount).toBe(1);
  expect(r.byCourse.find(c=>c.courseId==='b')?.count).toBe(0);
 });
 it('rejects duplicate IDs, draft, foreign scope and different terms',()=>{
  const a=survey('s1','1402'),b=survey('s2','1403');
  expect(validAggregateSelection(a,[a,b],['s1','s2'])).toEqual([a,b]);
  expect(validAggregateSelection(a,[a,b],['s1','s1'])).toBeNull();
  expect(validAggregateSelection(a,[a,b,b],['s1','s2'])).toBeNull();
  expect(validAggregateSelection(a,[a,{...b,status:'DRAFT'}],['s1','s2'])).toBeNull();
  expect(validAggregateSelection(a,[a,{...b,targetTermId:'else'}],['s1','s2'])).toBeNull();
  expect(validAggregateSelection(a,[a,{...b,campusId:'else'}],['s1','s2'])).toBeNull();
 });
});
