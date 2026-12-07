import type { CourseEligibilityResult } from '../types';
import { CLASS_WEEKDAYS, detectPlanConflicts, preparePlanOffering, preparedOfferingsConflict } from './plan-conflicts';
import type { PlanConflict } from './plan-conflicts';
import { canPrioritizeOffering, orderedChosenCourses } from './student-flow-stage';

export type PresenceDays = 1 | 2 | 3 | 4 | 5;
export type ScheduleCriterion = 'fewest-days' | 'my-teachers';
export interface SmartScheduleOption {
  offeringIds: string[];
  offerings: CourseEligibilityResult[];
  unverifiedExamOfferingIds: string[];
  days: string[];
  gapsMinutes: number;
  preferencePenalty: number;
}
type RetainedEligibilityBlock = 'ALREADY_PASSED' | 'NOT_IN_CURRICULUM' | 'NEEDS_REVIEW';

function retainedEligibilityBlock(status: CourseEligibilityResult['overallStatus']): RetainedEligibilityBlock | null {
  // Unlike prerequisites and corequisites, these cannot change just by choosing other groups.
  return status === 'ALREADY_PASSED' || status === 'NOT_IN_CURRICULUM' || status === 'NEEDS_REVIEW'
    ? status : null;
}

export interface SmartScheduleOutcome {
  options: SmartScheduleOption[];
  missingCourseIds: string[];
  unverifiedTimeCourseIds: string[];
  retainedClashCourseIds: string[];
  retainedConflicts: PlanConflict[];
  unverifiedSavedOfferingIds: string[];
  duplicateRetainedCourseIds: string[];
  ineligibleRetainedOfferings: Array<{ offeringId: string; courseName: string; reason: RetainedEligibilityBlock }>;
  creditLimitBlock: { totalUnits: number; maxUnits: number } | null;
  approximate: boolean;
  retainedTimingsToVerify: Array<{ offeringId: string; courseName: string; classTime: boolean; examTime: boolean }>;
}
function gaps(
  offerings: readonly CourseEligibilityResult[],
  session: (offering: CourseEligibilityResult) => ReturnType<typeof preparePlanOffering>['session'],
) {
  const byDay = new Map<string,{start:number;end:number}[]>();
  for(const o of offerings) {
    const t=session(o);if(!t)continue;
    const list=byDay.get(t.day)||[];list.push(t);byDay.set(t.day,list);
  }
  let total=0;
  for(const list of byDay.values()){
    list.sort((a,b)=>a.start-b.start);
    for(let i=1;i<list.length;i++)total+=Math.max(0,list[i].start-list[i-1].end);
  }
  return total;
}
const conflictInput=(o:CourseEligibilityResult)=>({
  id:o.offeringId,courseId:o.courseId,dayOfWeek:o.dayOfWeek,
  startTime:o.startTime,endTime:o.endTime,examDate:o.examDate,
});
type ScheduleRank = Pick<SmartScheduleOption, 'days' | 'gapsMinutes' | 'preferencePenalty'>;
function compareQuality(a:ScheduleRank,b:ScheduleRank,criterion:ScheduleCriterion) {
  const dayDifference=a.days.length-b.days.length;
  const gapDifference=a.gapsMinutes-b.gapsMinutes;
  const preferenceDifference=a.preferencePenalty-b.preferencePenalty;
  return criterion==='fewest-days'
    ? dayDifference || gapDifference || preferenceDifference
    : preferenceDifference*300+dayDifference*130+gapDifference/4;
}

// Only enforce the preview ceiling when the current report supplies explicit,
// consistent credit facts for every group that could represent this course.
function confirmedCountedUnits(rows: readonly CourseEligibilityResult[]): number | null {
  const first = rows[0];
  if (!first || typeof first.isExtraUnit !== 'boolean' || !Number.isFinite(first.units) || first.units < 0 ||
      rows.some(row => row.units !== first.units || row.isExtraUnit !== first.isExtraUnit)) return null;
  return first.isExtraUnit ? 0 : first.units;
}

/** Bounded search; no auto enrollment and no fabricated teacher scores/times. */
export function suggestSmartSchedules(args:{
  chosenCourseIds:readonly string[];
  coursePriorities:readonly string[];
  evaluations:readonly CourseEligibilityResult[];
  offeringPriorities:Readonly<Record<string,string[]>>;
  maxDays:PresenceDays;
  criterion:ScheduleCriterion;
  selectedOfferingIds?:readonly string[];
  beamWidth?:number;
  academicMaxUnits?: number | null;
}):SmartScheduleOutcome {
  const chosen=orderedChosenCourses(args.chosenCourseIds,args.coursePriorities);
  const result:SmartScheduleOutcome={options:[],missingCourseIds:[],unverifiedTimeCourseIds:[],retainedClashCourseIds:[],retainedConflicts:[],unverifiedSavedOfferingIds:[],duplicateRetainedCourseIds:[],ineligibleRetainedOfferings:[],creditLimitBlock:null,approximate:false,retainedTimingsToVerify:[]};
  if(!chosen.length)return result;
  const chosenIds = new Set(chosen);
  const selectedIds = new Set(args.selectedOfferingIds);
  // Applying a suggestion retains saved offerings outside the wishlist. If a
  // saved ID is absent, its course is unknown and it would be retained too.
  const savedRows = new Map<string, CourseEligibilityResult>();
  for (const row of args.evaluations) {
    if (selectedIds.has(row.offeringId) && !savedRows.has(row.offeringId)) {
      savedRows.set(row.offeringId, row);
    }
  }
  const retainedRows = [...savedRows.values()].filter(row => !chosenIds.has(row.courseId));
  result.unverifiedSavedOfferingIds = [...selectedIds].filter(id => !savedRows.has(id));
  const retainedCourseIds = new Set<string>();
  const duplicateCourseIds = new Set<string>();
  for (const row of retainedRows) {
    if (retainedCourseIds.has(row.courseId)) duplicateCourseIds.add(row.courseId);
    retainedCourseIds.add(row.courseId);
  }
  result.duplicateRetainedCourseIds = [...duplicateCourseIds];
  result.ineligibleRetainedOfferings = retainedRows.flatMap(row => {
    const reason = retainedEligibilityBlock(row.overallStatus);
    return reason ? [{ offeringId: row.offeringId, courseName: row.courseName, reason }] : [];
  });
  // This cache is local to one search and does not retain previous reports.
  const timings = new Map<CourseEligibilityResult, ReturnType<typeof preparePlanOffering>>();
  const prepared = (row: CourseEligibilityResult) => {
    const current = timings.get(row);
    if (current) return current;
    const parsed = preparePlanOffering(conflictInput(row));
    timings.set(row, parsed);
    return parsed;
  };
  const session = (row: CourseEligibilityResult) => prepared(row).session;
  const retained = retainedRows.map(prepared);
  result.retainedTimingsToVerify = retainedRows.map(row => ({
    offeringId: row.offeringId,
    courseName: row.courseName,
    classTime: session(row) === null,
    examTime: prepared(row).exam === null,
  })).filter(item => item.classTime || item.examTime);
  // The server saves one whole plan. Changing only wishlist groups cannot
  // resolve a confirmed overlap between two groups that will both stay.
  result.retainedConflicts = detectPlanConflicts(retained.map(item => item.offering));
  if (result.retainedConflicts.length || result.unverifiedSavedOfferingIds.length ||
      result.duplicateRetainedCourseIds.length || result.ineligibleRetainedOfferings.length) return result;
  const groups=chosen.map(courseId=>{
    const eligible=args.evaluations.filter(o=>o.courseId===courseId&&canPrioritizeOffering(o));
    const verified=eligible.filter(o=>session(o)!==null);
    if(!eligible.length)result.missingCourseIds.push(courseId);
    else if(!verified.length)result.unverifiedTimeCourseIds.push(courseId);
    const ranks=args.offeringPriorities[courseId]||[];
    const preference=(o:CourseEligibilityResult)=>{
      const i=ranks.indexOf(o.offeringId);return i>=0?i:ranks.length?ranks.length+1:0;
    };
    const compatible = verified.filter(row => {
      const proposed = prepared(row);
      return retained.every(saved => !preparedOfferingsConflict(saved, proposed));
    });
    if (verified.length > 0 && compatible.length === 0) result.retainedClashCourseIds.push(courseId);
    compatible.sort((a,b)=>preference(a)-preference(b)||a.offeringId.localeCompare(b.offeringId));
    return {courseId,verified:compatible,preference};
  });
  if(result.missingCourseIds.length||result.unverifiedTimeCourseIds.length||result.retainedClashCourseIds.length)return result;
  const maxUnits = args.academicMaxUnits;
  if (typeof maxUnits === 'number' && Number.isFinite(maxUnits) && maxUnits > 0) {
    // All complete options have one group per chosen course and keep the same
    // out-of-wishlist rows. Swapping sections does not add another course.
    const counts = [
      ...retainedRows.map(row => confirmedCountedUnits([row])),
      ...groups.map(group => confirmedCountedUnits(group.verified)),
    ];
    if (counts.every(count => count !== null)) {
      const totalUnits = counts.reduce((total, count) => total + count, 0);
      if (Number.isFinite(totalUnits) && totalUnits > maxUnits) {
        result.creditLimitBlock = { totalUnits, maxUnits };
        return result;
      }
    }
  }
  groups.sort((a,b)=>a.verified.length-b.verified.length);
  type State={offerings:CourseEligibilityResult[];days:Array<(typeof CLASS_WEEKDAYS)[number]>;penalty:number;gaps:number};
  let states:State[]=[{offerings:[],days:[],penalty:0,gaps:0}];
  const width=Math.max(1,Math.min(args.beamWidth??180,400));
  for(const group of groups) {
    const next:State[]=[];
    for(const state of states)for(const offering of group.verified){
      const candidate=prepared(offering);
      const days=[...new Set([...state.days,candidate.session!.day])]
        .sort((a,b)=>CLASS_WEEKDAYS.indexOf(a)-CLASS_WEEKDAYS.indexOf(b));
      if(days.length>args.maxDays)continue;
      // Each retained beam state was already conflict-free. Check only its new pairs.
      if(state.offerings.some(previous=>preparedOfferingsConflict(prepared(previous),candidate)))continue;
      const offerings=[...state.offerings,offering];
      next.push({offerings,days,penalty:state.penalty+group.preference(offering),gaps:gaps(offerings,session)});
    }
    const rank=(state:State):ScheduleRank=>({
      days:state.days,gapsMinutes:state.gaps,preferencePenalty:state.penalty,
    });
    next.sort((a,b)=>compareQuality(rank(a),rank(b),args.criterion)||
      a.offerings.map(o=>o.offeringId).join('|').localeCompare(b.offerings.map(o=>o.offeringId).join('|')));
    if(next.length>width)result.approximate=true;
    states=next.slice(0,width);
    if(!states.length)break;
  }
  const unique=new Set<string>();
  result.options=states.map(s=>{
    const offerings=chosen.map(id=>s.offerings.find(o=>o.courseId===id)!).filter(Boolean);
    return {offerings,offeringIds:offerings.map(o=>o.offeringId),days:s.days,
      gapsMinutes:s.gaps,preferencePenalty:s.penalty};
  }).filter(s=>{
    if(s.offerings.length!==chosen.length)return false;
    const key=s.offeringIds.join('|');
    if(unique.has(key))return false;
    unique.add(key);return true;
  }).slice(0,3).map(option => ({
    ...option,
    unverifiedExamOfferingIds: option.offerings
      .filter(offering => prepared(offering).exam === null)
      .map(offering => offering.offeringId),
  }));
  return result;
}
