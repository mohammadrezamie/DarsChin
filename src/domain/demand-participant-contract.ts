import {DEMAND_PARTICIPANT_PAGE_SIZE,DEMAND_PARTICIPANT_EXPORT_MAX,normalizeParticipantSearch,participantTimestamp,type DemandParticipantPage,type DemandParticipantFilter} from './demand-participants';
type Context={surveyId:string;groupId?:string;page:number;includeAnswers?:boolean;exporting?:boolean;filter?:DemandParticipantFilter};
type PrivatePage=DemandParticipantPage&{surveyId?:string;groupId?:string;uniqueStudentCount?:number};
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const count=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const text=(value:unknown):value is string=>typeof value==='string';
const label=(value:unknown)=>value===undefined||text(value);
const nullableText=(value:unknown)=>value===null||text(value);
const option=(value:unknown)=>object(value)&&text(value.id)&&value.id.length>0&&text(value.label);
function uniqueOptions(value:unknown):value is {id:string;label:string}[]{return Array.isArray(value)&&value.every(option)&&new Set(value.map(x=>x.id)).size===value.length;}
const rowValid=(row:unknown,include:boolean)=>{
 if(!object(row)||!['studentName','studentNumber','cohortId','cohortLabel','updatedAt'].every(key=>text(row[key]))||
 !nullableText(row.declaredTrackId)||!nullableText(row.declaredTrackLabel)||!label(row.majorLabel)||!label(row.degreeLabel)||
 typeof row.anticipatedGraduation!=='string'||!['YES','NO','UNKNOWN'].includes(row.anticipatedGraduation)||
 !Array.isArray(row.courses)||!row.courses.every(c=>object(c)&&text(c.id)&&c.id.length>0&&text(c.name)&&text(c.code))||new Set(row.courses.map(c=>c.id)).size!==row.courses.length||
 (row.declaredTrackId===null)!==(row.declaredTrackLabel===null))return false;
 if(!include)return !Object.hasOwn(row,'questionAnswers')&&!Object.hasOwn(row,'questionAnswersUnavailable');
 if(row.questionAnswersUnavailable===true)return !Object.hasOwn(row,'questionAnswers');
 return !Object.hasOwn(row,'questionAnswersUnavailable')&&Array.isArray(row.questionAnswers)&&
 row.questionAnswers.every(q=>object(q)&&text(q.title)&&Array.isArray(q.values)&&q.values.every(text));
};
export function validPrivateParticipantReport(value:unknown,context:Context):value is PrivatePage{
 if(!Number.isSafeInteger(context.page)||context.page<1||!object(value)||!(context.groupId?value.groupId===context.groupId&&value.surveyId===undefined:value.surveyId===context.surveyId&&value.groupId===undefined)||
 value.page!==context.page||value.pageSize!==DEMAND_PARTICIPANT_PAGE_SIZE||!count(value.total)||!Array.isArray(value.rows))return false;
 const total=value.total;
 if(context.groupId&&(!count(value.uniqueStudentCount)||value.uniqueStudentCount>total||(total>0&&value.uniqueStudentCount===0)))return false;
 const expected=context.exporting?total:Math.max(0,Math.min(DEMAND_PARTICIPANT_PAGE_SIZE,total-(context.page-1)*DEMAND_PARTICIPANT_PAGE_SIZE));
 if((context.exporting&&total>DEMAND_PARTICIPANT_EXPORT_MAX)||value.rows.length!==expected||
 !value.rows.every(row=>rowValid(row,!!context.includeAnswers&&!context.exporting)))return false;
 if(!context.groupId&&value.uniqueStudentCount!==undefined)return false;
 if(!uniqueOptions(value.cohortIds)||!uniqueOptions(value.declaredTracks)||
 typeof value.hasUndeclared!=='boolean'||!Array.isArray(value.groups))return false;
 const filter=context.filter;
 const groupCounts=new Map<string,number>();
 let groupTotal=0;
 for(const group of value.groups){
  if(!object(group)||!text(group.cohortId)||!text(group.cohortLabel)||!nullableText(group.trackId)||!nullableText(group.trackLabel)||!count(group.count)||group.count===0)return false;
  if((group.trackId===null)!==(group.trackLabel===null))return false;
  const key=JSON.stringify([group.cohortId,group.trackId]);
  if(groupCounts.has(key)||!value.cohortIds.some(option=>option.id===group.cohortId)||
   (group.trackId!==null&&!value.declaredTracks.some(option=>option.id===group.trackId))||(group.trackId===null&&!value.hasUndeclared))return false;
  if((filter?.cohort&&group.cohortId!==filter.cohort)||(filter?.track&&group.trackId!==filter.track)||(filter?.trackState==='undeclared'&&group.trackId!==null))return false;
  groupCounts.set(key,group.count);groupTotal+=group.count;
 }
 if(groupTotal!==total)return false;
 const pageCounts=new Map<string,number>();
 const query=normalizeParticipantSearch(filter?.query||'');
 let previous:DemandParticipantPage['rows'][number]|undefined;
 for(const row of value.rows as DemandParticipantPage['rows']){
  const key=JSON.stringify([row.cohortId,row.declaredTrackId]);
  const seen=(pageCounts.get(key)??0)+1;pageCounts.set(key,seen);
  if((query&&!normalizeParticipantSearch(row.studentName).includes(query)&&!normalizeParticipantSearch(row.studentNumber).includes(query))||
   (previous&&filter?.sort==='courses-desc'&&previous.courses.length<row.courses.length)||
   (previous&&filter?.sort==='recent'&&participantTimestamp(previous.updatedAt)<participantTimestamp(row.updatedAt))||
   seen>(groupCounts.get(key)??0)||
   (filter?.course&&!row.courses.some(course=>course.id===filter.course))||
   (filter?.graduation&&row.anticipatedGraduation!==filter.graduation)||
   (filter?.responseState==='with-courses'&&!row.courses.length)||
   (filter?.responseState==='without-courses'&&row.courses.length>0))return false;
  previous=row;
 }
 return true;
}
