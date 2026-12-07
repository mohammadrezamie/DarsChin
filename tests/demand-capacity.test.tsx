import React from 'react';
import {describe,expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {scenarioInteger,demandCapacityScenario} from '../src/domain/demand-capacity';
import {DemandCapacityPlanner,emptyCapacityScenario} from '../src/components/DemandCapacityPlanner';
import type {DemandSurvey} from '../src/types';
const survey:DemandSurvey={id:'s',title:'Synthetic demand',description:'',targetTermId:'t',
 universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',entryYearIds:['y'],trackIds:[],
 courseIds:['a','b','c'],recommendedMinimumByCourse:{a:60,b:30,c:0},status:'CLOSED',
 createdBy:'manager',createdAt:'2026-01-01',updatedAt:'2026-01-01'};
const report={surveyId:'s',participantCount:100,byCourse:[
 {courseId:'a',count:81,threshold:60},{courseId:'b',count:9,threshold:30},{courseId:'c',count:0,threshold:0}]};
describe('explicit course capacity scenarios',()=>{
 it('accepts localized integers and rejects blanks fractions and out-of-range values',()=>{
  expect(scenarioInteger('۳۰',1,1000)).toBe(30);expect(scenarioInteger('٨٠',0,100)).toBe(80);
  for(const raw of ['', ' ', '1.5','-1','1e2','1001','Infinity'])expect(scenarioInteger(raw,1,1000)).toBeNull();
  expect(scenarioInteger('۰',0,100)).toBe(0);
 });
 it('rounds demand and groups upward and reports spare seats without merging people',()=>{
  const result=demandCapacityScenario(report,30,80)!;
  expect(result.rows[0]).toMatchObject({courseId:'a',expected:65,groups:3,seats:90,spare:25,thresholdMet:true});
  expect(result.rows[1]).toMatchObject({courseId:'b',expected:8,groups:1,seats:30,spare:22,thresholdMet:false});
  expect(result.rows[2]).toMatchObject({courseId:'c',expected:0,groups:0,seats:0,spare:0,thresholdMet:null});
  expect(result.totals).toEqual({expected:73,groups:4,seats:120,spare:47});
 });
 it('keeps exact whole-seat boundaries despite floating point representation',()=>{
  expect(demandCapacityScenario({...report,byCourse:[{courseId:'a',count:100,threshold:0}]},7,7)?.rows[0]).toMatchObject({expected:7,groups:1,spare:0});
  expect(demandCapacityScenario({...report,byCourse:[{courseId:'a',count:50,threshold:0}]},7,14)?.rows[0].expected).toBe(7);
 });
 it('produces zero groups at zero uptake and does not change observed threshold',()=>{
  const result=demandCapacityScenario(report,30,0)!;
  expect(result.totals).toEqual({expected:0,groups:0,seats:0,spare:0});
  expect(result.rows[0].thresholdMet).toBe(true);
 });
 it('rejects invalid assumptions or inconsistent aggregate rows',()=>{
  for(const [capacity,uptake] of [[0,80],[30,101],[30,1.5],[1001,90]])expect(demandCapacityScenario(report,capacity,uptake)).toBeNull();
  expect(demandCapacityScenario({...report,byCourse:[report.byCourse[0],report.byCourse[0]]},30,80)).toBeNull();
  expect(demandCapacityScenario({...report,byCourse:[{...report.byCourse[0],count:101}]},30,80)).toBeNull();
 });
 it('uses individual course capacity instead of the default only for the selected course',()=>{
  const result=demandCapacityScenario(report,30,80,new Map([['a',20],['c',12]]))!;
  expect(result.rows[0]).toMatchObject({courseId:'a',groupCapacity:20,expected:65,groups:4,seats:80,spare:15});
  expect(result.rows[1]).toMatchObject({courseId:'b',groupCapacity:30,expected:8,groups:1,seats:30,spare:22});
  expect(result.rows[2]).toMatchObject({courseId:'c',groupCapacity:12,groups:0,seats:0});
  expect(result.totals).toEqual({expected:73,groups:5,seats:110,spare:37});
  expect(demandCapacityScenario(report,30,80)?.rows[0].groupCapacity).toBe(30);
 });
 it('rejects unknown, fractional, zero and excessive override capacities without a partial plan',()=>{
  for(const overrides of [new Map([['unknown',20]]),new Map([['a',0]]),new Map([['a',1.5]]),new Map([['a',1001]])]){
   expect(demandCapacityScenario(report,30,80,overrides)).toBeNull();
  }
 });
 it('starts without invented assumptions, clearly warns, and excludes drafts',()=>{
  const render=(s:DemandSurvey)=>renderToStaticMarkup(<DemandCapacityPlanner survey={s} report={report} courseName={id=>id} inputs={emptyCapacityScenario} updateInputs={()=>{}}/>);
  const html=render(survey);expect(html).toContain('ظرفیت هر گروه');expect(html).toContain('پیش‌بینی قطعی ثبت‌نام');expect(html).not.toContain('<table');
  expect(render({...survey,status:'DRAFT'})).toBe('');
 });
});
