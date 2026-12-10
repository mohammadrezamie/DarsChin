// ============================================================================
// DARSCHYN (درس‌چین) - Student Academic Profile & Passed Courses Routes
// ============================================================================

import { Router, type Response } from 'express';
import { randomUUID } from 'node:crypto';
import { db } from '../db/database';
import { JsonStudentPlanRepository, planRequestHash, validPlanOperationId, type StudentPlanOperation, type StudentPlanScope } from '../db/student-plan-repository';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { StudentAcademicProfile, StudentPassedCourse } from '../../src/types';
import { evaluateStudentEligibility } from '../../src/domain/eligibility-engine';
import { sameCurriculumScope, studentCurriculumCandidates } from '../../src/domain/student-curriculum';
import { detectPlanConflicts } from '../../src/domain/plan-conflicts';
import { validate } from '../middleware/validate';
import { resolveActiveStudentTerm } from '../utils/student-term';
import { updateProfileSchema, addPassedCourseSchema, batchPassedCoursesSchema, updatePlanSchema, planSelectSchema, updateWishlistSchema, updateJourneySchema } from '../schemas/student';

export const studentRouter = Router();
const studentPlans = new JsonStudentPlanRepository(db);

// Optional version precondition during rolling client compatibility.
// All current JSON handlers run synchronously after authentication. A future
// SQL adapter must enforce the precondition inside its database transaction.
function checkPlanVersion(req: AuthenticatedRequest, res: Response, scope: StudentPlanScope): { operation?: StudentPlanOperation } | null {
  res.setHeader('Cache-Control', 'private, no-store');
  const expected = req.get('X-Student-Plan-Version');
  const operationId = req.get('X-Student-Plan-Operation');
  if (operationId !== undefined && (!validPlanOperationId(operationId) || expected === undefined)) {
    res.status(400).json({ success: false, error: 'شناسهٔ عملیات ذخیره نامعتبر است.' });
    return null;
  }
  if (expected !== undefined && !/^[a-f0-9]{64}$/.test(expected)) {
    res.status(400).json({ success: false, error: 'نسخهٔ برنامه نامعتبر است؛ اطلاعات را دوباره دریافت کنید.' });
    return null;
  }
  const operation = operationId && expected ? {
    operationId, requestHash: planRequestHash(req.method, req.route.path, expected, req.body),
  } : undefined;
  if (operation) {
    const recorded = studentPlans.receipt(scope, operation.operationId);
    if (recorded) {
      // A receipt can predate the current snapshot. Never return an old plan
      // or acknowledge a late-flush failure as a newly confirmed commit.
      res.status(409).json({
        success: false,
        code: recorded.requestHash === operation.requestHash ? 'PLAN_OPERATION_RECORDED' : 'PLAN_OPERATION_MISMATCH',
        error: 'این شناسهٔ عملیات قبلاً ثبت شده است؛ برنامه را دوباره دریافت کنید.',
      });
      return null;
    }
  }
  if (expected !== undefined && expected !== studentPlans.version(scope)) {
    res.status(412).json({
      success: false, code: 'PLAN_VERSION_CONFLICT',
      error: 'برنامه در نشست دیگری تغییر کرده است. ابتدا اطلاعات را دوباره دریافت کنید.',
    });
    return null;
  }
  return { operation };
}

// Get student academic profile
studentRouter.get('/profile', authenticate, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const profile = db.studentProfiles.find(p => p.userId === userId);
  if (!profile) {
    // Reading must never silently assign the first seeded university, major
    // and entry year to a real new student. Their onboarding starts empty.
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, data: { profile: null, curriculum: null, needsSetup: true } });
  }

  // Never fall back to the first unrelated university/entry-year chart.
  // Academic recommendations and demand must share the student's exact scope.
  const matchingCurricula = studentCurriculumCandidates(profile,db.curricula);
  // Multiple matching active chart versions require a manager to resolve the
  // collision; never pick an arbitrary active version for a student's report.
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({
    success: true,
    data: {
      profile,
      curriculum: matchingCurricula.length === 1 ? matchingCurricula[0] : null,
    },
  });
});

// Update student academic profile
studentRouter.put('/profile', authenticate, validate(updateProfileSchema), (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const {
    universityId,
    campusId,
    degreeLevelId,
    majorId,
    entryYearId,
    isTrackSelected,
    selectedTrackId,
    desiredTrackIds,
    currentTermId,
    previousTermGpa,
  } = req.body;

  const idx = db.studentProfiles.findIndex(p => p.userId === userId);
  const existing = idx === -1 ? undefined : db.studentProfiles[idx];
  // A new record must be based on deliberate student input, never seed row 0.
  // Partial updates to an existing record retain unrelated academic metadata.
  const resolvedUniversityId = universityId ?? existing?.universityId;
  const resolvedCampusId = campusId ?? existing?.campusId;
  const resolvedDegreeLevelId = degreeLevelId ?? existing?.degreeLevelId;
  const resolvedMajorId = majorId ?? existing?.majorId;
  const resolvedEntryYearId = entryYearId ?? existing?.entryYearId;
  // A student must not bypass a retained historical chart by switching the
  // academic scope away and back. Unpinned onboarding remains self-service.
  if(existing?.curriculumId!=null&&!sameCurriculumScope(existing,{
    universityId:resolvedUniversityId!,campusId:resolvedCampusId!,
    degreeLevelId:resolvedDegreeLevelId!,majorId:resolvedMajorId!,entryYearId:resolvedEntryYearId!,
  })){
    return res.status(409).json({success:false,error:'نسخهٔ چارت پرونده تثبیت شده است؛ برای اصلاح دانشگاه، واحد، مقطع، رشته یا سال ورود با پشتیبانی تماس بگیرید.'});
  }
  const resolvedTermId = currentTermId ?? existing?.currentTermId ??
    db.academicTerms.find(term => term.isCurrent && term.active)?.id;
  const university = db.universities.find(row => row.id === resolvedUniversityId && row.active);
  const campus = db.campuses.find(row =>
    row.id === resolvedCampusId && row.active && row.universityId === university?.id
  );
  const degree = db.degreeLevels.find(row => row.id === resolvedDegreeLevelId && row.active);
  const major = db.majors.find(row =>
    row.id === resolvedMajorId && row.active && row.degreeLevelId === degree?.id
  );
  const entryYear = db.entryYears.find(row => row.id === resolvedEntryYearId && row.active);
  const term = db.academicTerms.find(row => row.id === resolvedTermId && row.active);
  if (!university || !campus || !degree || !major || !entryYear || !term) {
    return res.status(400).json({
      success: false,
      error: 'دانشگاه، واحد، مقطع، رشته، سال ورود و نیمسال باید معتبر و با یکدیگر سازگار باشند.',
    });
  }
  const officialTrack = isTrackSelected ?? existing?.isTrackSelected ?? false;
  const resolvedSelectedTrackId = officialTrack
    ? selectedTrackId ?? existing?.selectedTrackId : null;
  const resolvedDesiredTrackIds = desiredTrackIds ?? existing?.desiredTrackIds ?? [];
  if (officialTrack && !db.tracks.some(track =>
    track.id === resolvedSelectedTrackId && track.majorId === major.id && track.active
  )) {
    return res.status(400).json({
      success: false, error: 'گرایش رسمی باید فعال و متعلق به رشتهٔ همین پرونده باشد.',
    });
  }
  if (resolvedDesiredTrackIds.some((id: string) => !db.tracks.some(track =>
    track.id === id && track.majorId === major.id && track.active
  ))) {
    return res.status(400).json({
      success: false, error: 'گرایش‌های موردعلاقه باید به رشتهٔ انتخاب‌شده تعلق داشته باشند.',
    });
  }
  const updatedProfile: StudentAcademicProfile = {
    userId,
    universityId: university.id,
    campusId: campus.id,
    degreeLevelId: degree.id,
    majorId: major.id,
    entryYearId: entryYear.id,
    isTrackSelected: officialTrack,
    selectedTrackId: resolvedSelectedTrackId,
    desiredTrackIds: resolvedDesiredTrackIds,
    currentTermId: term.id,
    // Preserve server-managed identity and policy fields on partial profile edits.
    provinceId: existing?.campusId===campus.id?existing?.provinceId:undefined,
    studentNumber: existing?.studentNumber,
    isFinalSemesterOverride: existing&&sameCurriculumScope(existing,{universityId:university.id,
      campusId:campus.id,degreeLevelId:degree.id,majorId:major.id,entryYearId:entryYear.id})
      ?existing.isFinalSemesterOverride:undefined,
    finalSemesterNotes: existing&&sameCurriculumScope(existing,{universityId:university.id,
      campusId:campus.id,degreeLevelId:degree.id,majorId:major.id,entryYearId:entryYear.id})
      ?existing.finalSemesterNotes:undefined,
    previousTermGpa: previousTermGpa !== undefined
      ? previousTermGpa : existing?.previousTermGpa ?? null,
    updatedAt: new Date().toISOString(),
  };

  // Only the server chooses a version. An unchanged scope retains its existing pin,
  // even when that version becomes unavailable; a deliberate scope change resolves anew.
  if(existing && sameCurriculumScope(existing,updatedProfile) && existing.curriculumId!==undefined){
    updatedProfile.curriculumId=existing.curriculumId;
  }else{
    const candidates=studentCurriculumCandidates(updatedProfile,db.curricula);
    if(candidates.length===1)updatedProfile.curriculumId=candidates[0].id;
  }
  const previousProfile = idx !== -1 ? db.studentProfiles[idx] : undefined;
  if (idx !== -1) {
    db.studentProfiles[idx] = updatedProfile;
  } else {
    db.studentProfiles.push(updatedProfile);
  }

  try {
    db.save();
  } catch {
    if (previousProfile) db.studentProfiles[idx] = previousProfile;
    else db.data.studentProfiles = db.studentProfiles.filter(row => row.userId !== userId);
    return res.status(500).json({ success: false, error: 'تغییرات پروندهٔ تحصیلی ذخیره نشد.' });
  }
  res.json({ success: true, data: updatedProfile });
});

// --- Passed Courses ---
studentRouter.get('/passed-courses', authenticate, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const userPassed = db.studentPassedCourses.filter((spc) => spc.userId === userId);

  // Populate course details and compute units
  let totalUnits = 0;
  const categorySummary: Record<string, number> = {};

  const countedPassed = new Set<string>();
  const enrichedList = userPassed.map((p) => {
    const course = db.courses.find((c) => c.id === p.courseId);
    const passed = p.status !== 'FAILED' && p.status !== 'ABSENT' && (p.grade === undefined || p.grade >= 10);
    if (course && passed && !countedPassed.has(p.courseId)) {
      countedPassed.add(p.courseId);
      totalUnits += course.units;
      categorySummary[course.category] = (categorySummary[course.category] || 0) + course.units;
    }
    return {
      ...p,
      course,
    };
  });

  res.json({
    success: true,
    data: {
      passedCourses: enrichedList,
      totalUnits,
      categorySummary,
    },
  });
});

studentRouter.post('/passed-courses', authenticate, validate(addPassedCourseSchema), (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const { courseId, grade, termId, status } = req.body;

  if (!courseId) {
    return res.status(400).json({ success: false, error: 'شناسه درس مشخص نشده است.' });
  }

  if (!db.courses.some(course => course.id === courseId && course.active)) {
    return res.status(400).json({ success: false, error: 'این درس در کاتالوگ فعال وجود ندارد.' });
  }

  const existing = db.studentPassedCourses.find(
    (spc) => spc.userId === userId && spc.courseId === courseId &&
      spc.status !== 'FAILED' && spc.status !== 'ABSENT' &&
      (spc.grade === undefined || spc.grade >= 10)
  );
  if (existing) {
    return res.status(400).json({ success: false, error: 'این درس قبلاً به عنوان درس گذرانده‌شده ثبت شده است.' });
  }

  const newEntry: StudentPassedCourse = {
    id: 'spc-' + randomUUID(),
    userId,
    courseId,
    grade,
    status: status || (grade !== undefined && grade < 10 ? 'FAILED' : 'PASSED'),
    termId: termId || undefined,
    passedAt: new Date().toISOString(),
  };

  db.studentPassedCourses.push(newEntry);
  try {
    db.save();
  } catch {
    db.data.studentPassedCourses = db.studentPassedCourses.filter(row => row.id !== newEntry.id);
    return res.status(500).json({ success: false, error: 'سابقهٔ درس ذخیره نشد.' });
  }

  const course = db.courses.find((c) => c.id === courseId);
  res.json({ success: true, data: { ...newEntry, course } });
});

// Batch update passed courses
studentRouter.post('/passed-courses/batch', authenticate, validate(batchPassedCoursesSchema), (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const { courseIds, replaceAll } = req.body;

  if (!Array.isArray(courseIds)) {
    return res.status(400).json({ success: false, error: 'لیست شناسه‌های دروس باید آرایه باشد.' });
  }

  // Validate every ID before mutating the account. Never lose historical
  // failures/absences when replacing the current PASSED checklist.
  if (courseIds.length > 500 || courseIds.some((id: unknown) =>
    typeof id !== 'string' || !db.courses.some(course => course.id === id && course.active))) {
    return res.status(400).json({ success: false, error: 'فهرست دروس حاوی درس نامعتبر یا بیش از حد مجاز است.' });
  }

  // Retain the full previous attempt history for rollback if persistence fails.
  const beforeBatch = db.studentPassedCourses.slice();
  if (replaceAll) {
    const retainedPassed = new Set(courseIds);
    for (let i = db.studentPassedCourses.length - 1; i >= 0; i--) {
      const record = db.studentPassedCourses[i];
      const isPassed = record.status !== 'FAILED' && record.status !== 'ABSENT' &&
        (record.grade === undefined || record.grade >= 10);
      // Preserve grade, term and original attempt ID for each retained success.
      if (record.userId === userId && isPassed && !retainedPassed.has(record.courseId)) {
        db.studentPassedCourses.splice(i, 1);
      }
    }
  }

  const existingCourseIds = new Set(
    db.studentPassedCourses.filter((spc) => spc.userId === userId &&
      spc.status !== 'FAILED' && spc.status !== 'ABSENT' &&
      (spc.grade === undefined || spc.grade >= 10)).map((spc) => spc.courseId)
  );

  let addedCount = 0;
  for (const cid of courseIds) {
    if (!existingCourseIds.has(cid)) {
      const course = db.courses.find((c) => c.id === cid);
      if (course) {
        db.studentPassedCourses.push({
          id: 'spc-' + randomUUID(),
          userId,
          courseId: cid,
          status: 'PASSED',
          passedAt: new Date().toISOString(),
        });
        existingCourseIds.add(cid);
        addedCount++;
      }
    }
  }

  try {
    db.save();
  } catch {
    db.data.studentPassedCourses = beforeBatch;
    return res.status(500).json({ success: false, error: 'فهرست دروس گذرانده ذخیره نشد.' });
  }
  res.json({ success: true, addedCount, totalPassed: existingCourseIds.size });
});

studentRouter.delete('/passed-courses/:id', authenticate, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const idx = db.studentPassedCourses.findIndex(
    (spc) => spc.id === req.params.id && spc.userId === userId
  );
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'رکورد درس پاس‌شده یافت نشد.' });
  }

  const [removed] = db.studentPassedCourses.splice(idx, 1);
  try {
    db.save();
  } catch {
    db.studentPassedCourses.splice(idx, 0, removed);
    return res.status(500).json({ success: false, error: 'حذف سابقهٔ درس ذخیره نشد.' });
  }
  res.json({ success: true, message: 'درس با موفقیت از لیست دروس پاس‌شده حذف شد.' });
});

// The first-time wizard stores choices per account AND term. Wishlist courses are
// never counted as registered offerings, and cannot bypass academic eligibility.
function currentStudentTerm(userId: string): string | null {
  const profile = db.studentProfiles.find(row => row.userId === userId);
  return resolveActiveStudentTerm(profile?.currentTermId, db.academicTerms)?.id ?? null;
}
function curriculumForStudent(userId: string) {
  const profile = db.studentProfiles.find(row => row.userId === userId);
  if (!profile) return null;
  const matches = studentCurriculumCandidates(profile,db.curricula);
  // Never choose the first arbitrary version when two active charts conflict.
  return matches.length === 1 ? { profile, chart: matches[0] } : null;
}
// Read and write must use the same nonbinding wishlist catalog. Track rows
// must belong to an active track in the student's own major; an invalid
// official track does not silently select a replacement.
function wishlistCatalogFor(scope: NonNullable<ReturnType<typeof curriculumForStudent>>) {
  const { profile, chart } = scope;
  const activeTrackIds = new Set(db.tracks.filter(track => track.active && track.majorId === profile.majorId)
    .map(track => track.id));
  const passed = new Set(db.studentPassedCourses.filter(item => item.userId === profile.userId &&
    item.status !== 'FAILED' && item.status !== 'ABSENT' &&
    (item.grade === undefined || item.grade >= 10)).map(item => item.courseId));
  const courses = db.curriculumCourses.filter(cc =>
    cc.curriculumId === chart.id && cc.active !== false &&
    (!cc.trackId || (activeTrackIds.has(cc.trackId) &&
      (!profile.isTrackSelected || cc.trackId === profile.selectedTrackId))))
    .map(cc => {
      const course = db.courses.find(c => c.id === cc.courseId && c.active);
      return course && !passed.has(course.id)
        ? { id: course.id, name: course.name, code: course.code, units: course.units,
            category: course.category, suggestedSemester: cc.suggestedSemester } : null;
    })
    .filter((course): course is NonNullable<typeof course> => course !== null);
  return new Map(courses.map(course => [course.id, course]));
}

studentRouter.get('/wishlist/catalog', authenticate, (req: AuthenticatedRequest, res) => {
  const scope = curriculumForStudent(req.user!.id);
  if (!scope) return res.status(409).json({ success: false, error: 'برای مشاهدهٔ سبد، ابتدا پرونده و چارت تحصیلی معتبر خود را تکمیل کنید.' });
  const catalog = [...wishlistCatalogFor(scope).values()];
  catalog.sort((a, b) => Number(a.suggestedSemester || 0) - Number(b.suggestedSemester || 0) ||
    a.name.localeCompare(b.name, 'fa'));
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data: catalog });
});

studentRouter.put('/wishlist', authenticate, validate(updateWishlistSchema), (req: AuthenticatedRequest, res) => {
  const scope = curriculumForStudent(req.user!.id);
  if (!scope) return res.status(409).json({ success: false, error: 'چارت آموزشی معتبر برای حساب پیدا نشد.' });
  const courseIds: string[] = req.body.courseIds;
  const catalog = wishlistCatalogFor(scope);
  if (courseIds.some(id => !catalog.has(id))) {
    return res.status(400).json({ success: false, error: 'سبد فقط می‌تواند شامل درس‌های گذرانده‌نشدهٔ چارت همین حساب باشد.' });
  }
  const termId = currentStudentTerm(req.user!.id);
  if (!termId) return res.status(409).json({ success: false, error: 'نیمسال پروندهٔ تحصیلی معتبر نیست.' });
  const planScope = { userId: req.user!.id, termId };
  const checkedWrite = checkPlanVersion(req, res, planScope);
  if (!checkedWrite) return;
  const saved = studentPlans.write(planScope, plan => {
    plan.wishlistCourseIds = [...courseIds];
    plan.updatedAt = new Date().toISOString();
  }, checkedWrite.operation);
  if (saved.status !== 'committed') return res.status(503).json({ success: false, code: 'PLAN_WRITE_UNCONFIRMED', error: 'تأیید ذخیرهٔ سبد درس‌ها ممکن نشد؛ وضعیت برنامه را دوباره بررسی کنید.' });
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ success: true, data: { wishlistCourseIds: [...courseIds] }, planVersion: studentPlans.version(planScope) });
});

studentRouter.put('/journey', authenticate, validate(updateJourneySchema), (req: AuthenticatedRequest, res) => {
  const termId = currentStudentTerm(req.user!.id);
  if (!termId) return res.status(409).json({ success: false, error: 'نیمسال پروندهٔ تحصیلی معتبر نیست.' });
  const planScope = { userId: req.user!.id, termId };
  const checkedWrite = checkPlanVersion(req, res, planScope);
  if (!checkedWrite) return;
  const saved = studentPlans.write(planScope, plan => {
    plan.journeyStep = req.body.step;
    plan.updatedAt = new Date().toISOString();
  }, checkedWrite.operation);
  if (saved.status !== 'committed') return res.status(503).json({ success: false, code: 'PLAN_WRITE_UNCONFIRMED', error: 'تأیید ذخیرهٔ مرحلهٔ راهنما ممکن نشد؛ وضعیت برنامه را دوباره بررسی کنید.' });
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ success: true, data: { step: saved.plan.journeyStep }, planVersion: studentPlans.version(planScope) });
});

// --- Student Course Planning & Authoritative Selection ---

// Get current saved plan
studentRouter.get('/plan', authenticate, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const profile = db.studentProfiles.find((p) => p.userId === userId);
  const currentTermId = currentStudentTerm(userId);
  if (!profile || !currentTermId) {
    return res.status(409).json({ success: false, error: 'ابتدا پروندهٔ تحصیلی و نیمسال معتبر خود را تعیین کنید.' });
  }
  // GET is read-only; creating empty accounts/plans on a read is unnecessary.
  const planScope = { userId, termId: currentTermId };
  const plan = studentPlans.read(planScope);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ success: true, data: plan, planVersion: studentPlans.version(planScope) });
});

// Observe a prior operation only in the authenticated account's active term.
studentRouter.get('/plan/receipts/:operationId', authenticate, (req: AuthenticatedRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const userId = req.user!.id;
  const termId = currentStudentTerm(userId);
  const operationId = req.params.operationId;
  if (!validPlanOperationId(operationId)) return res.status(400).json({ success: false, error: 'شناسهٔ عملیات نامعتبر است.' });
  if (!termId) return res.status(409).json({ success: false, error: 'نیمسال معتبر نیست.' });
  const receipt = studentPlans.receipt({ userId, termId }, operationId);
  return res.json({ success: true, data: receipt
    ? { status: 'observed', operationId, termId, planVersion: receipt.planVersion }
    : { status: 'missing', operationId, termId } });
});

// Update whole plan (e.g. sync priorities or offerings)
studentRouter.put('/plan', authenticate, validate(updatePlanSchema), (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const { selectedOfferingIds, coursePriorities, offeringPriorities } = req.body;
  const profile = db.studentProfiles.find(p => p.userId === userId);
  const termId = currentStudentTerm(userId);
  if (!profile || !termId) {
    return res.status(409).json({ success: false, error: 'ابتدا پروندهٔ تحصیلی و نیمسال معتبر خود را مشخص کنید.' });
  }
  // Priorities and fallback section IDs are just as private and scoped as
  // primary selections. A request without selectedOfferingIds is no exception.
  const scope = curriculumForStudent(userId);
  if (!scope) {
    return res.status(409).json({ success: false, error: 'چارت فعال و یکتای این ورودی پیدا نشد؛ تنظیم آن باید بررسی شود.' });
  }
  const chartCourseIds = new Set(db.curriculumCourses.filter(link =>
    link.curriculumId === scope.chart.id && link.active !== false &&
    (!link.trackId || !profile.isTrackSelected || link.trackId === profile.selectedTrackId) &&
    db.courses.some(course => course.id === link.courseId && course.active)
  ).map(link => link.courseId));
  if (coursePriorities !== undefined) {
    const ids: string[] = Array.isArray(coursePriorities)
      ? coursePriorities : Object.keys(coursePriorities);
    if (ids.some(id => !chartCourseIds.has(id))) {
      return res.status(400).json({
        success: false, error: 'اولویت دروس فقط برای دروس فعال چارت همین حساب معتبر است.',
      });
    }
  }
  if (offeringPriorities !== undefined) {
    for (const [courseId, ids] of Object.entries(offeringPriorities) as [string, string[]][]) {
      if (!chartCourseIds.has(courseId) || ids.some(offeringId => {
        const offering = db.courseOfferings.find(row => row.id === offeringId);
        return !offering || !offering.active || offering.courseId !== courseId ||
          offering.termId !== termId || offering.campusId !== profile.campusId;
      })) {
        return res.status(400).json({
          success: false,
          error: 'اولویت گروه‌های جایگزین باید فقط به همان درس، واحد دانشگاهی و نیمسال معتبر تعلق داشته باشد.',
        });
      }
    }
  }

  if (Array.isArray(selectedOfferingIds) && selectedOfferingIds.length > 0) {
    // Reuse the exact cohort contract of the eligibility API, not the first
    // catalog chart from another campus, degree or entry year.
    const relevantOfferings = db.courseOfferings.filter(o =>
      o.termId === termId && o.campusId === profile.campusId && o.active
    );
    const report = evaluateStudentEligibility({
      studentProfile: profile,
      curriculum: scope.chart,
      curriculumCourses: db.curriculumCourses,
      allCourses: db.courses,
      tracks: db.tracks,
      academicRules: db.academicRules,
      allowFinalSemesterPrerequisiteOverride: profile.isFinalSemesterOverride === true &&
        db.academicSettings.finalSemesterRuleEnabled,
      passedCourses: db.studentPassedCourses.filter(row => row.userId === userId),
      currentOfferings: relevantOfferings,
      plannedOfferingIdsInSameTerm: selectedOfferingIds,
    });
    const byOffering = new Map(report.results.map(item => [item.offeringId, item]));
    const uniqueCourses = new Set<string>();
    const invalidIds = selectedOfferingIds.filter((id: string) => {
      const item = byOffering.get(id);
      if (!item || !item.canSelect || !item.isEligible || item.overallStatus !== 'AVAILABLE' ||
          uniqueCourses.has(item.courseId)) return true;
      uniqueCourses.add(item.courseId);
      return false;
    });
    if (invalidIds.length) {
      return res.status(400).json({
        success: false, error: 'برخی گروه‌ها متعلق به این واحد/چارت نیستند، منع آموزشی دارند یا برای یک درس تکراری‌اند.',
        invalidIds,
      });
    }
    const selectedOfferings = relevantOfferings.filter(offering =>
      selectedOfferingIds.includes(offering.id)
    );
    const collisions = detectPlanConflicts(selectedOfferings);
    if (collisions.length) {
      return res.status(409).json({
        success: false,
        error: 'برنامهٔ انتخاب‌شده تداخل قطعی ساعت کلاس یا زمان امتحان دارد؛ گروه جایگزین انتخاب کنید.',
        conflicts: collisions,
      });
    }
    // Bulk plan updates must not bypass the existing configured unit ceiling.
    // Only explicitly flagged extra-unit courses are excluded, never guessed
    // by Persian course names (Maaref policy awaits owner confirmation).
    const currentUnits = [...uniqueCourses].reduce((sum, courseId) => {
      const course = db.courses.find(row => row.id === courseId);
      return sum + (course && !course.isExtraUnit ? course.units : 0);
    }, 0);
    const maxUnits = db.calculateStudentAcademicLimits(userId).effectiveMaxUnits;
    if (currentUnits > maxUnits) {
      return res.status(400).json({
        success: false, error: `مجموع ${currentUnits} واحد از سقف تنظیم‌شدهٔ ${maxUnits} واحد بیشتر است.`,
      });
    }
  }

  const planScope = { userId, termId };
  const checkedWrite = checkPlanVersion(req, res, planScope);
  if (!checkedWrite) return;
  const saved = studentPlans.write(planScope, plan => {
    if (Array.isArray(selectedOfferingIds)) plan.selectedOfferingIds = [...selectedOfferingIds];
    if (coursePriorities !== undefined) plan.coursePriorities = structuredClone(coursePriorities);
    if (offeringPriorities !== undefined) plan.offeringPriorities = structuredClone(offeringPriorities);
    plan.updatedAt = new Date().toISOString();
  }, checkedWrite.operation);
  if (saved.status !== 'committed') return res.status(503).json({ success: false, code: 'PLAN_WRITE_UNCONFIRMED', error: 'تأیید ذخیرهٔ برنامه ممکن نشد؛ وضعیت برنامه را دوباره بررسی کنید.' });
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ success: true, data: saved.plan, planVersion: studentPlans.version(planScope) });
});
// Authoritative Add/Remove offering validation endpoint
studentRouter.post('/plan/select', authenticate, validate(planSelectSchema), (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const { offeringId, action } = req.body; // action: 'add' | 'remove'

  if (!offeringId) {
    return res.status(400).json({ success: false, error: 'شناسه گروه درسی مشخص نشده است.' });
  }

  const profile = db.studentProfiles.find((p) => p.userId === userId);
  if (!profile) {
    return res.status(400).json({ success: false, error: 'پروفایل تحصیلی دانشجو یافت نشد.' });
  }

  const currentTermId = currentStudentTerm(userId);
  if (!currentTermId) {
    return res.status(409).json({ success: false, error: 'نیمسال معتبر در پروندهٔ شما ثبت نشده است.' });
  }
  // Never create a phantom plan before academic validation has completed.
  const planScope = { userId, termId: currentTermId };
  const checkedWrite = checkPlanVersion(req, res, planScope);
  if (!checkedWrite) return;
  const plan = studentPlans.read(planScope);

  if (action === 'remove') {
    // Removing a group that was never selected is idempotent and read-only.
    if (!plan.selectedOfferingIds.includes(offeringId)) {
      const data = { action: 'removed', selectedOfferingIds: plan.selectedOfferingIds, plan };
      return res.json({ success: true, ...data, data, planVersion: studentPlans.version(planScope) });
    }
    const remainingIds = plan.selectedOfferingIds.filter(id => id !== offeringId);
    if (remainingIds.length > 0) {
      const scope = curriculumForStudent(userId);
      const selectedIds = new Set(plan.selectedOfferingIds);
      const selectedCurrentOfferings = db.courseOfferings.filter(row =>
        row.active && row.termId === currentTermId && row.campusId === profile.campusId && selectedIds.has(row.id)
      );
      // Compare only current, scoped selections. Removing stale selections must
      // still work, even if a chart no longer exists or a dependent was already blocked.
      if (scope && selectedCurrentOfferings.length > 1 && selectedCurrentOfferings.some(row => row.id === offeringId)) {
        const evaluate = (ids: string[]) => evaluateStudentEligibility({
          studentProfile: profile,
          curriculum: scope.chart,
          curriculumCourses: db.curriculumCourses,
          allCourses: db.courses,
          tracks: db.tracks,
          academicRules: db.academicRules,
          allowFinalSemesterPrerequisiteOverride: profile.isFinalSemesterOverride === true &&
            db.academicSettings.finalSemesterRuleEnabled,
          passedCourses: db.studentPassedCourses.filter(row => row.userId === userId),
          currentOfferings: selectedCurrentOfferings,
          plannedOfferingIdsInSameTerm: ids,
        }).results;
        const eligibleBefore = new Set(evaluate(plan.selectedOfferingIds)
          .filter(row => row.canSelect && row.isEligible && row.overallStatus === 'AVAILABLE')
          .map(row => row.offeringId));
        const retained = new Set(remainingIds);
        const invalidIds = evaluate(remainingIds)
          .filter(row => retained.has(row.offeringId) && eligibleBefore.has(row.offeringId) &&
            (row.overallStatus === 'BLOCKED_COREQUISITE' || row.overallStatus === 'BLOCKED_PREREQUISITE'))
          .map(row => row.offeringId);
        if (invalidIds.length > 0) {
          return res.status(409).json({
            success: false,
            error: 'حذف این گروه شرط اخذ هم‌زمانِ یک یا چند درس باقی‌مانده را نقض می‌کند. ابتدا درس وابسته را از برنامه بردارید.',
            invalidIds,
          });
        }
      }
    }
    const saved = studentPlans.write(planScope, draft => {
      draft.selectedOfferingIds = remainingIds;
      draft.updatedAt = new Date().toISOString();
    }, checkedWrite.operation);
    if (saved.status !== 'committed') return res.status(503).json({ success: false, code: 'PLAN_WRITE_UNCONFIRMED', error: 'تأیید حذف گروه ممکن نشد؛ وضعیت برنامه را دوباره بررسی کنید.' });
    const data = { action: 'removed', selectedOfferingIds: saved.plan.selectedOfferingIds, plan: saved.plan };
    return res.json({ success: true, ...data, data, planVersion: studentPlans.version(planScope) });
  }

  // Action: 'add' -> Strict Backend Eligibility & Limits Validation
  const targetOffering = db.courseOfferings.find((o) => o.id === offeringId);
  if (!targetOffering) {
    return res.status(404).json({ success: false, error: 'گروه درسی مورد نظر یافت نشد.' });
  }
  if (!targetOffering.active || targetOffering.termId !== currentTermId ||
      targetOffering.campusId !== profile.campusId) {
    return res.status(403).json({ success: false, error: 'گروه درسی خارج از نیمسال یا واحد دانشگاهی پروندهٔ شماست.' });
  }
  const scope = curriculumForStudent(userId);
  if (!scope) {
    return res.status(409).json({ success: false, error: 'چارت فعال و یکتای رشته و ورودی شما باید مشخص شود.' });
  }
  const curriculum = scope.chart;

  const relevantOfferings = db.courseOfferings.filter(
    o => o.termId === currentTermId && o.campusId === profile.campusId && o.active
  );
  const passedCourses = db.studentPassedCourses.filter((spc) => spc.userId === userId);

  const report = evaluateStudentEligibility({
    studentProfile: profile,
    curriculum,
    curriculumCourses: db.curriculumCourses,
    allCourses: db.courses,
    tracks: db.tracks,
    academicRules: db.academicRules,
    allowFinalSemesterPrerequisiteOverride: profile.isFinalSemesterOverride === true &&
      db.academicSettings.finalSemesterRuleEnabled,
    passedCourses,
    currentOfferings: relevantOfferings,
    plannedOfferingIdsInSameTerm: plan.selectedOfferingIds,
  });

  const offeringEval = report.results.find((r: any) => r.offeringId === offeringId);
  if (!offeringEval) {
    return res.status(400).json({
      success: false,
      error: 'امکان ارزیابی تطبیقی این درس وجود ندارد.',
    });
  }

  if (!offeringEval.canSelect || !offeringEval.isEligible || offeringEval.overallStatus !== 'AVAILABLE') {
    return res.status(400).json({
      success: false,
      error: `این درس غیرقابل اخذ است: ${offeringEval.primaryReason || 'پیش‌نیاز یا شرایط لازم احراز نشده است.'}`,
      details: {
        overallStatus: offeringEval.overallStatus,
        primaryReason: offeringEval.primaryReason,
        missingPrerequisites: offeringEval.missingPrerequisites,
        missingCorequisites: offeringEval.missingCorequisites,
      },
    });
  }

  // The credit ceiling and clash check both use the resulting active-term
  // schedule. A retry or section swap counts the course once, and stale
  // selections are preserved for review without consuming this term's units.
  const replacedIds = new Set(db.courseOfferings.filter(row =>
    row.courseId === targetOffering.courseId && row.id !== offeringId
  ).map(row => row.id));
  const finalIds = plan.selectedOfferingIds.filter(id => !replacedIds.has(id));
  if (!finalIds.includes(offeringId)) finalIds.push(offeringId);
  const selectedIds = new Set(finalIds);
  const finalOfferings = relevantOfferings.filter(row => selectedIds.has(row.id));
  const finalCourseIds = new Set(finalOfferings.map(row => row.courseId));
  const totalUnits = db.courses.reduce((sum, course) =>
    sum + (course.active && !course.isExtraUnit && finalCourseIds.has(course.id) ? course.units : 0), 0);
  const academicLimits = db.calculateStudentAcademicLimits(userId);
  if (totalUnits > academicLimits.effectiveMaxUnits) {
    return res.status(400).json({
      success: false,
      error: `مجموع ${totalUnits} واحد از سقف تنظیم‌شدهٔ ${academicLimits.effectiveMaxUnits} واحد بیشتر است.`,
    });
  }

  const collisions = detectPlanConflicts(finalOfferings);
  if (collisions.length) {
    return res.status(409).json({
      success: false,
      error: 'گروه انتخابی با کلاس یا امتحان برنامهٔ فعلی تداخل قطعی دارد؛ گروه جایگزین را بررسی کنید.',
      conflicts: collisions,
    });
  }

  const previous = plan.offeringPriorities?.[targetOffering.courseId] ?? [];
  if (previous[0] === offeringId &&
      finalIds.length === plan.selectedOfferingIds.length &&
      finalIds.every((id, index) => id === plan.selectedOfferingIds[index])) {
    const data = { action: 'added', selectedOfferingIds: plan.selectedOfferingIds, plan };
    return res.json({ success: true, ...data, data, planVersion: studentPlans.version(planScope) });
  }

  // Group swaps and alternative priorities are one atomic student-owned write.
  const saved = studentPlans.write(planScope, draft => {
    draft.selectedOfferingIds = finalIds;
    if (!draft.offeringPriorities) draft.offeringPriorities = {};
    draft.offeringPriorities[targetOffering.courseId] = [
      offeringId, ...previous.filter(id => id !== offeringId),
    ];
    draft.updatedAt = new Date().toISOString();
  }, checkedWrite.operation);
  if (saved.status !== 'committed') return res.status(503).json({ success: false, code: 'PLAN_WRITE_UNCONFIRMED', error: 'تأیید ثبت گروه یا جایگزین‌ها ممکن نشد؛ وضعیت برنامه را دوباره بررسی کنید.' });

  const data = { action: 'added', selectedOfferingIds: saved.plan.selectedOfferingIds, plan: saved.plan };
  res.json({ success: true, ...data, data, planVersion: studentPlans.version(planScope) });
});

