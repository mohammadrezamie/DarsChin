import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {summarizeStudentChartProgress} from '../src/domain/student-chart-progress';
import {StudentChartProgress} from '../src/components/StudentChartProgress';
import type {Course,Curriculum,CurriculumCourse,StudentAcademicProfile} from '../src/types';
const scope={universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',entryYearId:'y'};
const chart:Curriculum={...scope,id:'v1',name:'چارت نمونه',version:'1',status:'archived',createdAt:''};
const profile:StudentAcademicProfile={...scope,userId:'student',curriculumId:'v1',isTrackSelected:false,desiredTrackIds:[],updatedAt:''};
const courses:Course[]=['a','b','c','d'].map(id=>({id,code:id,name:id,units:3,category:'اصلی',active:true}));
const row=(courseId:string,classification:CurriculumCourse['classification'],trackId?:string):CurriculumCourse=>({id:courseId+classification+(trackId||''),curriculumId:'v1',courseId,classification,trackId,active:true,suggestedSemester:1});
const assignments=[row('a','MAJOR_REQUIRED'),row('b','MAJOR_ELECTIVE'),row('c','TRACK_REQUIRED','t'),row('d','TRACK_REQUIRED','other'),row('a','TRACK_REQUIRED','t')];
const charts=[chart,{...chart,id:'v2',status:'active' as const}];
describe('informational exact-chart progress',()=>{
 it('uses archived pinned chart and only common rows before track declaration',()=>{
  const result=summarizeStudentChartProgress(profile,charts,assignments,courses,new Set(['a','c','d']))!;
  expect(result).toMatchObject({curriculumId:'v1',scope:'common-only',courseCount:2,passedCount:1,units:6,passedUnits:3});
 });
 it('counts shared course once and excludes other tracks',()=>{
  const result=summarizeStudentChartProgress({...profile,isTrackSelected:true,selectedTrackId:'t'},charts,assignments,courses,new Set(['a','c','d']))!;
  expect(result).toMatchObject({scope:'selected-track',courseCount:3,passedCount:2,units:9,passedUnits:6});
  expect(result.rows.find(r=>r.classification==='TRACK_REQUIRED')?.courseCount).toBe(1);
 });
 it('rejects missing catalog, inconsistent classification or chart, and inactive catalog entries',()=>{
  expect(summarizeStudentChartProgress({...profile,curriculumId:'missing'},charts,assignments,courses,new Set())).toBeNull();
  expect(summarizeStudentChartProgress(profile,charts,assignments,courses.slice(1),new Set())).toBeNull();
  expect(summarizeStudentChartProgress(profile,charts,[...assignments,row('a','MAJOR_ELECTIVE')],courses,new Set())).toBeNull();
  expect(summarizeStudentChartProgress(profile,charts,assignments,courses.map(c=>c.id==='a'?{...c,active:false}:c),new Set())).toBeNull();
 });
 it('labels chart coverage rather than graduation and suppresses stale numbers',()=>{
  const progress=summarizeStudentChartProgress(profile,charts,assignments,courses,new Set(['a']))!;
  const html=renderToStaticMarkup(<StudentChartProgress progress={progress} ready/>);
  expect(html).toContain('data-chart-progress');expect(html).toContain('نه درصد قطعی فارغ‌التحصیلی');expect(html).toContain('گرایش هنوز تعیین نشده');
  expect(renderToStaticMarkup(<StudentChartProgress progress={progress} ready={false}/>)).not.toContain('data-chart-progress');
 });
});
