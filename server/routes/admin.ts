// ============================================================================
// DARSCHYN (درس‌چین) - Admin Stats, Backup & Reset Routes
// ============================================================================

import { Router, type Request, type Response } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { sameCurriculumScope, studentCurriculumCandidates } from '../../src/domain/student-curriculum';
import { reviewCourseEquivalence } from '../../src/domain/course-equivalence-review';
import type { StudentAcademicProfile } from '../../src/types';
import { userDirectoryXlsx } from '../utils/user-excel';
import { db } from '../db/database';
import { InvalidCatalogBackupError } from '../db/catalog-restore';
import { authenticate, requireAdmin, requirePermission, requireSuperAdmin } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { updateRoleSchema, updateAcademicSettingsSchema, overrideFinalSemesterSchema, correctStudentScopeSchema, courseEquivalenceReviewSchema, recordEquivalenceReviewSchema, equivalenceAuditDetailsSchema } from '../schemas/admin';

export const adminRouter = Router();

// Get Admin Overview Metrics

adminRouter.get('/stats', authenticate, requirePermission('admin.panel.access'), (req, res) => {
  res.json({
    success: true,
    data: {
      totalUsers: db.users.length,
      totalStudents: db.users.filter((u) => u.roles.includes('student')).length,
      totalUniversities: db.universities.length,
      totalProvinces: db.provinces.length,
      totalCampuses: db.campuses.length,
      totalDegreeLevels: db.degreeLevels.length,
      totalMajors: db.majors.length,
      totalTracks: db.tracks.length,
      totalCurricula: db.curricula.length,
      totalCourses: db.courses.length,
      totalAcademicRules: db.academicRules.length,
      totalOfferings: db.courseOfferings.length,
      totalImports: db.importBatches.length,
    },
  });
});

// Export Database Backup (without sensitive passwords)
// Backup exports contain student personal and academic records: reserved root only.
adminRouter.get('/backup', authenticate, requireSuperAdmin, (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    // Never start a downloadable response until serialization succeeds.
    const backup = db.exportBackup();
    // A private catalogue/student export must be auditable before release.
    const auditCount = db.auditLogs.length;
    db.auditLogs.push({
      id: 'audit-backup-' + randomUUID(), adminId: (req as any).user.id,
      action: 'ADMIN_BACKUP_EXPORTED', entityType: 'BACKUP', entityId: 'academic-data',
      details: 'Root downloaded a redacted academic backup.', createdAt: new Date().toISOString(),
    });
    try {
      db.save();
    } catch {
      db.auditLogs.splice(auditCount);
      return res.status(503).json({ success: false, error: 'ثبت رویداد پشتیبان‌گیری ناموفق بود.' });
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=darschyn-backup-${Date.now()}.json`);
    return res.json(backup);
  } catch {
    return res.status(500).json({ success: false, error: 'آماده‌سازی فایل پشتیبان ناموفق بود.' });
  }
});

// Restore Database Backup
// Global catalogue restoration can affect every student: reserved root only.
adminRouter.post('/restore', authenticate, requireSuperAdmin, (req, res) => {
  try {
    const backupData = req.body;
    if (!backupData || !Array.isArray(backupData.courses)) {
      return res.status(400).json({ success: false, error: 'فایل پشتیبان معتبر نمی‌باشد.' });
    }
    db.importBackup(backupData);
    res.json({
      success: true,
      message: 'فهرست آموزشی پشتیبان بازیابی شد؛ حساب‌ها، برنامه‌ها، پاسخ‌های دانشجویان و تنظیمات امنیتی فعلی تغییر نکردند.',
    });
  } catch (err: unknown) {
    // Validation errors are bad uploads, never unexpected 500 failures. Do
    // not leak filesystem paths or operational details on write errors.
    if (err instanceof InvalidCatalogBackupError) {
      return res.status(400).json({ success: false, error: err.message });
    }
    res.status(500).json({ success: false, error: 'ذخیرهٔ فایل پشتیبان ناموفق بود؛ وضعیت داده‌ها را پیش از تلاش مجدد بررسی کنید.' });
  }
});

// Reset Database to Original Seed Data
adminRouter.post('/reset-seed', authenticate, requirePermission('system.settings.manage'), (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({
      success: false,
      error: 'بازنشانی داده‌های نمونه در محیط عملیاتی به‌صورت دائمی غیرفعال است.',
    });
  }
  try {
    db.resetToSeed();
    res.json({ success: true, message: 'پایگاه داده به داده‌های آزمایشی اولیه بازنشانی شد.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: 'عملیات در حال حاضر قابل انجام نیست؛ لطفاً بعداً دوباره تلاش کنید.' });
  }
});


// Root-only export of students/managers as a genuine XLSX. The audit record
// includes filter and count, never the exported phone numbers or names.
adminRouter.get('/users/export.xlsx', authenticate, requireSuperAdmin, (req: any, res) => {
  const role = req.query.role ?? 'all';
  if (typeof role !== 'string' || !['all','student','admin','super-admin'].includes(role)) {
    return res.status(400).json({ success: false, error: 'فیلتر نقش نامعتبر است.' });
  }
  const chosen = db.users.filter(u => role === 'all' || u.roles.includes(role as 'student' | 'admin' | 'super-admin'));
  if (chosen.length > 20_000) {
    return res.status(413).json({ success: false, error: 'خروجی بزرگ است؛ ابتدا نقش کاربران را محدود کنید.' });
  }
  try {
    const profiles = new Map(db.studentProfiles.map(p => [p.userId, p.studentNumber ?? '']));
    const buffer = userDirectoryXlsx(chosen.map(u => ({
      name: u.name ?? '',
      mobile: u.mobile ?? '',
      studentNumber: profiles.get(u.id) ?? '',
      roles: (u.roles ?? []).join('، '),
      verified: u.mobileVerifiedAt ? 'تأییدشده' : 'تأییدنشده',
      permissions: (u.permissions ?? []).join('، '),
    })));
    const auditCount = db.auditLogs.length;
    db.auditLogs.push({
      id: 'audit-user-export-' + randomUUID(),
      adminId: req.user.id, action: 'USER_DIRECTORY_EXPORTED',
      entityType: 'USER', entityId: 'user-directory',
      details: JSON.stringify({ role, count: chosen.length, format: 'xlsx' }),
      createdAt: new Date().toISOString(),
    });
    try {
      db.save();
    } catch {
      db.auditLogs.splice(auditCount);
      return res.status(503).json({ success: false, error: 'ثبت رویداد خروجی کاربران ناموفق بود.' });
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="darschin-users.xlsx"');
    return res.send(buffer);
  } catch {
    return res.status(500).json({ success: false, error: 'آماده‌سازی خروجی کاربران ناموفق بود.' });
  }
});

// Super Admin: Get Users
adminRouter.get('/users', authenticate, requireSuperAdmin, (req, res) => {
  res.setHeader('Cache-Control','private, no-store');
  try {
    const safeUsers = db.users.map((u) => {
      const { password, recoveryKey, ...safe } = u;
      const profile = db.studentProfiles.find(p => p.userId === u.id);
      return {
        ...safe,
        roles: Array.isArray(safe.roles) ? safe.roles : [(safe as any).roles || 'student'],
        profile
      };
    });
    res.json({ success: true, data: safeUsers });
  } catch (err: any) {
    res.status(500).json({ success: false, error: 'عملیات در حال حاضر قابل انجام نیست؛ لطفاً بعداً دوباره تلاش کنید.' });
  }
});

// Super Admin: Update Role
adminRouter.put('/users/:id/role', authenticate, requireSuperAdmin, validate(updateRoleSchema), (req, res) => {
  try {
    const { role } = req.body;
    if (!['student', 'admin'].includes(role)) {
      return res.status(400).json({ success: false, error: 'نقش انتخاب‌شده نامعتبر است.' });
    }
    const u = db.users.find((x) => x.id === req.params.id);
    if (!u) return res.status(404).json({ success: false, error: 'کاربر مورد نظر یافت نشد.' });
    if (u.id === 'usr-super' || u.roles?.includes('super-admin')) {
      return res.status(403).json({ success: false, error: 'تغییر نقش مدیر ارشد اصلی سامانه امکان‌پذیر نیست.' });
    }
    if(u.staffAccessRequest||u.staffTitle)return res.status(409).json({success:false,error:'نقش حساب غیردانشجویی از مسیر بررسی دسترسی تعیین می‌شود.'});
    u.roles = role === 'admin' ? ['admin', 'student'] : ['student'];
    if (role === 'student') {
      // A demoted student must never retain administrative data grants.
      u.permissions = [];
      u.demandScopes = [];
    }
    // Invalidate previously issued tokens at every role transition.
    u.sessionVersion = (u.sessionVersion ?? 0) + 1;
    db.save();
    res.json({ success: true, message: 'نقش کاربر با موفقیت به‌روزرسانی شد.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: 'عملیات در حال حاضر قابل انجام نیست؛ لطفاً بعداً دوباره تلاش کنید.' });
  }
});



adminRouter.get('/audit-logs', authenticate, requireSuperAdmin, (req, res) => {
  res.json({ success: true, data: db.auditLogs || [] });
});

adminRouter.get('/error-logs', authenticate, requireSuperAdmin, (req, res) => {
  res.json({ success: true, data: db.errorLogs || [] });
});

adminRouter.get('/academic-settings', authenticate, requirePermission('academic-policy.manage'), (req, res) => {
  res.json({ success: true, data: db.academicSettings });
});

adminRouter.put('/academic-settings', authenticate, requirePermission('academic-policy.manage'), validate(updateAcademicSettingsSchema), (req, res) => {
  try {
    const {
      normalMinUnits,
      normalMaxUnits,
      gpaBonusThreshold,
      gpaBonusMaxUnits,
      summerMinUnits,
      summerMaxUnits,
      finalSemesterMaxUnits,
      finalSemesterThresholdUnits,
      finalSemesterRuleEnabled,
    } = req.body;

    const current = db.academicSettings;
    const updated = {
      ...current,
      normalMinUnits: Number(normalMinUnits) || current.normalMinUnits,
      normalMaxUnits: Number(normalMaxUnits) || current.normalMaxUnits,
      gpaBonusThreshold: Number(gpaBonusThreshold) || current.gpaBonusThreshold,
      gpaBonusMaxUnits: Number(gpaBonusMaxUnits) || current.gpaBonusMaxUnits,
      summerMinUnits: Number(summerMinUnits) || current.summerMinUnits,
      summerMaxUnits: Number(summerMaxUnits) || current.summerMaxUnits,
      finalSemesterMaxUnits: Number(finalSemesterMaxUnits) || current.finalSemesterMaxUnits,
      finalSemesterThresholdUnits: Number(finalSemesterThresholdUnits) || current.finalSemesterThresholdUnits,
      finalSemesterRuleEnabled: finalSemesterRuleEnabled !== undefined ? Boolean(finalSemesterRuleEnabled) : current.finalSemesterRuleEnabled,
    };

    db.academicSettings = updated;
    
    if (db.auditLogs) {
      db.auditLogs.unshift({
        id: `audit-${Date.now()}`,
        adminId: (req as any).user?.id || 'admin',
        action: 'UPDATE_ACADEMIC_SETTINGS',
        entityType: 'AcademicPolicySettings',
        entityId: 'global',
        details: JSON.stringify(updated),
        createdAt: new Date().toISOString(),
      });
    }

    res.json({ success: true, data: db.academicSettings, message: 'تنظیمات آیین‌نامه آموزشی با موفقیت به‌روزرسانی شد.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: 'عملیات در حال حاضر قابل انجام نیست؛ لطفاً بعداً دوباره تلاش کنید.' });
  }
});

// Get detailed list of students and their final-semester eligibility
adminRouter.get('/students-overview', authenticate, requireSuperAdmin, (req, res) => {
  try {
    const studentUsers = db.users.filter((u) => u.roles.includes('student'));
    const list = studentUsers.map((u) => {
      const profile = db.studentProfiles.find((p) => p.userId === u.id);
      const limits = db.calculateStudentAcademicLimits(u.id);
      const major = profile ? db.majors.find((m) => m.id === profile.majorId) : null;
      return {
        userId: u.id,
        name: u.name,
        mobile: u.mobile,
        majorName: major?.name || 'تعیین‌نشده',
        profile,
        limits,
      };
    });
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, error: 'عملیات در حال حاضر قابل انجام نیست؛ لطفاً بعداً دوباره تلاش کنید.' });
  }
});

// Read-only context for the root review workspace. Never return raw audit details,
 // credentials, unrelated students' attempts, or unscoped course catalogues.
adminRouter.get('/students/:userId/equivalence-context',authenticate,requireSuperAdmin,(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const userId=req.params.userId;
  const profiles=db.studentProfiles.filter(profile=>profile.userId===userId);
  if(!db.users.some(user=>user.id===userId&&user.roles.includes('student'))||!profiles.length)
    return res.status(404).json({success:false,error:'پروندهٔ دانشجو یافت نشد.'});
  if(profiles.length!==1)return res.status(409).json({success:false,error:'پروندهٔ یکتا نیست.'});
  const profile=profiles[0];
  const sources=studentCurriculumCandidates(profile,db.curricula);
  if(!profile.curriculumId||sources.length!==1)return res.status(409).json({success:false,error:'نسخهٔ مبدأ تثبیت‌شده و معتبر لازم است.'});
  const source=sources[0];
  const active=db.curricula.filter(chart=>chart.status==='active');
  const targets=active.filter(chart=>chart.id!==source.id&&
    active.filter(other=>sameCurriculumScope(other,chart)).length===1&&
    db.curricula.filter(other=>other.id===chart.id).length===1);
  const targetId=req.query.targetCurriculumId;
  if(targetId!==undefined&&(typeof targetId!=='string'||!targetId.trim()||targetId.length>150))
    return res.status(400).json({success:false,error:'شناسهٔ مقصد معتبر نیست.'});
  const target=targets.find(chart=>chart.id===targetId);
  if(targetId!==undefined&&!target)return res.status(409).json({success:false,error:'چارت مقصد فعال و یکتا نیست.'});
  const chartSummary=(chart:typeof source)=>({id:chart.id,name:chart.name,version:chart.version,status:chart.status,
    universityId:chart.universityId,campusId:chart.campusId,degreeLevelId:chart.degreeLevelId,
    majorId:chart.majorId,entryYearId:chart.entryYearId});
  const commonIds=(id:string)=>new Set(db.curriculumCourses.filter(row=>row.curriculumId===id&&row.active!==false&&!row.trackId).map(row=>row.courseId));
  const sourceCommon=commonIds(source.id);
  const targetCommon=target?commonIds(target.id):new Set<string>();
  const courseSummary=(course:typeof db.courses[number])=>({id:course.id,code:course.code,name:course.name,
    units:course.units,practicalUnits:course.practicalUnits??0,category:course.category,isExtraUnit:!!course.isExtraUnit,active:course.active});
  const courses=new Map(db.courses.map(course=>[course.id,course]));
  const attempts=db.studentPassedCourses.filter(attempt=>attempt.userId===userId).map(attempt=>{
    const course=courses.get(attempt.courseId);
    return {id:attempt.id,courseId:attempt.courseId,grade:attempt.grade??null,status:attempt.status??null,
      passedAt:attempt.passedAt,sourceCommon:sourceCommon.has(attempt.courseId),course:course?courseSummary(course):null};
  });
  const auditRows=db.auditLogs.filter(row=>row.entityId===userId&&row.entityType==='StudentAcademicProfile'&&
    row.action==='COURSE_EQUIVALENCE_REVIEW_RECORDED').sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
  const history=[];
  let invalidHistoryCount=0;
  for(const audit of auditRows){
    try{
      const parsed=equivalenceAuditDetailsSchema.safeParse(JSON.parse(audit.details||''));
      if(!parsed.success){invalidHistoryCount++;continue;}
      if(history.length<100){
        const {plan,...review}=parsed.data;
        history.push({id:'review-'+createHash('sha256').update(audit.id).digest('hex'),createdAt:audit.createdAt,...review});
      }
    }catch{invalidHistoryCount++;}
  }
  return res.json({success:true,data:{source:chartSummary(source),targets:targets.map(chartSummary),
    target:target?chartSummary(target):null,attempts,
    targetCourses:db.courses.filter(course=>targetCommon.has(course.id)&&course.active).map(courseSummary),
    history,historyTruncated:auditRows.length-invalidHistoryCount>history.length,invalidHistoryCount,
    creditsGranted:0,requiresHumanApproval:true}});
});

// Screening and referral recording never grant credit or migrate a profile.
function handleEquivalenceReview(req:Request,res:Response,record:boolean){
  res.setHeader('Cache-Control','private, no-store');
  const userId=req.params.userId;
  const profiles=db.studentProfiles.filter(profile=>profile.userId===userId);
  if(!db.users.some(user=>user.id===userId&&user.roles.includes('student'))||!profiles.length)
    return res.status(404).json({success:false,error:'پروندهٔ دانشجو یافت نشد.'});
  if(profiles.length!==1)return res.status(409).json({success:false,error:'پروندهٔ یکتا نیست.'});
  const profile=profiles[0];
  const sources=studentCurriculumCandidates(profile,db.curricula);
  const targets=db.curricula.filter(chart=>chart.id===req.body.targetCurriculumId&&chart.status==='active');
  if(!profile.curriculumId||sources.length!==1||targets.length!==1||sources[0].id===targets[0].id||
    db.curricula.filter(chart=>chart.status==='active'&&sameCurriculumScope(chart,targets[0])).length!==1){
    return res.status(409).json({success:false,error:'نسخهٔ مبدأ تثبیت‌شده و مقصد فعال و یکتا باید متفاوت و معتبر باشند.'});
  }
  const result=reviewCourseEquivalence({profile,source:sources[0],target:targets[0],assignments:db.curriculumCourses,
    courses:db.courses,attempts:db.studentPassedCourses,proposals:req.body.proposals});
  const actorId=(req as import('../middleware/auth').AuthenticatedRequest).user!.id;
  // Bind the review to the exact profile, published versions, proposed mappings,
  // recorded attempts and catalogue definitions. A changed input requires a new review.
  const byId=<T extends {id:string}>(rows:readonly T[])=>[...rows].sort((a,b)=>a.id.localeCompare(b.id));
  const assignments=db.curriculumCourses.filter(row=>row.curriculumId===sources[0].id||row.curriculumId===targets[0].id);
  const ownAttempts=db.studentPassedCourses.filter(row=>row.userId===userId);
  const relevantIds=new Set([...assignments.map(row=>row.courseId),...ownAttempts.map(row=>row.courseId)]);
  const proposals=[...req.body.proposals].sort((a,b)=>a.sourceAttemptId.localeCompare(b.sourceAttemptId)||a.targetCourseId.localeCompare(b.targetCourseId));
  const plan=createHash('sha256').update(JSON.stringify([actorId,userId,profile,sources[0],targets[0],
    byId(assignments),byId(ownAttempts),byId(db.courses.filter(course=>relevantIds.has(course.id))),proposals])).digest('hex');
  if(!record)return res.json({success:true,data:{...result,plan}});
  // Only fully reviewable explicit proposals may be recorded for referral.
  // This is a review history, not formal academic approval or a transcript entry.
  if(req.body.expectedPlan!==plan||!result.rows.length||result.reviewableCount!==result.rows.length){
    return res.status(409).json({success:false,error:'پیشنهادها نیازمند بررسی یا پیش‌نمایش تازه هستند؛ ثبت ارجاع مجاز نیست.'});
  }
  const auditId='audit-equivalence-referral-'+plan;
  if(db.auditLogs.some(row=>row.id===auditId)){
    return res.status(409).json({success:false,error:'این پیش‌نمایش قبلاً ثبت شده است.'});
  }
  const createdAt=new Date().toISOString();
  try{
    db.commitAcademicAudit({
      id:auditId,adminId:actorId,action:'COURSE_EQUIVALENCE_REVIEW_RECORDED',
      entityType:'StudentAcademicProfile',entityId:userId,createdAt,
      details:JSON.stringify({sourceCurriculumId:sources[0].id,sourceVersion:sources[0].version,
        targetCurriculumId:targets[0].id,targetVersion:targets[0].version,
        disposition:req.body.disposition,plan,proposals,creditsGranted:0}),
    });
  }catch{
    return res.status(503).json({success:false,error:'ثبت نتیجهٔ بررسی تأیید نشد؛ وضعیت تاریخچه را بررسی کنید.'});
  }
  return res.json({success:true,data:{reviewId:auditId,disposition:req.body.disposition,creditsGranted:0,requiresHumanApproval:true}});
}
adminRouter.post('/students/:userId/equivalence-preview',authenticate,requireSuperAdmin,
  validate(courseEquivalenceReviewSchema),(req,res)=>handleEquivalenceReview(req,res,false));
adminRouter.post('/students/:userId/equivalence-review',authenticate,requireSuperAdmin,
  validate(recordEquivalenceReviewSchema),(req,res)=>handleEquivalenceReview(req,res,true));

// Root-reviewed correction of erroneous initial affiliation, not an academic transfer.
adminRouter.post('/students/:userId/scope-correction',authenticate,requireSuperAdmin,validate(correctStudentScopeSchema),(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const {userId}=req.params;
  const {mode,targetCurriculumId,reason,expectedPlan}=req.body;
  const user=db.users.find(row=>row.id===userId&&row.roles.includes('student'));
  const profiles=db.studentProfiles.filter(row=>row.userId===userId);
  if(!user||!profiles.length)return res.status(404).json({success:false,error:'پروندهٔ دانشجو یافت نشد.'});
  if(profiles.length!==1)return res.status(409).json({success:false,error:'پروندهٔ تکراری نیازمند بررسی جداگانه است.'});
  const profile=profiles[0];
  const target=db.curricula.find(row=>row.id===targetCurriculumId&&row.status==='active');
  if(!target||db.curricula.filter(row=>row.status==='active'&&sameCurriculumScope(row,target)).length!==1||
    !db.universities.some(row=>row.id===target.universityId&&row.active)||
    !db.campuses.some(row=>row.id===target.campusId&&row.universityId===target.universityId&&row.active)||
    !db.degreeLevels.some(row=>row.id===target.degreeLevelId&&row.active)||
    !db.majors.some(row=>row.id===target.majorId&&row.degreeLevelId===target.degreeLevelId&&row.active)||
    !db.entryYears.some(row=>row.id===target.entryYearId&&row.active)){
    return res.status(409).json({success:false,error:'چارت مقصد و محدودهٔ فعال و یکتای آن معتبر نیست.'});
  }
  if(sameCurriculumScope(profile,target))return res.status(409).json({success:false,error:'این عملیات برای تغییر نسخه در همان محدوده مجاز نیست.'});
  const blockers={
    courseAttempts:db.studentPassedCourses.filter(row=>row.userId===userId).length,
    plans:(db.data.studentPlans||[]).filter(row=>row.userId===userId).length,
    demandResponses:db.demandResponses.filter(row=>row.userId===userId).length,
    studentNumber:!!profile.studentNumber,
  };
  const allowed=!blockers.courseAttempts&&!blockers.plans&&!blockers.demandResponses&&!blockers.studentNumber;
  const actorId=(req as import('../middleware/auth').AuthenticatedRequest).user!.id;
  const scope=(row:Pick<StudentAcademicProfile,'universityId'|'campusId'|'degreeLevelId'|'majorId'|'entryYearId'>)=>({
    universityId:row.universityId,campusId:row.campusId,degreeLevelId:row.degreeLevelId,
    majorId:row.majorId,entryYearId:row.entryYearId,
  });
  const from={...scope(profile),curriculumId:profile.curriculumId??null};
  const to={...scope(target),curriculumId:target.id,version:target.version};
  const plan=createHash('sha256').update(JSON.stringify([actorId,userId,profile,to,reason,blockers])).digest('hex');
  const summary={from,to,blockers,allowed,plan,clearsTrackAndPolicy:true};
  if(mode==='preview')return res.json({success:true,data:summary});
  if(!allowed||expectedPlan!==plan)return res.status(409).json({success:false,error:'پیش‌نمایش تغییر کرده یا پرونده دارای سابقه است؛ اصلاح مستقیم مجاز نیست.'});
  const updated:StudentAcademicProfile={...profile,...scope(target),curriculumId:target.id,
    provinceId:undefined,isTrackSelected:false,selectedTrackId:null,desiredTrackIds:[],
    previousTermGpa:null,isFinalSemesterOverride:undefined,finalSemesterNotes:undefined,
    updatedAt:new Date().toISOString()};
  try{
    db.commitCurriculumProfilePins(db.studentProfiles.map(row=>row===profile?updated:row),{
      id:'audit-scope-correction-'+randomUUID(),adminId:actorId,action:'STUDENT_SCOPE_CORRECTED',
      entityType:'StudentAcademicProfile',entityId:userId,details:JSON.stringify({from,to,reason}),
      createdAt:updated.updatedAt,
    });
  }catch{
    return res.status(503).json({success:false,error:'نتیجهٔ ذخیره تأیید نشد؛ پیش از تلاش دوباره وضعیت پرونده را بررسی کنید.'});
  }
  return res.json({success:true,data:{from,to,corrected:true}});
});

// Admin override for student final-semester status
adminRouter.put('/students/:userId/final-semester-override', authenticate, requireSuperAdmin, validate(overrideFinalSemesterSchema), (req, res) => {
  try {
    const { userId } = req.params;
    const { isFinalSemesterOverride, finalSemesterNotes } = req.body;

    let profile = db.studentProfiles.find((p) => p.userId === userId);
    if (!profile) {
      return res.status(404).json({ success: false, error: 'پروفایل تحصیلی دانشجو یافت نشد.' });
    }

    // Persist profile and audit entry together. Previously the audit was
    // appended AFTER db.save(), so an override could survive without an audit.
    const previous = {
      isFinalSemesterOverride: profile.isFinalSemesterOverride,
      finalSemesterNotes: profile.finalSemesterNotes,
      updatedAt: profile.updatedAt,
    };
    const priorAuditLogs = db.auditLogs.slice();
    const changedAt = new Date().toISOString();
    profile.isFinalSemesterOverride = isFinalSemesterOverride;
    profile.finalSemesterNotes = finalSemesterNotes || '';
    profile.updatedAt = changedAt;
    db.auditLogs.unshift({
      id: `audit-${randomUUID()}`,
      adminId: (req as any).user?.id || 'admin',
      action: 'UPDATE_FINAL_SEMESTER_OVERRIDE',
      entityType: 'StudentAcademicProfile',
      entityId: userId,
      // Keep potentially sensitive free-text notes out of audit detail strings.
      details: JSON.stringify({
        previousOverride: previous.isFinalSemesterOverride ?? null,
        isFinalSemesterOverride,
        notesUpdated: finalSemesterNotes !== undefined,
      }),
      createdAt: changedAt,
    });
    try {
      db.save();
    } catch {
      profile.isFinalSemesterOverride = previous.isFinalSemesterOverride;
      profile.finalSemesterNotes = previous.finalSemesterNotes;
      profile.updatedAt = previous.updatedAt;
      db.data.auditLogs = priorAuditLogs;
      return res.status(500).json({
        success: false,
        error: 'ذخیرهٔ وضعیت ترم آخری انجام نشد؛ دوباره تلاش کنید.',
      });
    }
    const updatedLimits = db.calculateStudentAcademicLimits(userId);

    res.json({
      success: true,
      message: 'مجوز ترم آخری دانشجو با موفقیت ثبت شد.',
      data: { profile, limits: updatedLimits },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: 'عملیات در حال حاضر قابل انجام نیست؛ لطفاً بعداً دوباره تلاش کنید.' });
  }
});

adminRouter.get('/diagnostics', authenticate, requireSuperAdmin, (req, res) => {
  const memoryUsage = process.memoryUsage();
  res.json({
    success: true,
    data: {
      status: 'HEALTHY',
      uptimeSeconds: Math.floor(process.uptime()),
      databaseStats: {
        users: db.users.length,
        provinces: db.provinces.length,
        campuses: db.campuses.length,
        degreeLevels: db.degreeLevels.length,
        majors: db.majors.length,
        tracks: db.tracks.length,
        entryYears: db.entryYears.length,
        terms: db.academicTerms.length,
        curricula: db.curricula.length,
        courses: db.courses.length,
        curriculumCourses: db.curriculumCourses.length,
        academicRules: db.academicRules.length,
        
        offerings: db.courseOfferings.length,
        studentProfiles: db.studentProfiles.length,
        passedCourses: db.studentPassedCourses.length,
        supportTickets: db.supportTickets.length,
        bugReports: db.bugReports.length,
        auditLogs: db.auditLogs.length,
        errorLogs: db.errorLogs.length,
      },
      memory: {
        rssMb: Math.round(memoryUsage.rss / 1024 / 1024),
        heapTotalMb: Math.round(memoryUsage.heapTotal / 1024 / 1024),
        heapUsedMb: Math.round(memoryUsage.heapUsed / 1024 / 1024),
      },
      nodeVersion: process.version,
      platform: process.platform,
      serverTime: new Date().toISOString(),
    },
  });
});
