import {createHash,randomUUID} from 'node:crypto';
import type {Curriculum,DemandResponse,DemandSurvey,EntryYear,StudentAcademicProfile,User} from '../../src/types';
import {demandSurveyMatchesStudent,demandResponseMatchesBinding} from '../../src/domain/demand-cohort-charts';
import {validateDemandAnswers} from '../../src/domain/demand-form';

export type DemandSubmission=Pick<DemandResponse,'studentNumber'|'anticipatedGraduation'|'courseIds'|'answers'>;
type Rejected={status:'rejected';httpStatus:400|404|409;error:string};

/** Preserve the current live endpoint's inclusive response-window boundary. */
export function demandAcceptsResponse(survey:DemandSurvey,now=Date.now()){
  return survey.status==='OPEN'&&(!survey.startsAt||Date.parse(survey.startsAt)<=now)&&
    (!survey.endsAt||Date.parse(survey.endsAt)>=now);
}
export function checkDemandAudience(survey:DemandSurvey|undefined,profile:StudentAcademicProfile|undefined,
  charts:readonly Curriculum[],years:readonly EntryYear[],now=Date.now()):Rejected|null{
  if(!survey||!profile||!demandSurveyMatchesStudent(survey,profile,charts,years))
    return {status:'rejected',httpStatus:404,error:'نیازسنجی متناسب با پروندهٔ شما یافت نشد.'};
  if(!demandAcceptsResponse(survey,now))
    return {status:'rejected',httpStatus:409,error:'زمان پاسخ‌دهی این نیازسنجی پایان یافته است.'};
  return null;
}
export function prepareDemandResponse(survey:DemandSurvey,profile:StudentAcademicProfile,
  actor:Pick<User,'id'|'name'>,input:DemandSubmission,previous:DemandResponse|undefined,now=Date.now()):
  Rejected|{status:'ready';response:DemandResponse}{
  // Defensive checks for the typed storage boundary; HTTP still uses its
  // existing strict Zod schema before calling this function.
  if(profile.userId!==actor.id||!input||typeof input.studentNumber!=='string'||
    !/^[0-9۰-۹٠-٩]{6,20}$/.test(input.studentNumber.trim())||
    !['YES','NO','UNKNOWN'].includes(input.anticipatedGraduation)||
    !Array.isArray(input.courseIds)||input.courseIds.length>100||
    input.courseIds.some(id=>typeof id!=='string'||!id.trim()||id.length>120))
    return {status:'rejected',httpStatus:400,error:'شماره دانشجویی، وضعیت ترم آخر یا لیست دروس معتبر نیست.'};
  const parsedAnswers=validateDemandAnswers(survey.questions||[],input.answers);
  if(!parsedAnswers.ok)return {status:'rejected',httpStatus:400,error:parsedAnswers.error||'پاسخ پرسش‌ها معتبر نیست.'};
  if(new Set(input.courseIds).size!==input.courseIds.length||input.courseIds.some(id=>!survey.courseIds.includes(id)))
    return {status:'rejected',httpStatus:400,error:'فقط دروس تعریف‌شدهٔ همین نیازسنجی قابل درخواست‌اند.'};
  if(previous&&(previous.userId!==actor.id||previous.surveyId!==survey.id)||
    !demandResponseMatchesBinding(survey,profile,previous))
    return {status:'rejected',httpStatus:409,error:'پاسخ مربوط به ورودی یا چارت قبلی است و فقط قابل مشاهده است.'};
  const studentNumber=input.studentNumber.trim().replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const timestamp=new Date(now).toISOString();
  return {status:'ready',response:{
    id:previous?.id||'demand-response-'+randomUUID(),surveyId:survey.id,userId:actor.id,
    studentNumber,anticipatedGraduation:input.anticipatedGraduation,courseIds:[...input.courseIds],
    answers:structuredClone(parsedAnswers.answers),
    snapshot:{...(survey.curriculumId?{curriculumId:survey.curriculumId}:{}),
      studentName:actor.name,campusId:profile.campusId,majorId:profile.majorId,
      entryYearId:profile.entryYearId,isTrackSelected:profile.isTrackSelected,
      ...(profile.selectedTrackId!==undefined?{selectedTrackId:profile.selectedTrackId}:{})},
    submittedAt:previous?.submittedAt||timestamp,updatedAt:timestamp,writeVersion:randomUUID(),
  }};
}

/** Opaque precondition for one authenticated scope; not a credential.
 * Normalize JSON object key order so legacy rows survive JSONB round-trips. */
export function demandResponseVersion(userId:string,surveyId:string,response:DemandResponse|undefined){
  const canonical=(value:unknown):string=>{
    if(value===null||typeof value!=='object')return JSON.stringify(value);
    if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
    const obj=value as Record<string,unknown>;
    return '{'+Object.keys(obj).sort().map(key=>JSON.stringify(key)+':'+canonical(obj[key])).join(',')+'}';
  };
  return createHash('sha256').update(canonical([userId,surveyId,response?JSON.parse(JSON.stringify(response)):null])).digest('hex');
}
