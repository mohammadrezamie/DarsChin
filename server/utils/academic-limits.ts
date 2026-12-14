import type { AcademicLimitInfo, AcademicPolicySettings, AcademicTerm, Course, Curriculum, CurriculumCourse, StudentAcademicProfile, StudentPassedCourse } from '../../src/types';
import { studentCurriculumCandidates } from '../../src/domain/student-curriculum';
import {summarizeStudentChartProgress} from '../../src/domain/student-chart-progress';

export type AcademicLimitsSource=Readonly<{
  academicSettings:AcademicPolicySettings;
  studentProfiles:readonly StudentAcademicProfile[];
  curricula:readonly Curriculum[];
  curriculumCourses:readonly CurriculumCourse[];
  courses:readonly Course[];
  studentPassedCourses:readonly StudentPassedCourse[];
  academicTerms:readonly AcademicTerm[];
}>;

// Existing academic-limit policy extracted without changing calculations,
// fallback semantics or the meaning of a manual final-semester approval.
export function calculateAcademicLimits(userId: string, source: AcademicLimitsSource): AcademicLimitInfo {
    const settings = source.academicSettings;
    const profile = source.studentProfiles.find((p) => p.userId === userId);

    if (!profile) {
      return {
        normalMinUnits: settings.normalMinUnits,
        normalMaxUnits: settings.normalMaxUnits,
        effectiveMinUnits: settings.normalMinUnits,
        effectiveMaxUnits: settings.normalMaxUnits,
        isFinalSemester: false,
        isGradeA: false,
        isSummer: false,
        totalCurriculumUnits: 140,
        passedUnits: 0,
        remainingUnits: 140,
        remainingCoursesCount: 45,
        policySettings: settings,
        majorRequiredPassed: 0,
        majorRequiredRemaining: 0,
        trackRequiredPassed: 0,
        trackRequiredRemaining: 0,
        electivesPassed: 0,
        electivesRemaining: 0,
      };
    }

    // Limits and graduation progress must use the same *verified* academic
    // cohort as eligibility and student planning. Never substitute the first
    // chart or sum every possible track as though the student had chosen it.
    const matches = studentCurriculumCandidates(profile,source.curricula);
    const curriculumId = matches.length === 1 ? matches[0].id : '';
    const currCourses = source.curriculumCourses.filter(cc =>
      cc.curriculumId === curriculumId && cc.active !== false &&
      (!cc.trackId || cc.trackId === profile.selectedTrackId)
    );


    const currCourseIds = new Set(currCourses.map((cc) => cc.courseId));
    const relevantCourses = source.courses.filter((c) => currCourseIds.has(c.id));
    const totalCurriculumUnits = relevantCourses.reduce((sum, c) => sum + (c.units || 0), 0);

    // مانند کارنامه و موتور صلاحیت، برچسب قبولی به‌تنهایی نمرهٔ زیر حد را معتبر نمی‌کند.
    const passed = source.studentPassedCourses.filter(
      (sp) =>
        sp.userId === userId &&
        sp.status !== 'FAILED' &&
        sp.status !== 'ABSENT' &&
        (sp.grade === undefined || sp.grade >= 10)
    );
    const passedCourseIds = new Set(passed.map((p) => p.courseId));
    const chartProgress=summarizeStudentChartProgress(profile,source.curricula,source.curriculumCourses,source.courses,new Set(passed.filter(p=>p.grade===undefined||(typeof p.grade==='number'&&Number.isFinite(p.grade)&&p.grade<=20)).map(p=>p.courseId)));
    const passedUnits = relevantCourses
      .filter(c => passedCourseIds.has(c.id))
      .reduce((sum, c) => sum + (c.units || 0), 0);

    // Advanced Curriculum Progress
    let majorRequiredPassed = 0;
    let majorRequiredRemaining = 0;
    let trackRequiredPassed = 0;
    let trackRequiredRemaining = 0;
    let electivesPassed = 0;
    let electivesRemaining = 0;

    for (const cc of currCourses) {
      const course = source.courses.find(c => c.id === cc.courseId);
      if (!course) continue;
      
      const units = course.units || 0;
      const isPassed = passedCourseIds.has(course.id);
      
      if (cc.classification === 'MAJOR_REQUIRED') {
        if (isPassed) majorRequiredPassed += units;
        else majorRequiredRemaining += units;
      } else if (cc.classification === 'TRACK_REQUIRED') {
        if (isPassed) trackRequiredPassed += units;
        else trackRequiredRemaining += units;
      } else if (cc.classification === 'MAJOR_ELECTIVE' || cc.classification === 'TRACK_ELECTIVE') {
        if (isPassed) electivesPassed += units;
        else electivesRemaining += units;
      }
    }

    // Use specific remaining required courses plus some elective logic if needed
    // For now we will consider total remaining units across all categories that apply
    // If a curriculum defines a specific number of elective units, this logic could be enhanced.
    const strictRemainingUnits = majorRequiredRemaining + trackRequiredRemaining + electivesRemaining;

    // Remaining curriculum courses
    const remainingCourses = relevantCourses.filter((c) => !passedCourseIds.has(c.id));
    const remainingUnits = strictRemainingUnits;
    const remainingCoursesCount = remainingCourses.length;


    // Term & Grade analysis
    const currentTermId = profile.currentTermId || source.academicTerms.find((t) => t.isCurrent)?.id;
    const currentTerm = source.academicTerms.find((t) => t.id === currentTermId);
    const isSummer = currentTerm?.termNumber === 3;
    const isGradeA =
      profile.previousTermGpa !== undefined && profile.previousTermGpa !== null
        ? profile.previousTermGpa >= settings.gpaBonusThreshold
        : false;

    // Final semester evaluation
    let isFinalSemester = false;
    let finalSemesterReason = '';

    if (profile.isFinalSemesterOverride === true) {
      isFinalSemester = true;
      finalSemesterReason =
        profile.finalSemesterNotes ||
        'مجوز دانشجوی ترم آخری توسط اداره آموزش ثبت و تایید شده است (سقف ۲۴ واحد فعال).';
    } else if (profile.isFinalSemesterOverride === false) {
      isFinalSemester = false;
      finalSemesterReason = 'مجوز ترم آخری توسط اداره آموزش رد شده است.';
    } else if (
      Boolean(curriculumId) &&
      settings.finalSemesterRuleEnabled &&
      remainingUnits > 0 &&
      remainingUnits <= settings.finalSemesterThresholdUnits
    ) {
      isFinalSemester = true;
      finalSemesterReason = `تعداد واحدهای باقیمانده تا فراغت از تحصیل (${remainingUnits} واحد) کمتر یا مساوی سقف مجاز ترم آخری (${settings.finalSemesterThresholdUnits} واحد) می‌باشد.`;
    } else {
      isFinalSemester = false;
      if (remainingUnits > settings.finalSemesterThresholdUnits) {
        finalSemesterReason = `واحدهای باقیمانده (${remainingUnits} واحد) بیش از آستانه ترم آخری (${settings.finalSemesterThresholdUnits} واحد) است.`;
      }
    }

    // Determine limits
    let effectiveMinUnits = isSummer ? settings.summerMinUnits : settings.normalMinUnits;
    if (isFinalSemester && !isSummer) effectiveMinUnits = 2;
    let effectiveMaxUnits = settings.normalMaxUnits;

    if (isSummer) {
      effectiveMaxUnits = settings.summerMaxUnits;
    } else if (isFinalSemester) {
      effectiveMaxUnits = settings.finalSemesterMaxUnits;
    } else if (isGradeA) {
      effectiveMaxUnits = settings.gpaBonusMaxUnits;
    }

    return {
      chartProgress,
      normalMinUnits: settings.normalMinUnits,
      normalMaxUnits: settings.normalMaxUnits,
      effectiveMinUnits,
      effectiveMaxUnits,
      isFinalSemester,
      finalSemesterReason,
      isGradeA,
      isSummer,
      totalCurriculumUnits,
      passedUnits,
      remainingUnits,
      remainingCoursesCount,
      policySettings: settings,
      majorRequiredPassed: majorRequiredPassed,
      majorRequiredRemaining: majorRequiredRemaining,
      trackRequiredPassed: trackRequiredPassed,
      trackRequiredRemaining: trackRequiredRemaining,
      electivesPassed: electivesPassed,
      electivesRemaining: electivesRemaining,
    };
  }
