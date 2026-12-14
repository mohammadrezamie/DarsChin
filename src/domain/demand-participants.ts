import { validateDemandAnswers } from './demand-form';
import { reportableDemandResponses } from './demand-report-scope';
import type { DemandResponse, DemandSurvey } from '../types';

export const DEMAND_PARTICIPANT_SORTS=['name','courses-desc','recent'] as const;
export type DemandParticipantSort=typeof DEMAND_PARTICIPANT_SORTS[number];
export type DemandParticipantFilter = {
  sort?:DemandParticipantSort;
  cohort?: string;
  track?: string;
  trackState?: 'undeclared';
  page: number;
  query?: string;
  course?: string;
  graduation?: 'YES'|'NO'|'UNKNOWN';
  responseState?: 'with-courses'|'without-courses';
  includeAnswers?: boolean;
};

type CatalogLabels = {
  cohorts: ReadonlyMap<string, string>;
  majors?: ReadonlyMap<string,string>;
  degrees?: ReadonlyMap<string,string>;
  tracks: ReadonlyMap<string, string>;
  courses: ReadonlyMap<string, { code: string; name: string }>;
};

export const DEMAND_PARTICIPANT_PAGE_SIZE = 25;
export const DEMAND_PARTICIPANT_EXPORT_MAX=2000;
export const normalizeParticipantSearch=(value:string)=>value.normalize('NFKC').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/ي/g,'ی').replace(/ك/g,'ک').trim().toLowerCase();

const matchesResponseState=(survey:DemandSurvey,response:DemandResponse,state:DemandParticipantFilter['responseState'])=>{
  if(!state)return true;
  const hasCourses=response.courseIds.some(id=>survey.courseIds.includes(id));
  return state==='with-courses'?hasCourses:!hasCourses;
};

/** Calculate each ordering metric once per response, before pagination.
 * Invalid historical dates sort last; a repeated or foreign course is not demand. */
export function participantTimestamp(value:string){
 const time=Date.parse(value);return Number.isFinite(time)?time:Number.NEGATIVE_INFINITY;
}
function requestedOrder(sort:DemandParticipantSort|undefined){
 const permitted=new Map<DemandSurvey,Set<string>>();
 const counts=new Map<DemandSurvey,Map<DemandResponse,number>>();
 const times=new Map<DemandResponse,number>();
 const count=(r:DemandResponse,s:DemandSurvey)=>{
  let ids=permitted.get(s);if(!ids){ids=new Set(s.courseIds);permitted.set(s,ids);}
  let cache=counts.get(s);if(!cache){cache=new Map();counts.set(s,cache);}
  let n=cache.get(r);if(n===undefined){n=new Set(r.courseIds.filter(id=>ids!.has(id))).size;cache.set(r,n);}
  return n;
 };
 const timestamp=(r:DemandResponse)=>{let n=times.get(r);if(n===undefined){n=participantTimestamp(r.updatedAt);times.set(r,n);}return n;};
 return (a:DemandResponse,as:DemandSurvey,b:DemandResponse,bs:DemandSurvey)=>{
  if(sort==='courses-desc')return count(b,bs)-count(a,as);
  if(sort==='recent'){const left=timestamp(a),right=timestamp(b);return left===right?0:left>right?-1:1;}
  return 0;
 };
}

function academicScope(survey:DemandSurvey,catalog:CatalogLabels):{majorLabel?:string;degreeLabel?:string}{
  return {majorLabel:catalog.majors?.get(survey.majorId),degreeLabel:catalog.degrees?.get(survey.degreeLevelId)};
}

function privateAnswers(survey:DemandSurvey,response:DemandResponse,include:boolean|undefined,allRows:boolean):{questionAnswers?:{title:string;values:string[]}[];questionAnswersUnavailable?:boolean}{
  if(!include||allRows)return {};
  const questions=survey.questions||[];
  const parsed=validateDemandAnswers(questions,response.answers);
  if(!parsed.ok)return {questionAnswersUnavailable:true};
  return {questionAnswers:questions.flatMap(q=>{
    const value=Object.prototype.hasOwnProperty.call(parsed.answers,q.id)?parsed.answers[q.id]:undefined;
    return value===undefined?[]:[{title:q.title,values:Array.isArray(value)?[...value]:[value]}];
  })};
}

export function demandParticipants(
  survey: DemandSurvey, responses: readonly DemandResponse[], catalog: CatalogLabels, filter: DemandParticipantFilter, allRows=false,
) {
  const trackOf = (r: DemandResponse) => r.snapshot.isTrackSelected && r.snapshot.selectedTrackId
    ? r.snapshot.selectedTrackId : null;
  const scoped = reportableDemandResponses(survey, responses);
  const unique=new Map<string,DemandResponse>();
  for(const r of scoped){const old=unique.get(r.userId);if(!old||r.updatedAt>old.updatedAt||(r.updatedAt===old.updatedAt&&r.id>old.id))unique.set(r.userId,r);}
  const eligible=[...unique.values()];
  const collator = new Intl.Collator('fa', { numeric: true });
  const sortText = (a: string, b: string) => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
  const options = (ids: Iterable<string>, names: ReadonlyMap<string, string>) =>
    [...new Set(ids)].map(id => ({ id, label: names.get(id) ?? id })).sort((a,b) => sortText(a.label,b.label) || sortText(a.id,b.id));
  const cohortIds = options(eligible.map(r => r.snapshot.entryYearId), catalog.cohorts);
  const withinCohort = eligible.filter(r => !filter.cohort || r.snapshot.entryYearId === filter.cohort);
  const declaredTracks = options(withinCohort.flatMap(r => {
    const id = trackOf(r);
    return id ? [id] : [];
  }), catalog.tracks);
  const search=normalizeParticipantSearch(filter.query||'');
  const order=requestedOrder(filter.sort);
  const relevant = withinCohort.filter(r =>
    (filter.track ? trackOf(r) === filter.track : filter.trackState !== 'undeclared' || trackOf(r) === null) &&
    (!filter.course || (survey.courseIds.includes(filter.course)&&r.courseIds.includes(filter.course))) &&
    (!filter.graduation||r.anticipatedGraduation===filter.graduation) &&
    matchesResponseState(survey,r,filter.responseState) &&
    (!search||normalizeParticipantSearch(r.snapshot.studentName).includes(search)||normalizeParticipantSearch(r.studentNumber).includes(search)),
  ).sort((a,b) => order(a,survey,b,survey)||sortText(a.snapshot.studentName,b.snapshot.studentName) ||
    sortText(a.studentNumber,b.studentNumber) || sortText(a.id,b.id));
  const permittedCourses = new Set(survey.courseIds);
  const groups=new Map<string,{cohortId:string;cohortLabel:string;trackId:string|null;trackLabel:string|null;count:number}>();
  for(const r of relevant){
    const cohortId=r.snapshot.entryYearId,trackId=trackOf(r),key=JSON.stringify([cohortId,trackId]);
    const old=groups.get(key);
    if(old)old.count++;
    else groups.set(key,{cohortId,cohortLabel:catalog.cohorts.get(cohortId)||cohortId,trackId,trackLabel:trackId?(catalog.tracks.get(trackId)||trackId):null,count:1});
  }
  const offset = (filter.page - 1) * DEMAND_PARTICIPANT_PAGE_SIZE;
  const rows = (allRows?relevant.slice(0,DEMAND_PARTICIPANT_EXPORT_MAX+1):relevant.slice(offset,offset+DEMAND_PARTICIPANT_PAGE_SIZE)).map(r => {
    const declaredTrackId = trackOf(r);
    return {
      ...academicScope(survey,catalog),
      ...privateAnswers(survey,r,filter.includeAnswers,allRows),
      studentName: r.snapshot.studentName,
      studentNumber: r.studentNumber,
      cohortId: r.snapshot.entryYearId,
      cohortLabel: catalog.cohorts.get(r.snapshot.entryYearId) ?? r.snapshot.entryYearId,
      declaredTrackId,
      declaredTrackLabel: declaredTrackId ? catalog.tracks.get(declaredTrackId) ?? declaredTrackId : null,
      anticipatedGraduation: r.anticipatedGraduation,
      updatedAt: r.updatedAt,
      courses: [...new Set(r.courseIds)].filter(id => permittedCourses.has(id)).map(id => {
        const course = catalog.courses.get(id);
        return { id, code: course?.code || id, name: course?.name ?? id };
      }),
    };
  });
  return { rows, total: relevant.length, page: filter.page, pageSize: DEMAND_PARTICIPANT_PAGE_SIZE,
    groups:[...groups.values()].sort((a,b)=>sortText(a.cohortLabel,b.cohortLabel)||sortText(a.trackLabel||'',b.trackLabel||'')),
    cohortIds, declaredTracks, hasUndeclared: withinCohort.some(r => trackOf(r) === null) };
}

export type DemandParticipantPage = ReturnType<typeof demandParticipants>;


export function demandGroupParticipants(
  surveys: readonly DemandSurvey[], responses: readonly DemandResponse[], catalog: CatalogLabels, filter: DemandParticipantFilter, allRows=false,
) {
  const trackOf=(r:DemandResponse)=>r.snapshot.isTrackSelected&&r.snapshot.selectedTrackId?r.snapshot.selectedTrackId:null;
  const eligible:{survey:DemandSurvey;response:DemandResponse}[]=[];
  for(const survey of surveys){
    const unique=new Map<string,DemandResponse>();
    for(const response of reportableDemandResponses(survey,responses)){
      const old=unique.get(response.userId);
      if(!old||response.updatedAt>old.updatedAt||(response.updatedAt===old.updatedAt&&response.id>old.id))unique.set(response.userId,response);
    }
    for(const response of unique.values())eligible.push({survey,response});
  }
  const collator=new Intl.Collator('fa',{numeric:true});
  const sortText=(a:string,b:string)=>collator.compare(a,b)||(a<b?-1:a>b?1:0);
  const options=(ids:Iterable<string>,names:ReadonlyMap<string,string>)=>
    [...new Set(ids)].map(id=>({id,label:names.get(id)??id})).sort((a,b)=>sortText(a.label,b.label)||sortText(a.id,b.id));
  const cohortIds=options(surveys.flatMap(s=>s.entryYearIds),catalog.cohorts);
  const withinCohort=eligible.filter(x=>!filter.cohort||x.response.snapshot.entryYearId===filter.cohort);
  const declaredTracks=options(withinCohort.flatMap(x=>{const id=trackOf(x.response);return id?[id]:[];}),catalog.tracks);
  const search=normalizeParticipantSearch(filter.query||'');
  const order=requestedOrder(filter.sort);
  const relevant=withinCohort.filter(({survey,response})=>
    (filter.track?trackOf(response)===filter.track:filter.trackState!=='undeclared'||trackOf(response)===null)&&
    (!filter.course||(survey.courseIds.includes(filter.course)&&response.courseIds.includes(filter.course)))&&
    (!filter.graduation||response.anticipatedGraduation===filter.graduation)&&
    matchesResponseState(survey,response,filter.responseState)&&
    (!search||normalizeParticipantSearch(response.snapshot.studentName).includes(search)||normalizeParticipantSearch(response.studentNumber).includes(search))
  ).sort((a,b)=>order(a.response,a.survey,b.response,b.survey)||sortText(a.response.snapshot.studentName,b.response.snapshot.studentName)||
    sortText(a.response.studentNumber,b.response.studentNumber)||sortText(a.survey.title,b.survey.title)||sortText(a.survey.id,b.survey.id)||sortText(a.response.id,b.response.id));
  const groups=new Map<string,{cohortId:string;cohortLabel:string;trackId:string|null;trackLabel:string|null;count:number}>();
  for(const {response} of relevant){
    const cohortId=response.snapshot.entryYearId,trackId=trackOf(response),key=JSON.stringify([cohortId,trackId]),old=groups.get(key);
    if(old)old.count++;
    else groups.set(key,{cohortId,cohortLabel:catalog.cohorts.get(cohortId)||cohortId,trackId,
      trackLabel:trackId?(catalog.tracks.get(trackId)||trackId):null,count:1});
  }
  const offset=(filter.page-1)*DEMAND_PARTICIPANT_PAGE_SIZE;
  const rows=(allRows?relevant.slice(0,DEMAND_PARTICIPANT_EXPORT_MAX+1):relevant.slice(offset,offset+DEMAND_PARTICIPANT_PAGE_SIZE))
    .map(({survey,response})=>{
      const declaredTrackId=trackOf(response),permitted=new Set(survey.courseIds);
      return {...academicScope(survey,catalog),...privateAnswers(survey,response,filter.includeAnswers,allRows),studentName:response.snapshot.studentName,studentNumber:response.studentNumber,
        cohortId:response.snapshot.entryYearId,cohortLabel:catalog.cohorts.get(response.snapshot.entryYearId)??response.snapshot.entryYearId,
        declaredTrackId,declaredTrackLabel:declaredTrackId?catalog.tracks.get(declaredTrackId)??declaredTrackId:null,
        anticipatedGraduation:response.anticipatedGraduation,updatedAt:response.updatedAt,
        courses:[...new Set(response.courseIds)].filter(id=>permitted.has(id)).map(id=>{
          const course=catalog.courses.get(id);return {id,code:course?.code||id,name:course?.name??id};
        })};
    });
  return {rows,total:relevant.length,uniqueStudentCount:new Set(relevant.map(({response})=>response.userId)).size,page:filter.page,pageSize:DEMAND_PARTICIPANT_PAGE_SIZE,
    groups:[...groups.values()].sort((a,b)=>sortText(a.cohortLabel,b.cohortLabel)||sortText(a.trackLabel||'',b.trackLabel||'')),
    cohortIds,declaredTracks,hasUndeclared:withinCohort.some(x=>trackOf(x.response)===null)};
}



export function participantExportRows(rows:DemandParticipantPage['rows'],courseId?:string){
  return rows.flatMap(r=>{
    const courses=courseId?r.courses.filter(c=>c.id===courseId):r.courses;
    return (courses.length?courses:[null]).map(c=>[
      r.studentName,r.studentNumber,r.cohortLabel,r.declaredTrackLabel||'بدون گرایش رسمی',
      r.anticipatedGraduation==='YES'?'بله':r.anticipatedGraduation==='NO'?'خیر':'نامشخص',
      c?.name||'بدون درس درخواستی',c?.code||'',r.updatedAt,r.majorLabel||'نامشخص',r.degreeLabel||'نامشخص',
    ]);
  });
}
export const participantExportHeader=['نام دانشجو','شماره دانشجویی','ورودی','گرایش رسمی','ترم آخر (خوداظهاری)','نام درس','کد درس','آخرین ویرایش','رشته','مقطع'];
export function participantCsv(rows:DemandParticipantPage['rows'],courseId?:string){
  const cell=(value:string)=>{const t=value.replace(/[\r\n\t\u2028\u2029]/g,' ');return '"'+(/^[\s\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\ufeff]*[=+\-@]/.test(t)?"'"+t:t).replace(/"/g,'""')+'"';};
  return '\uFEFF'+[participantExportHeader,...participantExportRows(rows,courseId)].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
}
