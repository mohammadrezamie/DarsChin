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
export type RosterPage={surveyId:string;total:number;page:number;rows:{
  id:string;name:string;studentNumber:string;cohort:string;track:string|null;major:string;degree:string;
  updatedAt:string;graduation:DemandResponse['anticipatedGraduation'];courses:{id:string;name:string;code:string}[];
}[]};
