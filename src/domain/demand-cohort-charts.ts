import type { Course, Curriculum, DemandResponse, DemandSurvey, EntryYear, StudentAcademicProfile } from '../types';
import { demandChartCourseIds, uniqueActiveDemandCourses, type DemandAssignment } from './demand-catalog';
import { surveyAppliesToProfile } from './course-demand';
import { studentCurriculumCandidates } from './student-curriculum';

export type DemandCohortBinding = { entryYearId: string; curriculumId: string };
type Scope = Pick<Curriculum, 'universityId' | 'campusId' | 'degreeLevelId' | 'majorId'>;
type Chart = Scope & Pick<Curriculum, 'id' | 'entryYearId' | 'status'>;

type Result<T> =
  | { ok: true; chartsByCohort: ReadonlyMap<string, T> }
  | { ok: false; reason: 'ambiguous-binding' | 'chart-unavailable' | 'cohort-unavailable' };

/** Resolve explicit chart identities, not inferred course or cohort eligibility. */
export function resolveDemandCohortCharts<T extends Chart>(
  scope: Scope, bindings: readonly DemandCohortBinding[], curricula: readonly T[],
  years: readonly Pick<EntryYear, 'id' | 'active'>[], requireActiveChart: boolean,
): Result<T> {
  const resolved = new Map<string,T>();
  const chartIds = new Set<string>();
  if(!bindings.length)return {ok:false,reason:'ambiguous-binding'};
  for(const binding of bindings){
    if(resolved.has(binding.entryYearId)||chartIds.has(binding.curriculumId))
      return {ok:false,reason:'ambiguous-binding'};
    const charts=curricula.filter(chart=>chart.id===binding.curriculumId);
    if(charts.length!==1)return {ok:false,reason:'chart-unavailable'};
    const chart=charts[0];
    if(chart.universityId!==scope.universityId||chart.campusId!==scope.campusId||
       chart.degreeLevelId!==scope.degreeLevelId||chart.majorId!==scope.majorId||
       (chart.status!=='active'&&(requireActiveChart||chart.status!=='draft')))
      return {ok:false,reason:'chart-unavailable'};
    const matchingYears=years.filter(year=>year.id===binding.entryYearId);
    if(chart.entryYearId!==binding.entryYearId||matchingYears.length!==1||matchingYears[0].active!==true)
      return {ok:false,reason:'cohort-unavailable'};
    chartIds.add(chart.id);
    resolved.set(binding.entryYearId,chart);
  }
  return {ok:true,chartsByCohort:resolved};
}

/**
 * Resolve the live single-cohort audience without guessing a chart or widening
 * a malformed stored binding. An explicit historical chart pin remains valid.
 * Ownership of an existing response is checked separately by the caller.
 */
export function demandSurveyMatchesStudent(
  survey: DemandSurvey, profile: StudentAcademicProfile, charts: readonly Curriculum[],
  years: readonly Pick<EntryYear,'id'|'active'>[],
): boolean {
  if(!surveyAppliesToProfile(survey,profile))return false;
  if(!survey.curriculumId)return true;
  if(survey.entryYearIds.length!==1||survey.entryYearIds[0]!==profile.entryYearId)return false;
  const cohort=years.filter(year=>year.id===profile.entryYearId);
  if(cohort.length!==1||cohort[0].active!==true)return false;
  if(charts.filter(chart=>chart.id===survey.curriculumId).length!==1)return false;
  const candidates=studentCurriculumCandidates(profile,charts);
  return candidates.length===1&&candidates[0].id===survey.curriculumId;
}

/** A revision may not move an existing response into a different cohort or chart. */
export function demandResponseMatchesBinding(
  survey: Pick<DemandSurvey,'curriculumId'>,
  profile: Pick<StudentAcademicProfile,'campusId'|'majorId'|'entryYearId'>,
  response: Pick<DemandResponse,'snapshot'>|undefined,
): boolean {
  if(!response)return true;
  const stored=response.snapshot;
  return stored.campusId===profile.campusId&&stored.majorId===profile.majorId&&
    stored.entryYearId===profile.entryYearId&&
    (stored.curriculumId===undefined||stored.curriculumId===survey.curriculumId);
}

type CohortChoices = {
  entryYearId: string;
  courseIds: readonly string[];
  recommendedMinimumByCourse: Readonly<Record<string, number>>;
  trackIds?: readonly string[];
};

/** Freeze the offered catalog separately for each validated cohort binding. */
export function demandChoicesMatchCohortCharts(
  chartsByCohort: ReadonlyMap<string, Pick<Chart, 'id'>>,
  offers: readonly CohortChoices[],
  assignments: readonly (DemandAssignment & {curriculumId:string})[],
  courses: readonly Pick<Course, 'id' | 'active'>[],
  trackIds: readonly string[],
  availableTrackIds: ReadonlySet<string>,
): boolean {
  if(!offers.length||offers.length!==chartsByCohort.size||trackIds.some(id=>!availableTrackIds.has(id)))return false;
  const seen=new Set<string>();
  const byId=uniqueActiveDemandCourses(courses);
  for(const offer of offers){
    const chart=chartsByCohort.get(offer.entryYearId);
    if(!chart||seen.has(offer.entryYearId))return false;
    seen.add(offer.entryYearId);
    const requested=new Set(offer.courseIds);
    const selectedTracks=offer.trackIds??trackIds;
    if(selectedTracks.length>1||selectedTracks.some(id=>!availableTrackIds.has(id))||
      !requested.size||requested.size!==offer.courseIds.length||
      Object.keys(offer.recommendedMinimumByCourse).some(id=>!requested.has(id)))return false;
    const available=demandChartCourseIds(assignments,chart.id,selectedTracks,availableTrackIds);
    if(offer.courseIds.some(id=>!available.has(id)||byId.get(id)!==true))return false;
  }
  return true;
}

export type DemandAudienceScope = Scope;
type AudienceChart = Chart & Pick<Curriculum, 'name' | 'version'>;
type AudienceCourse = Pick<Course,'id'|'code'|'name'>;
type AudienceCourseOption = AudienceCourse & {trackIds:string[]};
type AudienceOption = {
  entryYearId: string; year: number | null;
  chartId: string | null; chartName: string | null; chartVersion: string | null;
  status: 'ready' | 'no-courses' | 'ambiguous' | 'unavailable'; courseCount: number | null;
  courses: AudienceCourseOption[];
};

type DemandAudiencePreview = {cohorts: AudienceOption[]};
const audienceRecord=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const audienceId=(value:unknown):value is string=>typeof value==='string'&&value.trim().length>0;
const uniqueIds=(values:unknown):values is string[]=>Array.isArray(values)&&values.every(audienceId)&&new Set(values).size===values.length;

/** Before rendering or handing choices to the preparation form, require a coherent full preview. */
export function readDemandAudiencePreview(value:unknown):DemandAudiencePreview|null {
  if(!audienceRecord(value)||!Array.isArray(value.cohorts))return null;
  const seenCohorts=new Set<string>(),seenCharts=new Set<string>();
  for(const row of value.cohorts){
    if(!audienceRecord(row)||!audienceId(row.entryYearId)||seenCohorts.has(row.entryYearId)||
      (row.year!==null&&!Number.isSafeInteger(row.year))||!Array.isArray(row.courses))return null;
    seenCohorts.add(row.entryYearId);
    if(row.status==='ambiguous'||row.status==='unavailable'){
      if(row.chartId!==null||row.chartName!==null||row.chartVersion!==null||row.courseCount!==null||row.courses.length!==0)return null;
      continue;
    }
    if(!audienceId(row.chartId)||seenCharts.has(row.chartId)||typeof row.chartName!=='string'||typeof row.chartVersion!=='string'||
      row.courseCount!==row.courses.length||row.status!==(row.courses.length?'ready':'no-courses'))return null;
    seenCharts.add(row.chartId);
    const seenCourses=new Set<string>();
    for(const course of row.courses){
      if(!audienceRecord(course)||!audienceId(course.id)||seenCourses.has(course.id)||
        typeof course.name!=='string'||typeof course.code!=='string'||!uniqueIds(course.trackIds))return null;
      seenCourses.add(course.id);
    }
  }
  return value as DemandAudiencePreview;
}

/** Read-only catalog preview, never a count of eligible people. */
export function previewDemandAudience(
  scope: DemandAudienceScope, curricula: readonly AudienceChart[], years: readonly EntryYear[],
  assignments: readonly (DemandAssignment & {curriculumId:string})[],
  courses: readonly (AudienceCourse & Pick<Course,'active'>)[], availableTrackIds: ReadonlySet<string>,
): DemandAudiencePreview {
  const matching=curricula.filter(c=>c.universityId===scope.universityId&&c.campusId===scope.campusId&&
    c.degreeLevelId===scope.degreeLevelId&&c.majorId===scope.majorId);
  const cohorts:AudienceOption[]=[];
  const validCourses=uniqueActiveDemandCourses(courses);
  const catalog=new Map(courses.filter(course=>validCourses.get(course.id)===true)
    .map(({id,code,name})=>[id,{id,code,name}]));
  const collator=new Intl.Collator('fa',{numeric:true});
  for(const entryYearId of new Set(matching.map(c=>c.entryYearId))){
    const yearRows=years.filter(y=>y.id===entryYearId);
    const year=yearRows.length===1?yearRows[0].year:null;
    const active=matching.filter(c=>c.entryYearId===entryYearId&&c.status==='active');
    const unresolved=(status:'ambiguous'|'unavailable')=>cohorts.push({
      entryYearId,year,chartId:null,chartName:null,chartVersion:null,status,courseCount:null,courses:[],
    });
    if(active.length>1){unresolved('ambiguous');continue;}
    const chart=active[0];
    if(!chart){unresolved('unavailable');continue;}
    const binding=resolveDemandCohortCharts(scope,[{entryYearId,curriculumId:chart.id}],curricula,years,true);
    if(binding.ok===false){unresolved('unavailable');continue;}
    const allowed=demandChartCourseIds(assignments,chart.id,[],availableTrackIds);
    const options=[...allowed].flatMap(id=>{
      const course=catalog.get(id);if(!course)return [];
      const trackIds=[...new Set(assignments.filter(a=>a.curriculumId===chart.id&&a.courseId===id&&a.active!==false&&a.trackId)
        .map(a=>a.trackId!))].sort();
      return [{...course,trackIds}];
    }).sort((a,b)=>collator.compare(a.name,b.name)||collator.compare(a.code,b.code)||(a.id<b.id?-1:a.id>b.id?1:0));
    const courseCount=options.length;
    cohorts.push({entryYearId,year,chartId:chart.id,chartName:chart.name,chartVersion:chart.version,
      status:courseCount?'ready':'no-courses',courseCount,courses:options});
  }
  cohorts.sort((a,b)=>(b.year??-Infinity)-(a.year??-Infinity)||a.entryYearId.localeCompare(b.entryYearId));
  return {cohorts};
}
