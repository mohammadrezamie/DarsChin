// ============================================================================
// DARSCHYN (درس‌چین) - Rule-Based Transparent Course Recommendation Engine
// ============================================================================

import { extractSourceCourseIds } from '../utils/academic';
import { downstreamCourseIds } from './course-demand';
import { readDependencySources } from './course-dependency-insights';
import {
  Course,
  Curriculum,
  CurriculumCourse,
  AcademicRule,
  CourseEligibilityResult,
  CourseRecommendation,
  StudentAcademicProfile,
  Track,
} from '../types';

export interface RecommendationContext {
  curriculum: Curriculum;
  curriculumCourses: CurriculumCourse[];
  allCourses: Course[];
  academicRules: AcademicRule[];
  eligibilityResults: CourseEligibilityResult[];
  /** Truly passed courses in this student's record; failed/absent attempts excluded. */
  passedCourseIds?: string[];
  /** Optional, independently verified academic term index. Never assume semester 3. */
  approximateStudentSemester?: number;
  /** Authenticated academic context; alternative tracks are analyzed independently. */
  trackContext?: {profile: Pick<StudentAcademicProfile,'majorId'|'entryYearId'|'isTrackSelected'|'selectedTrackId'|'desiredTrackIds'>;tracks: readonly Track[]};
}

/**
 * Generates transparent, scored recommendations for eligible courses.
 */
function generatePathRecommendations(
  context: RecommendationContext
): CourseRecommendation[] {
  const {
    curriculum,
    curriculumCourses,
    allCourses,
    academicRules,
    eligibilityResults,
    passedCourseIds = [],
    approximateStudentSemester,
  } = context;

  const passed = new Set(passedCourseIds);
  const coursesMap = new Map<string, Course>(allCourses.map((c) => [c.id, c]));
  const currCourseMap = new Map<string, CurriculumCourse>();
  for (const cc of curriculumCourses) {
    if (cc.curriculumId === curriculum.id && cc.active !== false && coursesMap.get(cc.courseId)?.active) {
      currCourseMap.set(cc.courseId, cc);
    }
  }

  // Scope the graph before traversal; filtering only the final results can
  // still let inactive chart rows act as bridges to other active courses.
  const activePrerequisites = academicRules.filter(rule =>
    rule.curriculumId === curriculum.id && rule.relationshipType === 'PREREQUISITE' &&
    currCourseMap.has(rule.targetCourseId) && readDependencySources(rule.expression)!==null);
  const dependencyGraph = new Map<string, Set<string>>();
  for (const rule of activePrerequisites) {
    for (const sourceId of extractSourceCourseIds(rule.expression)) {
      if (!currCourseMap.has(sourceId)) continue;
      const dependents = dependencyGraph.get(sourceId) || new Set<string>();
      dependents.add(rule.targetCourseId);
      dependencyGraph.set(sourceId, dependents);
    }
  }

  // Filter only eligible courses (strictly canSelect === true and overallStatus === 'AVAILABLE')
  const eligibleResults = eligibilityResults.filter(
    (r) => r.canSelect && r.isEligible && r.overallStatus === 'AVAILABLE'
  );

  // Avoid duplicate course cards if multiple groups exist
  const uniqueCourseMap = new Map<string, CourseEligibilityResult>();
  for (const res of eligibleResults) {
    if (!uniqueCourseMap.has(res.courseId)) {
      uniqueCourseMap.set(res.courseId, res);
    }
  }

  const recommendations: CourseRecommendation[] = [];

  for (const [courseId, res] of uniqueCourseMap.entries()) {
    const course = coursesMap.get(courseId);
    const currCourse = currCourseMap.get(courseId);
    if (!course || !currCourse) continue;

    const suggestedSem = currCourse.suggestedSemester || res.suggestedSemester || 1;
    const classification = currCourse.classification;
    const isRequired = classification === 'MAJOR_REQUIRED' || classification === 'TRACK_REQUIRED';

    // Calculate future unlocked courses
    const directDependents = [...(dependencyGraph.get(courseId) || [])].filter(id => !passed.has(id));
    // Walk the entire remaining degree path, not just the coming semester;
    // completed courses no longer inflate the urgency of a prerequisite.
    const unlockedCourseIds = downstreamCourseIds(courseId, curriculum.id, activePrerequisites)
      .filter(id => !passed.has(id));
    const unlockedCourseNames = unlockedCourseIds
      .map((id) => coursesMap.get(id)?.name)
      .filter((name): name is string => !!name);

    let score = 50; // base score
    const reasons: string[] = [];

    // 1. Critical path / Unlocked future courses
    if (unlockedCourseIds.length >= 3) {
      score += 25;
      reasons.push(`طبق نمودار پیش‌نیازهای ثبت‌شده، در مسیر ${unlockedCourseIds.length} درس آینده قرار دارد (${directDependents.length} وابستگی مستقیم)`);
    } else if (unlockedCourseIds.length > 0) {
      score += 15;
      reasons.push(`در مسیر پیش‌نیازی ${unlockedCourseIds.length} درس آینده قرار دارد؛ اولویت‌بندی پیشنهادی است، نه مجوز`);
    }

    // 2. Required vs Elective
    if (isRequired) {
      score += 15;
      reasons.push('درس الزامی و تخصصی چارت تحصیلی');
    } else {
      score += 5;
      reasons.push('درس اختیاری / عمومی');
    }

    // 3. Semester alignment is an optional hint, never an invented student fact.
    if (Number.isInteger(approximateStudentSemester) && approximateStudentSemester! > 0) {
      const semDifference = Math.abs(suggestedSem - approximateStudentSemester!);
      if (semDifference === 0) {
        score += 15;
        reasons.push(`طبق تخمین نیمسال تحصیلی، زمان پیشنهادی این درس ترم ${suggestedSem} است`);
      } else if (suggestedSem < approximateStudentSemester!) {
        score += 10;
        reasons.push(`در چارت برای ترم ${suggestedSem} پیشنهاد شده است`);
      } else {
        score += 2;
      }
    }

    // Determine Priority Tag
    let priority: 'HIGH' | 'MEDIUM' | 'LOW' = 'MEDIUM';
    if (score >= 80) {
      priority = 'HIGH';
    } else if (score < 60) {
      priority = 'LOW';
    }

    recommendations.push({
      courseId: course.id,
      offeringId: res.offeringId,
      courseCode: course.code,
      courseName: course.name,
      units: course.units,
      category: res.category,
      score: Math.min(score, 100),
      suggestedSemester: suggestedSem,
      unlockedFutureCoursesCount: unlockedCourseIds.length,
      unlockedCourseNames,
      reasons,
      priority,
    });
  }

  // Sort descending by score
  recommendations.sort(compareRecommendationPriority);

  return recommendations;
}

function compareRecommendationPriority(a:CourseRecommendation,b:CourseRecommendation){
  return b.score-a.score || b.unlockedFutureCoursesCount-a.unlockedFutureCoursesCount;
}

/** Never concatenate rules or courses from two different possible tracks into
 * one dependency path. The best observed path drives the advisory score, with
 * each alternative shown separately; eligibility remains the evaluated report. */
export function generateCourseRecommendations(context:RecommendationContext):CourseRecommendation[]{
  const trackContext=context.trackContext;
  if(!trackContext)return generatePathRecommendations(context);
  const {profile,tracks}=trackContext;
  const active=new Map(tracks.filter(t=>t.active&&t.majorId===profile.majorId).map(t=>[t.id,t]));
  const requested=profile.isTrackSelected
    ? (profile.selectedTrackId?[profile.selectedTrackId]:[])
    : profile.desiredTrackIds?.length?profile.desiredTrackIds:[...active.keys()];
  const valid=[...new Set(requested.filter(id=>active.has(id)))];
  const paths:(string|null)[]=valid.length?valid:[null];
  const byCourse=new Map<string,CourseRecommendation[]>();
  for(const trackId of paths){
    const trackName=trackId===null?'مسیر مشترک چارت':active.get(trackId)!.name;
    const scopedCourses=context.curriculumCourses.filter(row=>row.trackId==null||row.trackId===trackId);
    // Common rows remain applicable; for a course also explicitly classified
    // in the selected track, prefer the specific assignment deterministically.
    scopedCourses.sort((a,b)=>Number(a.trackId===trackId&&trackId!==null)-Number(b.trackId===trackId&&trackId!==null));
    const rules=context.academicRules.filter(rule=>(!rule.majorId||rule.majorId===profile.majorId)&&
      (!rule.entryYearId||rule.entryYearId===profile.entryYearId)&&(rule.trackId==null||rule.trackId===trackId));
    const results=context.eligibilityResults.filter(row=>{
      if(!row.trackBreakdowns)return paths.length===1;
      return row.trackBreakdowns.some(b=>b.trackId===(trackId??'generic')&&b.isEligible&&b.status==='AVAILABLE');
    });
    for(const rec of generatePathRecommendations({...context,curriculumCourses:scopedCourses,academicRules:rules,eligibilityResults:results,trackContext:undefined})){
      const path={trackId,trackName,score:rec.score,downstreamCount:rec.unlockedFutureCoursesCount,downstreamNames:rec.unlockedCourseNames};
      const items=byCourse.get(rec.courseId)??[];
      items.push({...rec,trackPaths:[path]});byCourse.set(rec.courseId,items);
    }
  }
  return [...byCourse.values()].map(items=>{
    items.sort(compareRecommendationPriority);
    const best=items[0],trackPaths=items.flatMap(item=>item.trackPaths??[]);
    const prefix=paths.length>1?'اولویت بر اساس مسیر پیشنهادی '+trackPaths[0].trackName+'؛ مسیرهای گرایش‌ها جدا بررسی شده‌اند.': 'مسیر بررسی‌شده: '+trackPaths[0].trackName;
    return {...best,trackPaths,reasons:[prefix,...best.reasons]};
  }).sort(compareRecommendationPriority);
}
