import {DEMAND_PARTICIPANT_PAGE_SIZE,DEMAND_PARTICIPANT_EXPORT_MAX,type DemandParticipantPage} from './demand-participants';
type Context={surveyId:string;groupId?:string;page:number;includeAnswers?:boolean;exporting?:boolean};
type PrivatePage=DemandParticipantPage&{surveyId?:string;groupId?:string;uniqueStudentCount?:number};
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const count=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const text=(value:unknown):value is string=>typeof value==='string';
const label=(value:unknown)=>value===undefined||text(value);
const nullableText=(value:unknown)=>value===null||text(value);
const option=(value:unknown)=>object(value)&&text(value.id)&&text(value.label);
const rowValid=(row:unknown,include:boolean)=>{
 if(!object(row)||!['studentName','studentNumber','cohortId','cohortLabel','updatedAt'].every(key=>text(row[key]))||
 !nullableText(row.declaredTrackId)||!nullableText(row.declaredTrackLabel)||!label(row.majorLabel)||!label(row.degreeLabel)||
 !['YES','NO','UNKNOWN'].includes(String(row.anticipatedGraduation))||
 !Array.isArray(row.courses)||!row.courses.every(c=>object(c)&&text(c.id)&&text(c.name)&&text(c.code)))return false;
 if(!include)return !Object.hasOwn(row,'questionAnswers')&&!Object.hasOwn(row,'questionAnswersUnavailable');
 if(row.questionAnswersUnavailable===true)return !Object.hasOwn(row,'questionAnswers');
 return !Object.hasOwn(row,'questionAnswersUnavailable')&&Array.isArray(row.questionAnswers)&&
 row.questionAnswers.every(q=>object(q)&&text(q.title)&&Array.isArray(q.values)&&q.values.every(text));
};
export function validPrivateParticipantReport(value:unknown,context:Context):value is PrivatePage{
 if(!object(value)||!(context.groupId?value.groupId===context.groupId&&value.surveyId===undefined:value.surveyId===context.surveyId&&value.groupId===undefined)||
 value.page!==context.page||value.pageSize!==DEMAND_PARTICIPANT_PAGE_SIZE||!count(value.total)||!Array.isArray(value.rows))return false;
 const total=value.total;
 if(context.groupId&&(!count(value.uniqueStudentCount)||value.uniqueStudentCount>total||(total>0&&value.uniqueStudentCount===0)))return false;
 const expected=context.exporting?total:Math.max(0,Math.min(DEMAND_PARTICIPANT_PAGE_SIZE,total-(context.page-1)*DEMAND_PARTICIPANT_PAGE_SIZE));
 if((context.exporting&&total>DEMAND_PARTICIPANT_EXPORT_MAX)||value.rows.length!==expected||
 !value.rows.every(row=>rowValid(row,!!context.includeAnswers&&!context.exporting)))return false;
 if(!Array.isArray(value.cohortIds)||!value.cohortIds.every(option)||!Array.isArray(value.declaredTracks)||!value.declaredTracks.every(option)||
 typeof value.hasUndeclared!=='boolean'||!Array.isArray(value.groups))return false;
 let groupTotal=0;
 for(const group of value.groups){
  if(!object(group)||!text(group.cohortId)||!text(group.cohortLabel)||!nullableText(group.trackId)||!nullableText(group.trackLabel)||!count(group.count)||group.count===0)return false;
  groupTotal+=group.count;
 }
 return groupTotal===total;
}
