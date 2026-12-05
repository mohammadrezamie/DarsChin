import type {DemandSurvey} from '../types';

export type ComparisonReport={surveyId:string;participantCount:number;byCourse:{courseId:string;count:number;threshold:number}[]};
export function comparisonCandidates(current:DemandSurvey,surveys:readonly DemandSurvey[]):DemandSurvey[]{
  if(current.status==='DRAFT')return [];
  return surveys.filter(s=>s.id!==current.id&&s.status!=='DRAFT'&&
    s.universityId===current.universityId&&s.campusId===current.campusId&&
    s.degreeLevelId===current.degreeLevelId&&s.majorId===current.majorId);
}
const nonnegative=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
export function validComparisonReport(value:unknown,survey:DemandSurvey):value is ComparisonReport{
  if(!value||typeof value!=='object')return false;
  const r=value as ComparisonReport;
  if(r.surveyId!==survey.id||!nonnegative(r.participantCount)||!Array.isArray(r.byCourse))return false;
  const expected=new Set(survey.courseIds);
  if(expected.size!==survey.courseIds.length||r.byCourse.length!==expected.size)return false;
  return r.byCourse.every(row=>row&&expected.delete(row.courseId)&&nonnegative(row.count)&&
    row.count<=r.participantCount&&nonnegative(row.threshold)&&
    row.threshold===(survey.recommendedMinimumByCourse[row.courseId]||0))&&expected.size===0;
}
export function compareDemandReports(current:ComparisonReport,baseline:ComparisonReport){
  const a=new Map(current.byCourse.map(row=>[row.courseId,row]));
  const b=new Map(baseline.byCourse.map(row=>[row.courseId,row]));
  const share=(count:number|undefined,total:number)=>count===undefined||total===0?null:count/total*100;
  return [...new Set([...a.keys(),...b.keys()])].map(courseId=>{
    const currentCount=a.get(courseId)?.count??null,baselineCount=b.get(courseId)?.count??null;
    const currentShare=share(a.get(courseId)?.count,current.participantCount);
    const baselineShare=share(b.get(courseId)?.count,baseline.participantCount);
    return {courseId,currentCount,baselineCount,currentShare,baselineShare,
      differencePoints:currentShare===null||baselineShare===null?null:currentShare-baselineShare};
  }).sort((x,y)=>(y.currentCount??-1)-(x.currentCount??-1)||
    (y.baselineCount??-1)-(x.baselineCount??-1)||x.courseId.localeCompare(y.courseId));
}
