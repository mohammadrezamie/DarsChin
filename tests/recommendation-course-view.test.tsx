import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {recommendationCourseViews,filterRecommendationCourses,recommendationGroupAction} from '../src/domain/recommendation-course-view';
import {RecommendationsPanel} from '../src/components/RecommendationsPanel';
import type {CourseRecommendation,CourseEligibilityResult} from '../src/types';
const rec:CourseRecommendation={courseId:'c',offeringId:'g1',courseName:'مدار',courseCode:'۱۲۰',units:3,category:'اصلی',score:85,priority:'HIGH',suggestedSemester:4,reasons:['دلیل نمونه'],unlockedFutureCoursesCount:1,unlockedCourseNames:['کنترل']};
const group=(id:string,courseId='c'):CourseEligibilityResult=>({offeringId:id,courseId,courseName:'مدار',courseCode:'120',units:3,category:'اصلی',groupCode:id,instructor:'استاد '+id,dayOfWeek:'شنبه',startTime:'08:00',endTime:'10:00',capacity:30,enrolledCount:0,enrolledCountKnown:false,overallStatus:'AVAILABLE',canSelect:true,isEligible:true,primaryReason:'',allReasons:[],missingPrerequisites:[],missingCorequisites:[]});
describe('course-first recommendation presentation',()=>{
 it('preserves first engine rank and recognizes any actually saved group of that course',()=>{
  const rows=recommendationCourseViews([rec,{...rec,offeringId:'g2',score:70}],[group('g1'),group('g2')],['g2']);
  expect(rows).toHaveLength(1);expect(rows[0].recommendation).toBe(rec);expect(rows[0].selected).toBe(true);
  expect(rows[0].groups.map(g=>g.selected)).toEqual([false,true]);expect(filterRecommendationCourses(rows,'١٢٠','HIGH','selected')).toEqual(rows);
  expect(recommendationGroupAction(rows[0],rows[0].groups[0],false)).toBe('manage');expect(recommendationGroupAction(rows[0],rows[0].groups[1],false)).toBe('remove');
 });
 it('blocks stale, ambiguous, ineligible or locked actions and never auto-picks the representative group',()=>{
  const rows=recommendationCourseViews([rec],[group('g1'),group('g1','other'),{...group('g2'),canSelect:false},group('g3')],[]);
  expect(rows[0].groups.map(g=>recommendationGroupAction(rows[0],g,false))).toEqual(['blocked','blocked','add']);
  expect(recommendationGroupAction(rows[0],rows[0].groups[2],true)).toBe('blocked');
  const stale=recommendationCourseViews([rec],[group('g1')],['missing'])[0];expect(recommendationGroupAction(stale,stale.groups[0],false)).toBe('blocked');
  const duplicate=recommendationCourseViews([rec],[group('g1'),group('g2')],['g1','g2'])[0];expect(duplicate.groups.map(g=>recommendationGroupAction(duplicate,g,false))).toEqual(['manage','manage']);
 });
 it('renders comparison, saved course marker and unknown enrollment without modifying a plan',()=>{
  const toggle=vi.fn();
  const html=renderToStaticMarkup(<RecommendationsPanel courseFirst recommendations={[rec]} evaluations={[group('g1'),group('g2')]} selectedOfferingIds={['g2']} onToggleScheduleOffering={toggle} onOpenSchedule={()=>{}}/>);
  expect(html).toContain('data-selected="true"');expect(html.match(/data-recommendation-offering=/g)).toHaveLength(2);expect(html).toContain('data-group-action="manage"');expect(html).toContain('data-group-action="remove"');expect(html).toContain('تعداد ثبت‌نام نامشخص');expect(html).toContain('گذراندن این درس به تنهایی مجوز');expect(toggle).not.toHaveBeenCalled();
 });
});
