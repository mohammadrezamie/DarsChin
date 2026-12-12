import type { CourseEligibilityResult } from '../types';
import { CLASS_WEEKDAYS, detectPlanConflicts, preparePlanOffering, preparedOfferingsConflict, unverifiedSameDayExam } from './plan-conflicts';
import type { PlanConflict } from './plan-conflicts';
import { canPrioritizeOffering, orderedChosenCourses } from './student-flow-stage';
import { createRankedFrontier } from './ranked-frontier';

export type PresenceDays = 1 | 2 | 3 | 4 | 5;
export type ScheduleCriterion = 'fewest-days' | 'my-teachers';
export interface SmartScheduleOption {
  offeringIds: string[];
  offerings: CourseEligibilityResult[];
  unverifiedExamOfferingIds: string[];
  examEndsToVerify: Array<{ offeringId: string; courseName: string }>;
  unverifiedExamPairs: Array<{ offeringIds: [string, string]; courseNames: [string, string]; date: string }>;
  days: string[];
  wholePlanDays: string[] | null;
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

/** Describe only known saved groups; this read-only projection is not an eligibility check. */
export function savedScheduleReview(
  selectedIds: readonly string[], evaluations: readonly CourseEligibilityResult[], chosenIds: readonly string[],
) {
  const chosen = new Set(chosenIds);
  const selected = new Set(selectedIds);
  const known = new Map<string, CourseEligibilityResult>();
  for (const row of evaluations) {
    if (selected.has(row.offeringId) && !known.has(row.offeringId)) known.set(row.offeringId, row);
  }
  const retained: CourseEligibilityResult[] = [];
  const selectedByCourse = new Map<string, CourseEligibilityResult[]>();
  for (const id of selected) {
    const row = known.get(id);
    if (!row) continue;
    if (!chosen.has(row.courseId)) retained.push(row);
    else {
      const current = selectedByCourse.get(row.courseId);
      if (current) current.push(row);
      else selectedByCourse.set(row.courseId, [row]);
    }
  }
  return { complete: known.size === selected.size, retained, selectedByCourse };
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
  const availableByCourse = new Map<string, CourseEligibilityResult[]>();
  for (const row of args.evaluations) {
    if (!chosenIds.has(row.courseId) || !canPrioritizeOffering(row)) continue;
    const available = availableByCourse.get(row.courseId);
    if (available) available.push(row);
    else availableByCourse.set(row.courseId, [row]);
  }
  const groups=chosen.map(courseId=>{
    const eligible=availableByCourse.get(courseId) ?? [];
    const verified=eligible.filter(o=>session(o)!==null);
    if(!eligible.length)result.missingCourseIds.push(courseId);
    else if(!verified.length)result.unverifiedTimeCourseIds.push(courseId);
    const ranks=args.offeringPriorities[courseId]||[];
    const firstRank = new Map<string, number>();
    ranks.forEach((id, rank) => { if (!firstRank.has(id)) firstRank.set(id, rank); });
    const preference=(o:CourseEligibilityResult)=>firstRank.get(o.offeringId) ?? (ranks.length ? ranks.length+1 : 0);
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
  type State=ScheduleRank&{offerings:CourseEligibilityResult[]; days:Array<(typeof CLASS_WEEKDAYS)[number]>; tieKey:string};
  let states:State[]=[{offerings:[],days:[],preferencePenalty:0,gapsMinutes:0,tieKey:''}];
  const width=Math.max(1,Math.min(args.beamWidth??180,400));
  const compareState = (a: State, b: State) => compareQuality(a,b,args.criterion) || a.tieKey.localeCompare(b.tieKey);
  for(const group of groups) {
    const next = createRankedFrontier<State>(Math.floor(width) || 0, compareState);
    const candidates = group.verified.map(offering => ({
      offering, candidate: prepared(offering), preference: group.preference(offering),
    }));
    for(const state of states)for(const {offering,candidate,preference} of candidates){
      const session = candidate.session!;
      const existingDay = state.days.includes(session.day);
      if(!existingDay && state.days.length+1>args.maxDays)continue;
      let previousEnd = -1;
      let nextStart = -1;
      let blocked = false;
      for (const previous of state.offerings) {
        const other = prepared(previous);
        if (preparedOfferingsConflict(other,candidate)) { blocked = true; break; }
        const neighbor = other.session!;
        if (neighbor.day !== session.day) continue;
        if (neighbor.end <= session.start) previousEnd = Math.max(previousEnd, neighbor.end);
        if (neighbor.start >= session.end && (nextStart === -1 || neighbor.start < nextStart)) nextStart = neighbor.start;
      }
      if (blocked) continue;
      // A new class only changes the gap to its immediate same-day neighbors.
      const addedGap = previousEnd !== -1 && nextStart !== -1
        ? session.start - session.end
        : previousEnd !== -1 ? session.start - previousEnd
        : nextStart !== -1 ? nextStart - session.end
        : 0;
      const days = existingDay ? state.days : [...state.days,session.day]
        .sort((a,b)=>CLASS_WEEKDAYS.indexOf(a)-CLASS_WEEKDAYS.indexOf(b));
      next.add({offerings:[...state.offerings,offering],days,
        preferencePenalty:state.preferencePenalty+preference,gapsMinutes:state.gapsMinutes+addedGap,
        tieKey:state.offerings.length ? state.tieKey+'|'+offering.offeringId : offering.offeringId});
    }
    const layer = next.finish();
    if (layer.pruned && !Number.isNaN(width)) result.approximate=true;
    states=layer.values;
    if(!states.length)break;
  }

  // A pruned empty frontier is not proof of infeasibility. Try to find one
  // witness without altering successful beam rankings or the existing gates.
  if (!states.length && result.approximate && args.beamWidth === undefined &&
      groups.length <= 16 && groups.reduce((sum, group) => sum + group.verified.length, 0) <= 480) {
    const pool = groups.map(group => group.verified.map(row => ({row, point: prepared(row), rank: group.preference(row)})));
    type Candidate = (typeof pool)[number][number];
    const selected: Candidate[] = [];
    const usedDays = new Set<NonNullable<Candidate['point']['session']>['day']>();
    // Count candidate visits and all comparisons, including failed lookahead.
    let budget = 12000;
    function findWitness(index: number): boolean {
      if (index === pool.length) return true;
      outer: for (const x of pool[index]) {
        if (budget-- <= 0) return false;
        const day = x.point.session!.day;
        const newDay = !usedDays.has(day);
        if (newDay && usedDays.size >= args.maxDays) continue;
        for (const prior of selected) {
          if (budget-- <= 0) return false;
          if (preparedOfferingsConflict(x.point, prior.point)) continue outer;
        }
        // Every future mandatory course needs at least one group compatible
        // with this candidate. This is necessary, not proof of full feasibility.
        for (let future = index + 1; future < pool.length; future++) {
          let hasSupport = false;
          for (const later of pool[future]) {
            if (budget-- <= 0) return false;
            const laterDay = later.point.session!.day;
            if (day !== laterDay && !usedDays.has(laterDay) &&
                usedDays.size + Number(newDay) >= args.maxDays) continue;
            if (!preparedOfferingsConflict(x.point, later.point)) { hasSupport = true; break; }
          }
          if (!hasSupport) continue outer;
        }
        selected.push(x);
        if (newDay) usedDays.add(day);
        if (findWitness(index+1)) return true;
        selected.pop();
        if (newDay) usedDays.delete(day);
      }
      return false;
    }
    if (findWitness(0)) {
      const days = CLASS_WEEKDAYS.filter(day => usedDays.has(day));
      let gapsMinutes = 0;
      for (const day of days) {
        const sessions = selected.map(x => x.point.session!).filter(x => x.day === day)
          .sort((a,b) => a.start-b.start);
        for (let i=1; i<sessions.length; i++) gapsMinutes += sessions[i].start-sessions[i-1].end;
      }
      states = [{
        offerings:selected.map(x=>x.row), days, gapsMinutes,
        preferencePenalty:selected.reduce((sum,x)=>sum+x.rank,0), tieKey:selected.map(x=>x.row.offeringId).join('|'),
      }];
    }
  }


  const retainedClassDays = new Set(retained.flatMap(item => item.session ? [item.session.day] : []));
  const allClassTimesKnown = retained.every(item => item.session !== null);
  const unique=new Set<string>();
  result.options=states.map(s=>{
    const offerings=chosen.map(id=>s.offerings.find(o=>o.courseId===id)!).filter(Boolean);
    return {offerings,offeringIds:offerings.map(o=>o.offeringId),days:s.days,
      gapsMinutes:s.gapsMinutes,preferencePenalty:s.preferencePenalty};
  }).filter(s=>{
    if(s.offerings.length!==chosen.length)return false;
    const key=s.offeringIds.join('|');
    if(unique.has(key))return false;
    unique.add(key);return true;
  }).slice(0,3).map(option => {
    // Only inspect displayed options, not the inner search. Include the
    // previously saved groups that the student's confirmation would retain.
    const finalRows = [...option.offerings, ...retainedRows];
    const unverifiedExamPairs: SmartScheduleOption['unverifiedExamPairs'] = [];
    for (let first = 0; first < finalRows.length; first++) {
      for (let second = first + 1; second < finalRows.length; second++) {
        const a = finalRows[first], b = finalRows[second];
        const date = unverifiedSameDayExam(a.examDate, b.examDate);
        if (date) unverifiedExamPairs.push({
          offeringIds: [a.offeringId, b.offeringId], courseNames: [a.courseName, b.courseName], date,
        });
      }
    }
    return {
      ...option,
      unverifiedExamOfferingIds: option.offerings
        .filter(offering => prepared(offering).exam === null)
        .map(offering => offering.offeringId),
      examEndsToVerify: finalRows.flatMap(row => {
        const exam = prepared(row).exam;
        return exam && exam.end === null ? [{ offeringId: row.offeringId, courseName: row.courseName }] : [];
      }),
      unverifiedExamPairs,
      wholePlanDays: allClassTimesKnown
        ? CLASS_WEEKDAYS.filter(day => retainedClassDays.has(day) || option.days.includes(day))
        : null,
    };
  });
  return result;
}
