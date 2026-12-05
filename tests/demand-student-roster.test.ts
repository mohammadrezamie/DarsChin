import {describe,it,expect} from 'vitest';
import {filterRoster,officialTrack,normalizeRosterSearch} from '../src/domain/demand-roster';
import type {DemandResponse,DemandSurvey} from '../src/types';
const s:DemandSurvey={id:'s',title:'Synthetic survey',description:'',targetTermId:'t',universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',curriculumId:'chart',entryYearIds:['y1','y2'],trackIds:[],courseIds:['a','b'],recommendedMinimumByCourse:{},status:'OPEN',createdBy:'manager',createdAt:'2026-01-01',updatedAt:'2026-01-01'};
function row(id:string,year:string,track:string|null,courses:string[]):DemandResponse{
 return {id,surveyId:'s',userId:id,studentNumber:'100000'+id,anticipatedGraduation:'UNKNOWN',courseIds:courses,snapshot:{studentName:'دانشجوی نمونه',campusId:'c',majorId:'m',entryYearId:year,isTrackSelected:track!==null,selectedTrackId:track||undefined},submittedAt:'2026-01-01',updatedAt:'2026-01-01'};
}
describe('private demand roster',()=>{
 const rows=[row('1','y1','power',['a']),row('2','y1','control',['a','b']),row('3','y2','control',['b']),row('4','y2',null,[])];
 it('combines cohort, track and course',()=>expect(filterRoster(s,rows,{cohort:'y1',track:'control',course:'a'}).map(r=>r.id)).toEqual(['2']));
 it('includes zero-course respondents without official specialization',()=>{
  const r={...rows[3],snapshot:{...rows[3].snapshot,selectedTrackId:'power'}};
  expect(officialTrack(r)).toBeNull();expect(filterRoster(s,[...rows.slice(0,3),r],{track:'__unassigned__'}).map(x=>x.id)).toEqual(['4']);
 });
 it('excludes other scopes',()=>expect(filterRoster(s,[...rows,{...rows[0],surveyId:'other'},{...rows[0],snapshot:{...rows[0].snapshot,campusId:'other'}},{...rows[0],snapshot:{...rows[0].snapshot,majorId:'other'}},row('5','other','power',['a'])],{})).toHaveLength(4));
 it('uses the latest response and normalizes student numbers',()=>{
  const newer={...rows[0],id:'new',courseIds:['b'],updatedAt:'2026-02-01'};
  expect(filterRoster(s,[...rows,newer],{query:'۱۰۰۰۰۰۱'}).map(r=>r.id)).toEqual(['new']);
  expect(filterRoster(s,[...rows,newer],{course:'a'}).map(r=>r.id)).toEqual(['2']);
 });
 it('normalizes Arabic/Persian script',()=>expect(normalizeRosterSearch(' ي ك ۱۲٣ ')).toBe('ی ک 123'));
});
