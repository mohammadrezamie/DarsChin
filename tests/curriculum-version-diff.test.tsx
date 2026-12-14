import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {compareChartVersions,readChartVersionSnapshot,type ChartVersionSnapshot} from '../src/domain/curriculum-version-diff';
import {CurriculumVersionDiff} from '../src/components/CurriculumVersionDiff';
import type {Curriculum,AcademicRule,CurriculumCourse} from '../src/types';
const chart:Curriculum={id:'old',name:'Old',version:'1',status:'active',universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',entryYearId:'y',createdAt:''};
const next:Curriculum={...chart,id:'new',version:'2',status:'draft'};
const assignment=(curriculumId:string,courseId:string,semester=1,trackId?:string):CurriculumCourse=>({id:curriculumId+courseId+(trackId||''),curriculumId,courseId,trackId,classification:'MAJOR_REQUIRED',suggestedSemester:semester,active:true});
const rule=(curriculumId:string,operator:'AND'|'OR'='AND'):AcademicRule=>({id:curriculumId+'rule',curriculumId,targetCourseId:'c',relationshipType:'PREREQUISITE',expression:{type:'GROUP',operator,operands:[{type:'COURSE',courseId:'a'},{type:'COURSE',courseId:'b'}]}});
const before:ChartVersionSnapshot={curriculum:chart,courses:[assignment('old','a'),assignment('old','b'),assignment('old','c',2)],prerequisites:[rule('old')],corequisites:[]};
const after:ChartVersionSnapshot={curriculum:next,courses:[assignment('new','a'),assignment('new','b'),assignment('new','c',2)],prerequisites:[rule('new')],corequisites:[]};
describe('read-only exact-scope chart comparison',()=>{
 it('ignores regenerated IDs and operand order, not AND vs OR',()=>{
  const reordered={...rule('new'),expression:{...rule('new').expression,operands:[...rule('new').expression.operands!].reverse()}};
  expect(compareChartVersions(before,{...after,prerequisites:[reordered]})).toMatchObject({added:[],removed:[],changed:[],rulesAdded:[],rulesRemoved:[]});
  const diff=compareChartVersions(before,{...after,prerequisites:[rule('new','OR')]})!;
  expect(diff.rulesAdded).toHaveLength(1);expect(diff.rulesRemoved).toHaveLength(1);
 });
 it('separates changed semester/classification from track moves and inactive assignments',()=>{
  const diff=compareChartVersions(before,{...after,courses:[{...assignment('new','a',2),classification:'MAJOR_ELECTIVE'},assignment('new','b',1,'track'),{...assignment('new','c',2),active:false}]})!;
  expect(diff.changed.map(r=>r.after.courseId)).toEqual(['a']);expect(diff.added.map(r=>r.courseId)).toEqual(['b']);expect(diff.removed.map(r=>r.courseId)).toEqual(['b','c']);
 });
 it('rejects foreign versions, malformed rows and duplicate active assignments',()=>{
  expect(readChartVersionSnapshot(after,chart)).toBeNull();
  expect(compareChartVersions(before,{...after,curriculum:{...next,entryYearId:'other'}})).toBeNull();
  expect(readChartVersionSnapshot({...after,courses:[...after.courses,{...after.courses[0],id:'duplicate'}]},next)).toBeNull();
  expect(readChartVersionSnapshot({...after,prerequisites:[{...rule('new'),expression:{type:'GROUP',operator:'OR',operands:[]}}]},next)).toBeNull();
 });
 it('preserves duplicated clauses, changed notes and scoped rules as differences',()=>{
  const duplicate={...rule('new'),id:'second'};
  expect(compareChartVersions(before,{...after,prerequisites:[rule('new'),duplicate]})?.rulesAdded).toEqual([duplicate]);
  expect(compareChartVersions(before,{...after,prerequisites:[{...rule('new'),trackId:'t',notes:'changed'}]})?.rulesRemoved).toHaveLength(1);
 });
 it('renders only comparable versions without reading or changing anything on initial render',()=>{
  const html=renderToStaticMarkup(<CurriculumVersionDiff chart={next} charts={[next,chart,{...chart,id:'foreign',campusId:'elsewhere',name:'FOREIGN'}]} courses={[]} tracks={[]}/>);
  expect(html).toContain('مقایسه نسخه‌های چارت');expect(html).toContain('Old');expect(html).not.toContain('FOREIGN');expect(html).not.toContain('data-version-diff-result');
 });
});
