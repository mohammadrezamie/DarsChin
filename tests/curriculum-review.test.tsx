import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {curriculumRuleText,createCurriculumRuleExpression,reviewCurriculumScope} from '../src/domain/curriculum-review';
import {CurriculumReviewPanel} from '../src/components/CurriculumReviewPanel';
import type {AcademicRule,Course,CurriculumCourse,Curriculum} from '../src/types';
const courses:Course[]=['a','b','c','d'].map(id=>({id,name:id,code:id,units:3,category:'اصلی',active:true}));
const assignment=(id:string,semester:number,trackId?:string):CurriculumCourse=>({id:id+trackId,curriculumId:'chart',courseId:id,trackId,suggestedSemester:semester,classification:'MAJOR_REQUIRED',active:true});
const assignments=[assignment('a',1),assignment('b',3),assignment('c',2),assignment('d',4,'track')];
const rule=(operator:'AND'|'OR'):AcademicRule=>({id:'r',curriculumId:'chart',targetCourseId:'c',relationshipType:'PREREQUISITE',expression:{type:'GROUP',operator,operands:[{type:'COURSE',courseId:'a'},{type:'COURSE',courseId:'b'}]}});
describe('curriculum review and logical editor',()=>{
 it('preserves nested AND/OR semantics and rejects malformed expressions',()=>{
  expect(curriculumRuleText({type:'GROUP',operator:'AND',operands:[rule('OR').expression,{type:'COURSE',courseId:'d'}]},id=>id)).toBe('((a یا b) و d)');
  expect(curriculumRuleText({type:'GROUP',operator:'OR',operands:[]},id=>id)).toContain('نامعتبر');
 });
 it('creates a single or compound rule only within selected scope',()=>{
  const allowed=new Set(['a','b','c']);
  expect(createCurriculumRuleExpression(['a'],'AND',allowed,'c')).toEqual({type:'COURSE',courseId:'a'});
  expect(createCurriculumRuleExpression(['a','b'],'OR',allowed,'c')).toEqual(rule('OR').expression);
  for(const ids of [['a','a'],['a','c'],['a','d'],[]])expect(createCurriculumRuleExpression(ids,'AND',allowed,'c')).toBeNull();
 });
 it('distinguishes mandatory late prerequisite from a valid alternate branch',()=>{
  expect(reviewCurriculumScope('chart',assignments,courses,[rule('OR')],null).issues).toEqual([]);
  expect(reviewCurriculumScope('chart',assignments,courses,[rule('AND')],null).issues).toContainEqual({courseId:'c',kind:'late-prerequisite',ruleId:'r'});
 });
 it('counts shared courses once, isolates tracks and leaves missing units unknown',()=>{
  const common=reviewCurriculumScope('chart',assignments,courses,[],null);
  expect(common.courseCount).toBe(3);
  const track=reviewCurriculumScope('chart',[...assignments,assignment('a',4,'track')],courses,[],'track');
  expect(track.courseCount).toBe(4);expect(track.loads[0]).toEqual({semester:1,courses:1,units:3});
  const missing=reviewCurriculumScope('chart',assignments,courses.slice(1),[],null);
  expect(missing.loads[0].units).toBeNull();expect(missing.issues).toContainEqual({courseId:'a',kind:'catalog'});
 });
 it('renders independent scope review and advisory semester warnings',()=>{
  const chart={id:'chart',version:'v1'} as Curriculum;
  const html=renderToStaticMarkup(<CurriculumReviewPanel chart={chart} assignments={assignments} courses={courses} rules={[rule('AND')]} tracks={[]}/>);
  expect(html).toContain('data-review-issue="late-prerequisite"');expect(html).toContain('الزام جدید آموزشی یا مجوز انتشار نیست');
 });
});
