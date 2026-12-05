import React from 'react';
import {describe,expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {demandDependencyReport} from '../src/domain/demand-dependency';
import {DemandDependencyPanel} from '../src/components/DemandDependencyPanel';
import type {AcademicRule,Curriculum,CurriculumCourse,DemandSurvey,Track} from '../src/types';
const chart:Curriculum={id:'chart',version:'1403-v1',name:'Synthetic chart',universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',entryYearId:'y',status:'archived',createdAt:'2026-01-01'};
const survey:DemandSurvey={id:'survey',title:'Synthetic demand',description:'',targetTermId:'t',universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',curriculumId:'chart',entryYearIds:['y'],trackIds:[],courseIds:['a','b'],recommendedMinimumByCourse:{},status:'CLOSED',createdBy:'manager',createdAt:'2026-01-01',updatedAt:'2026-01-01'};
const assignments:CurriculumCourse[]=['a','b','c','p','q'].map((courseId,i)=>({id:'cc'+i,curriculumId:'chart',courseId,trackId:courseId==='p'?'power':courseId==='q'?'control':null,classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true}));
const tracks:Track[]=['power','control'].map(id=>({id,majorId:'m',name:id,code:id,active:true}));
const rule=(id:string,targetCourseId:string,source:string,trackId?:string):AcademicRule=>({id,curriculumId:'chart',targetCourseId,relationshipType:'PREREQUISITE',expression:{type:'COURSE',courseId:source},trackId});
const rules=[rule('ab','b','a'),rule('bc','c','b'),rule('ap','p','a','power'),rule('bq','q','b','control')];
const analyze=(s:DemandSurvey=survey,c:Curriculum[]= [chart],r:AcademicRule[]=rules)=>demandDependencyReport(s,c,assignments,r,tracks);
describe('scoped structural demand dependency report',()=>{
 it('uses the pinned historical chart and shared graph only, including downstream courses outside the questionnaire',()=>{
  const result=analyze();expect(result.status).toBe('ready');
  if(result.status==='ready')expect(result.rows.find(row=>row.courseId==='a')).toMatchObject({directDependents:1,downstreamCount:2,longestChain:2,downstreamIds:['b','c']});
 });
 it('includes only the selected track plus common rules',()=>{
  const result=analyze({...survey,trackIds:['power']});expect(result.status).toBe('ready');
  if(result.status==='ready')expect(result.rows.find(row=>row.courseId==='a')?.downstreamIds).toEqual(['b','c','p']);
 });
 it('fails closed for missing duplicate or mismatched charts, foreign tracks and mixed cohorts',()=>{
  expect(analyze(survey,[]).status).toBe('unavailable');expect(analyze(survey,[chart,chart]).status).toBe('unavailable');
  for(const s of [{...survey,entryYearIds:['other']},{...survey,trackIds:['foreign']},{...survey,trackIds:['power','control']},{...survey,courseIds:['p']}]){
    expect(analyze(s).status).toBe('unavailable');
  }
 });
 it('ignores rules belonging to other charts but rejects invalid common references, cycles and wrong rule scope',()=>{
  expect(analyze(survey,[chart],[...rules,{...rule('foreign','q','p'),curriculumId:'foreign'}]).status).toBe('ready');
  for(const bad of [rule('cycle','a','c'),rule('bad','p','a'),{...rule('wrong','b','a'),entryYearId:'other'}]){
    expect(analyze({...survey,trackIds:['power']},[chart],[...rules,bad])).toEqual({status:'unavailable',reason:'rules'});
  }
 });
 it('keeps general elective demand outside the common dependency graph without inventing zero counts',()=>{
  const mixed={...survey,courseIds:['a','p']};
  const electiveAssignments=assignments.map(a=>a.courseId==='p'?{...a,classification:'TRACK_ELECTIVE' as const}:a);
  const result=demandDependencyReport(mixed,[chart],electiveAssignments,rules,tracks);
  expect(result.status).toBe('ready');
  if(result.status==='ready'){
    expect(result.unavailableCourseIds).toEqual(['p']);
    expect(result.rows.map(row=>row.courseId)).toEqual(['a']);
    expect(result.rows[0].downstreamIds).toEqual(['b','c']);
  }
  expect(demandDependencyReport(mixed,[chart],electiveAssignments,rules,tracks.map(t=>({...t,active:false}))).status).toBe('unavailable');
 });
 it('recognizes alternative branches without treating corequisites as prerequisites',()=>{
  const result=analyze(survey,[chart],[{...rule('or','c','a'),expression:{type:'GROUP',operator:'OR',operands:[{type:'COURSE',courseId:'a'},{type:'COURSE',courseId:'b'}]}},{...rule('co','b','a'),relationshipType:'COREQUISITE'}]);
  expect(result.status).toBe('ready');
  if(result.status==='ready'){expect(result.hasChoices).toBe(true);expect(result.rows.find(row=>row.courseId==='a')).toMatchObject({downstreamIds:['c'],longestChain:1});}
 });
 it('renders unavailable explicitly, and valid historical chart with no eligibility guarantee',()=>{
  const render=(dependency:ReturnType<typeof analyze>)=>renderToStaticMarkup(<DemandDependencyPanel survey={survey} dependency={dependency} counts={[]} courseName={id=>id} trackName={id=>id}/>);
  expect(render(analyze())).toContain('1403-v1');
  expect(render(analyze())).toContain('فقط قوانین و دروس مشترک');
  expect(render({status:'unavailable',reason:'chart'})).not.toContain('<table');
 });
});
