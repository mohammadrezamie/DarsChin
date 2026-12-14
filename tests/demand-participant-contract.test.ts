import {describe,it,expect} from 'vitest';
import {validPrivateParticipantReport as valid} from '../src/domain/demand-participant-contract';
const row={studentName:'Synthetic',studentNumber:'001',cohortId:'y',cohortLabel:'Year',declaredTrackId:null,declaredTrackLabel:null,anticipatedGraduation:'UNKNOWN',updatedAt:'2026-01-01',courses:[]};
const report={surveyId:'a',page:1,pageSize:25,total:1,rows:[row],cohortIds:[{id:'y',label:'Year'}],declaredTracks:[],hasUndeclared:true,groups:[{cohortId:'y',cohortLabel:'Year',trackId:null,trackLabel:null,count:1}]};
const context={surveyId:'a',page:1};
describe('private participant response contract',()=>{
 it('accepts a matching complete report and rejects a different identity or report kind',()=>{
  expect(valid(report,context)).toBe(true);
  expect(valid({...report,surveyId:'b'},context)).toBe(false);
  expect(valid({...report,groupId:'g'},context)).toBe(false);
  expect(valid({...report,surveyId:undefined,groupId:'g',uniqueStudentCount:1},{...context,groupId:'g'})).toBe(true);
 });
 it('rejects invalid counts, pages, missing rows, malformed courses and inconsistent grouped totals',()=>{
  for(const candidate of [{...report,page:2},{...report,total:2},{...report,rows:undefined},{...report,rows:[{...row,courses:null}]},{...report,groups:[]}])expect(valid(candidate,context)).toBe(false);
 });
 it('only accepts answer details with explicit opt-in and never in ordinary exports',()=>{
  const detailed={...report,rows:[{...row,questionAnswers:[{title:'Synthetic question',values:['Answer']}]}]};
  expect(valid(detailed,context)).toBe(false);
  expect(valid(detailed,{...context,includeAnswers:true})).toBe(true);
  expect(valid(detailed,{...context,includeAnswers:true,exporting:true})).toBe(false);
  expect(valid(report,{...context,exporting:true})).toBe(true);
  expect(valid({...report,rows:[{...row,questionAnswersUnavailable:true}]},{...context,includeAnswers:true})).toBe(true);
 });
});

it('rejects duplicate groups, duplicate courses, inconsistent page membership and mismatched filters',()=>{
 for(const candidate of [
 {...report,cohortIds:[report.cohortIds[0],report.cohortIds[0]]},
 {...report,total:2,rows:[row,row],groups:[report.groups[0],report.groups[0]]},
 {...report,rows:[{...row,cohortId:'outside'}]},
 {...report,rows:[{...row,courses:[{id:'a',name:'A',code:'01'},{id:'a',name:'A',code:'01'}]}]},
 {...report,rows:[{...row,anticipatedGraduation:['UNKNOWN']}]},
 {...report,uniqueStudentCount:1},
 ])expect(valid(candidate,context)).toBe(false);
 expect(valid(report,{...context,filter:{page:1,course:'a'}})).toBe(false);
 expect(valid(report,{...context,filter:{page:1,cohort:'outside'}})).toBe(false);
 expect(valid(report,{...context,filter:{page:1,responseState:'with-courses'}})).toBe(false);
 expect(valid(report,{...context,filter:{page:1,responseState:'without-courses',trackState:'undeclared'}})).toBe(true);
});

it('rejects rows outside the applied normalized search or primary sort order',()=>{
 const second={...row,studentNumber:'002',updatedAt:'2026-01-02T00:00:00Z',courses:[{id:'a',name:'A',code:'01'}]};
 const two={...report,total:2,rows:[row,second],groups:[{...report.groups[0],count:2}]};
 expect(valid(two,{...context,filter:{page:1,sort:'courses-desc'}})).toBe(false);
 expect(valid(two,{...context,filter:{page:1,sort:'recent'}})).toBe(false);
 expect(valid({...two,rows:[second,row]},{...context,filter:{page:1,sort:'recent'}})).toBe(true);
 expect(valid(report,{...context,filter:{page:1,query:'۰۰۱'}})).toBe(true);
 expect(valid(report,{...context,filter:{page:1,query:'۰۰۲'}})).toBe(false);
});
