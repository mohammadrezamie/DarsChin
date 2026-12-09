import type {DemandSurvey} from '../types';
import type {DemandParticipationStats} from './course-demand';
import type {DemandDependencyReport} from './demand-dependency';
import {validComparisonReport,type ComparisonReport} from './demand-comparison';

type CourseRow=ComparisonReport['byCourse'][number]&{
  meetsSuggestedThreshold:boolean;
  selfReportedFinalSemester:number;
};
type QuestionRow={
  id:string;title:string;kind:string;visibleCount?:number;answeredCount:number;
  options:{label:string;count:number}[];textAnswersPrivate:boolean;
};
export type CurrentDemandReport=Omit<ComparisonReport,'byCourse'>&{
  byCourse:CourseRow[];
  byQuestion?:QuestionRow[];
  participation?:DemandParticipationStats;
  dependency?:DemandDependencyReport;
};

const count=(value:unknown):value is number=>
  typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const record=(value:unknown):value is Record<string,unknown>=>
  value!==null&&typeof value==='object'&&!Array.isArray(value);
const ids=(value:unknown):value is string[]=>
  Array.isArray(value)&&value.every(id=>typeof id==='string');

function validParticipation(value:unknown,report:ComparisonReport):boolean{
  if(!record(value))return false;
  const {withCourseRequests,withoutCourseRequests,totalCourseRequests,
    graduationYes,graduationNo,graduationUnknown}=value;
  return count(withCourseRequests)&&count(withoutCourseRequests)&&count(totalCourseRequests)&&
    count(graduationYes)&&count(graduationNo)&&count(graduationUnknown)&&
    withCourseRequests+withoutCourseRequests===report.participantCount&&
    graduationYes+graduationNo+graduationUnknown===report.participantCount&&
    totalCourseRequests===report.byCourse.reduce((sum,row)=>sum+row.count,0);
}

function validQuestions(value:unknown,survey:DemandSurvey,participants:number):boolean{
  if(!Array.isArray(value))return false;
  const questions=new Map((survey.questions??[]).map(question=>[question.id,question]));
  return value.length===questions.size&&value.every(row=>{
    if(!record(row)||typeof row.id!=='string')return false;
    const question=questions.get(row.id);
    if(!question||row.title!==question.title||row.kind!==question.kind)return false;
    questions.delete(row.id);
    const {answeredCount,visibleCount,options,textAnswersPrivate}=row;
    const privateText=question.kind==='short_text'||question.kind==='long_text';
    return textAnswersPrivate===privateText&&count(answeredCount)&&answeredCount<=participants&&
      (visibleCount===undefined||(count(visibleCount)&&visibleCount<=participants&&answeredCount<=visibleCount))&&
      Array.isArray(options)&&(!privateText||options.length===0)&&options.every(option=>
        record(option)&&typeof option.label==='string'&&count(option.count)&&option.count<=answeredCount);
  });
}

function validDependencies(value:unknown):boolean{
  if(!record(value))return false;
  if(value.status==='unavailable')return ['chart','scope','rules'].some(reason=>reason===value.reason);
  return value.status==='ready'&&typeof value.curriculumId==='string'&&typeof value.version==='string'&&
    (value.trackId===null||typeof value.trackId==='string')&&typeof value.hasChoices==='boolean'&&
    ids(value.unavailableCourseIds)&&Array.isArray(value.rows)&&value.rows.every(row=>
      record(row)&&typeof row.courseId==='string'&&ids(row.downstreamIds)&&count(row.directDependents)&&
      count(row.downstreamCount)&&count(row.longestChain));
}

/** Accept only a report for the selected form before any manager section uses it. */
export function validCurrentDemandReport(value:unknown,survey:DemandSurvey):value is CurrentDemandReport{
  if(!record(value))return false;
  const {participation,byQuestion,dependency}=value;
  if(!validComparisonReport(value,survey))return false;
  return value.byCourse.every(course=>{
    const row=course as Partial<CourseRow>;
    return row.meetsSuggestedThreshold===(course.threshold>0&&course.count>=course.threshold)&&
      count(row.selfReportedFinalSemester)&&row.selfReportedFinalSemester<=course.count;
  })&&(participation===undefined||validParticipation(participation,value))&&
    (byQuestion===undefined||validQuestions(byQuestion,survey,value.participantCount))&&
    (dependency===undefined||validDependencies(dependency));
}
