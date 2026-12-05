import type {DemandResponse,DemandSurvey} from '../types';

export type RosterFilter={query?:string;cohort?:string;track?:string;course?:string;graduation?:'YES'|'NO'|'UNKNOWN';page?:number};
export const ROSTER_PAGE_SIZE=25;
export const officialTrack=(r:DemandResponse)=>r.snapshot.isTrackSelected&&r.snapshot.selectedTrackId?r.snapshot.selectedTrackId:null;
export const normalizeRosterSearch=(s:string)=>s.normalize('NFKC').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/ي/g,'ی').replace(/ك/g,'ک').trim().toLowerCase();

export function filterRoster(s:DemandSurvey,responses:readonly DemandResponse[],f:RosterFilter){
  const unique=new Map<string,DemandResponse>();
  for(const r of responses){
    if(r.surveyId!==s.id||r.snapshot.campusId!==s.campusId||r.snapshot.majorId!==s.majorId||
      (s.entryYearIds.length&&!s.entryYearIds.includes(r.snapshot.entryYearId))||
      (s.trackIds.length&&!s.trackIds.includes(officialTrack(r)||'')))continue;
    const old=unique.get(r.userId);
    if(!old||r.updatedAt>old.updatedAt||(r.updatedAt===old.updatedAt&&r.id>old.id))unique.set(r.userId,r);
  }
  const q=normalizeRosterSearch(f.query||'');
  return [...unique.values()].filter(r=>
    (!f.cohort||r.snapshot.entryYearId===f.cohort)&&
    (!f.track||(f.track==='__unassigned__'?officialTrack(r)===null:officialTrack(r)===f.track))&&
    (!f.course||(s.courseIds.includes(f.course)&&r.courseIds.includes(f.course)))&&
    (!f.graduation||r.anticipatedGraduation===f.graduation)&&
    (!q||normalizeRosterSearch(r.snapshot.studentName).includes(q)||normalizeRosterSearch(r.studentNumber).includes(q)))
    .sort((a,b)=>a.snapshot.studentName.localeCompare(b.snapshot.studentName,'fa')||a.studentNumber.localeCompare(b.studentNumber)||a.id.localeCompare(b.id));
}
export type RosterGroup={cohortId:string;cohort:string;trackId:string|null;track:string|null;count:number};
export type RosterPage={surveyId:string;total:number;page:number;groups:RosterGroup[];rows:{
  id:string;name:string;studentNumber:string;cohort:string;track:string|null;major:string;degree:string;
  updatedAt:string;graduation:DemandResponse['anticipatedGraduation'];courses:{id:string;name:string;code:string}[];
}[]};

export type RosterLabels={courses:Map<string,{name:string;code:string}>;years:Map<string,string>;tracks:Map<string,string>;major:string;degree:string};

export function rosterRows(s:DemandSurvey,matches:readonly DemandResponse[],labels:RosterLabels):RosterPage['rows']{
  return matches.map(r=>{
    const track=officialTrack(r);
    return {id:r.id,name:r.snapshot.studentName,studentNumber:r.studentNumber,
      cohort:labels.years.get(r.snapshot.entryYearId)||r.snapshot.entryYearId,
      track:track?(labels.tracks.get(track)||track):null,major:labels.major,degree:labels.degree,
      updatedAt:r.updatedAt,graduation:r.anticipatedGraduation,
      courses:[...new Set(r.courseIds.filter(id=>s.courseIds.includes(id)))].map(id=>({
        id,name:labels.courses.get(id)?.name||id,code:labels.courses.get(id)?.code||id,
      }))};
  });
}
export function rosterPage(s:DemandSurvey,matches:readonly DemandResponse[],requestedPage:number,labels:RosterLabels):RosterPage{
  const groups=new Map<string,RosterGroup>();
  for(const r of matches){
    const cohortId=r.snapshot.entryYearId,trackId=officialTrack(r),key=JSON.stringify([cohortId,trackId]);
    const old=groups.get(key);
    if(old)old.count++;
    else groups.set(key,{cohortId,cohort:labels.years.get(cohortId)||cohortId,trackId,
      track:trackId?(labels.tracks.get(trackId)||trackId):null,count:1});
  }
  const page=Math.min(requestedPage,Math.max(1,Math.ceil(matches.length/ROSTER_PAGE_SIZE)));
  return {surveyId:s.id,total:matches.length,page,groups:[...groups.values()].sort((a,b)=>
    a.cohort.localeCompare(b.cohort,'fa',{numeric:true})||(a.track||'').localeCompare(b.track||'','fa')),
    rows:rosterRows(s,matches.slice((page-1)*ROSTER_PAGE_SIZE,page*ROSTER_PAGE_SIZE),labels)};
}

/** Literal CSV values: prevent new records and spreadsheet formula execution. */
function rosterCell(value:string|number){
  const text=String(value).replace(/[\r\n\t\u2028\u2029]/g,' ');
  const safe=/^[\s\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\ufeff]*[=+\-@]/.test(text)?"'"+text:text;
  return '"'+safe.replace(/"/g,'""')+'"';
}
export function rosterCsv(rows:readonly RosterPage['rows'][number][],courseFilter?:string){
  const result=[['نام','شماره دانشجویی','ورودی','گرایش رسمی','رشته','مقطع','ترم آخر (خوداظهاری)','نام درس','کد درس','آخرین ویرایش'].map(rosterCell).join(',')];
  for(const r of rows){
    const courses=courseFilter?r.courses.filter(c=>c.id===courseFilter):r.courses;
    for(const c of courses.length?courses:[null]){
      result.push([r.name,r.studentNumber,r.cohort,r.track||'انتخاب نشده / نامشخص',r.major,r.degree,
        r.graduation==='YES'?'بله':r.graduation==='NO'?'خیر':'نامشخص',c?.name||'بدون درس درخواستی',c?.code||'',r.updatedAt].map(rosterCell).join(','));
    }
  }
  return '\uFEFF'+result.join('\r\n')+'\r\n';
}
