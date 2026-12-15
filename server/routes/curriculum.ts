// ============================================================================
// DARSCHYN (درس‌چین) - Curriculum Management & Rule Engine CRUD
// ============================================================================

import { Router, type RequestHandler } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { db } from '../db/database';
import {saveVisibleMutation} from '../db/persist-mutation';
import { authenticate, isRootOwner, requireAdmin, requirePermission, type AuthenticatedRequest } from '../middleware/auth';
import { sameCurriculumScope, studentCurriculumCandidates } from '../../src/domain/student-curriculum';
import { ruleScopeCourseIds, rulesBlockingAssignmentRemoval, scopedDependencyErrors } from '../../src/domain/curriculum-rule-scope';
import { readDependencySources } from '../../src/domain/course-dependency-insights';
import { validate } from '../middleware/validate';
import { createAcademicRuleSchema } from '../schemas/academic-rule';
import {
  Curriculum,
  CurriculumCourse,
  AcademicRule,
} from '../../src/types';

export const curriculumRouter = Router();

// Anonymous and ordinary student requests may read published charts only.
// A supplied Bearer token is actually verified before privileged draft access.
const optionalIdentity: RequestHandler = (req, res, next) => {
  if (!req.headers.authorization) return next();
  return authenticate(req as AuthenticatedRequest, res, next);
};
const canSeeUnpublished = (req: AuthenticatedRequest) =>
  isRootOwner(req.user) || Boolean(req.user?.roles?.includes('admin') &&
    req.user?.permissions?.includes('curriculum.manage'));

// Get full curriculum details with courses & rules
curriculumRouter.get('/', optionalIdentity, (req: AuthenticatedRequest, res) => {
  const { majorId, entryYearId } = req.query;
  let list = canSeeUnpublished(req) ? db.curricula : db.curricula.filter(c => c.status === 'active');
  if (majorId) list = list.filter((c) => c.majorId === majorId);
  if (entryYearId) list = list.filter((c) => c.entryYearId === entryYearId);
  res.json({ success: true, data: list });
});

curriculumRouter.get('/:id/full', optionalIdentity, (req: AuthenticatedRequest, res) => {
  const curriculum = db.curricula.find((c) => c.id === req.params.id);
  const profile=req.user?db.studentProfiles.find(p=>p.userId===req.user!.id):undefined;
  const pinned=curriculum?.status==='archived' && profile?.curriculumId===curriculum.id &&
    studentCurriculumCandidates(profile,db.curricula).length===1;
  if (!curriculum || (curriculum.status !== 'active' && !canSeeUnpublished(req) && !pinned)) {
    return res.status(404).json({ success: false, error: 'چارت درسی یافت نشد.' });
  }

  if(curriculum.status!=='active')res.setHeader('Cache-Control','private, no-store');
  const assignedCourses = db.curriculumCourses.filter((cc) => cc.curriculumId === curriculum.id);
  const prereqs = db.academicRules.filter((pr) => pr.curriculumId === curriculum.id && pr.relationshipType === 'PREREQUISITE');
  const coreqs = db.academicRules.filter((cr) => cr.curriculumId === curriculum.id && cr.relationshipType === 'COREQUISITE');

  // Populate course details
  const enrichedCourses = assignedCourses.map((ac) => {
    const courseDetails = db.courses.find((c) => c.id === ac.courseId);
    return {
      ...ac,
      course: courseDetails,
    };
  });

  res.json({
    success: true,
    data: {
      curriculum,
      courses: enrichedCourses,
      prerequisites: prereqs,
      corequisites: coreqs,
    },
  });
});

// Admin: Create Curriculum
curriculumRouter.post('/', authenticate, requirePermission('curriculum.manage'), (req, res) => {
  const {
    universityId,
    campusId,
    degreeLevelId,
    majorId,
    entryYearId,
    version,
    name,
    notes,
    status = 'draft',
  } = req.body;

  if (![universityId,campusId,degreeLevelId,majorId,entryYearId,name].every(
    v=>typeof v==='string' && v.trim().length>0 && v.length<=150
  )) return res.status(400).json({success:false,error:'اطلاعات اصلی چارت معتبر نیست.'});
  // New charts are ALWAYS drafts; publication must run scoped validation via PUT.
  if (status !== 'draft') return res.status(400).json({
    success:false,error:'چارت تازه ابتدا باید پیش‌نویس باشد؛ پس از افزودن دروس آن را در پنل فعال کنید.',
  });
  if (!['draft'].includes(status) ||
      (version != null && (typeof version!=='string'||version.length>48)) ||
      (notes != null && (typeof notes!=='string'||notes.length>2000))) {
    return res.status(400).json({success:false,error:'وضعیت، نسخه یا یادداشت چارت معتبر نیست.'});
  }
  if (!db.universities.some(x=>x.id===universityId&&x.active) ||
      !db.campuses.some(x=>x.id===campusId&&x.universityId===universityId&&x.active) ||
      !db.degreeLevels.some(x=>x.id===degreeLevelId&&x.active) ||
      !db.majors.some(x=>x.id===majorId&&x.degreeLevelId===degreeLevelId&&x.active) ||
      !db.entryYears.some(x=>x.id===entryYearId&&x.active)) {
    return res.status(400).json({success:false,error:'دانشگاه، واحد، مقطع، رشته یا ورودی با هم تطابق ندارند.'});
  }
  if(db.curricula.some(x=>x.campusId===campusId&&x.majorId===majorId&&
      x.degreeLevelId===degreeLevelId&&x.entryYearId===entryYearId&&x.version===(version||'1.0'))) {
    return res.status(409).json({success:false,error:'برای این ورودی، نسخهٔ چارت تکراری است.'});
  }

  const newCurriculum: Curriculum = {
    id: 'curr-' + randomUUID(),
    universityId,
    campusId,
    degreeLevelId,
    majorId,
    entryYearId,
    version: version || '1.0',
    name: name.trim(),
    notes: notes?.trim() || undefined,
    status,
    createdAt: new Date().toISOString(),
  };

  db.curricula.push(newCurriculum);
  if(saveVisibleMutation(()=>{db.curricula.pop();})!=='committed')return res.status(503).json({success:false,error:'تأیید ذخیرهٔ چارت ممکن نبود؛ ابتدا فهرست چارت‌ها را دوباره دریافت کنید.'});
  res.json({ success: true, data: newCurriculum });
});

// Admin: Clone a complete academic chart for another entry year or an explicit same-cohort revision.
// A clone is ALWAYS a draft: no demand surveys, student records, or course offerings
// are carried across cohorts. A manager must review the copied regulations.
curriculumRouter.post('/:id/clone', authenticate, requirePermission('curriculum.manage'), (req, res) => {
  const source=db.curricula.find(item=>item.id===req.params.id);
  if(!source)return res.status(404).json({success:false,error:'چارت مبدأ یافت نشد.'});
  const {entryYearId,version,name,copyRules=true,revision=false}=req.body||{};
  if(typeof entryYearId!=='string'||!entryYearId.trim()||
     typeof version!=='string'||!version.trim()||version.length>48||
     typeof name!=='string'||!name.trim()||name.length>150||
     typeof copyRules!=='boolean'||typeof revision!=='boolean'||Object.keys(req.body||{}).some(key=>
       !['entryYearId','version','name','copyRules','revision'].includes(key))) {
    return res.status(400).json({success:false,error:'ورودی، نام، نسخه یا تنظیمات کپی چارت معتبر نیست.'});
  }
  if(!db.entryYears.some(year=>year.id===entryYearId&&year.active)||
     !db.universities.some(university=>university.id===source.universityId&&university.active)||
     !db.campuses.some(campus=>campus.id===source.campusId&&campus.universityId===source.universityId&&campus.active)||
     !db.degreeLevels.some(degree=>degree.id===source.degreeLevelId&&degree.active)||
     !db.majors.some(major=>major.id===source.majorId&&major.degreeLevelId===source.degreeLevelId&&major.active)) {
    return res.status(400).json({success:false,error:'مقطع، رشته، واحد یا ورودی مقصد فعال و معتبر نیست.'});
  }
  if(revision){
    if(entryYearId!==source.entryYearId||source.status!=='active')return res.status(400).json({
      success:false,error:'نسخهٔ جایگزین فقط از چارت فعال همان ورودی ساخته می‌شود.',
    });
    if(version.trim()===source.version)return res.status(409).json({
      success:false,error:'برای نسخهٔ جایگزین، شماره نسخهٔ جدید و مستقل تعیین کنید.',
    });
  }else if(entryYearId===source.entryYearId)return res.status(400).json({
    success:false,error:'برای کپی مستقل، ورودی مقصد باید با مبدأ متفاوت باشد.',
  });
  if(db.curricula.some(chart=>chart.universityId===source.universityId&&chart.campusId===source.campusId&&
      chart.degreeLevelId===source.degreeLevelId&&chart.majorId===source.majorId&&
      chart.entryYearId===entryYearId&&chart.version===version.trim())) {
    return res.status(409).json({success:false,error:'این نسخه برای رشته، مقطع و ورودی مقصد قبلاً ثبت شده است.'});
  }
  const sourceCourses=db.curriculumCourses.filter(item=>item.curriculumId===source.id&&item.active!==false);
  if(!sourceCourses.length)return res.status(409).json({
    success:false,error:'چارت مبدأ درس فعال ندارد؛ ابتدا دروس آن را تعریف کنید.',
  });
  if(sourceCourses.some(item=>!db.courses.some(course=>course.id===item.courseId&&course.active)||
       (item.trackId&&!db.tracks.some(track=>track.id===item.trackId&&track.majorId===source.majorId&&track.active)))) {
    return res.status(409).json({success:false,error:'درس یا گرایش نامعتبر در چارت مبدأ وجود دارد؛ ابتدا اصلاح شود.'});
  }
  const rules=copyRules?db.academicRules.filter(rule=>rule.curriculumId===source.id):[];
  if(rules.some(rule=>{
    const allowed=ruleScopeCourseIds(sourceCourses,source.id,rule.trackId);
    const sources=readDependencySources(rule.expression);
    return (rule.entryYearId&&rule.entryYearId!==source.entryYearId)||
      (rule.majorId&&rule.majorId!==source.majorId)||
      (rule.trackId&&!db.tracks.some(track=>track.id===rule.trackId&&track.majorId===source.majorId&&track.active))||
      !allowed.has(rule.targetCourseId)||!sources?.length||sources.some(item=>!allowed.has(item.id));
  })) {
    return res.status(409).json({success:false,error:'قوانین مبدأ با چارت سازگار نیستند؛ پیش از کپی اصلاح کنید یا کپی قوانین را خاموش کنید.'});
  }
  if(copyRules){
    if(scopedDependencyErrors(sourceCourses,rules,source.id).length){
      return res.status(409).json({success:false,error:'چرخه یا خطای پیش‌نیاز در دامنهٔ چارت مبدأ وجود دارد؛ کپی قوانین مجاز نیست.'});
    }
  }
  const clone:Curriculum={
    ...source,id:'curr-'+randomUUID(),entryYearId,version:version.trim(),name:name.trim(),
    notes:'پیش‌نویس مستقل از چارت '+source.name+'؛ '+(revision
      ? 'نسخهٔ پیشنهادی همان ورودی؛ چارت فعال قبلی بدون تغییر باقی می‌ماند.'
      : 'قوانین و دروس نیازمند بازبینی برای ورودی جدید.'),
    status:'draft',createdAt:new Date().toISOString(),
  };
  const courseCopies:CurriculumCourse[]=sourceCourses.map(row=>({
    ...row,id:'cc-'+randomUUID(),curriculumId:clone.id,
  }));
  const ruleCopies:AcademicRule[]=rules.map(rule=>({
    ...structuredClone(rule),id:'rule-'+randomUUID(),curriculumId:clone.id,
    entryYearId:rule.entryYearId?entryYearId:rule.entryYearId,
  }));
  const auditLen=db.auditLogs.length;
  db.curricula.push(clone);
  db.curriculumCourses.push(...courseCopies);
  db.academicRules.push(...ruleCopies);
  db.auditLogs.push({
    id:'audit-chart-clone-'+randomUUID(),adminId:(req as AuthenticatedRequest).user!.id,
    action:'CURRICULUM_CLONED_DRAFT',entityType:'CURRICULUM',entityId:clone.id,
    createdAt:new Date().toISOString(),
  });
  if(saveVisibleMutation(()=>{
    db.data.curricula=db.curricula.filter(row=>row.id!==clone.id);
    db.data.curriculumCourses=db.curriculumCourses.filter(row=>row.curriculumId!==clone.id);
    db.data.academicRules=db.academicRules.filter(row=>row.curriculumId!==clone.id);
    db.auditLogs.splice(auditLen);
  })!=='committed')return res.status(503).json({success:false,error:'تأیید ذخیرهٔ کپی چارت ممکن نبود؛ ابتدا فهرست چارت‌ها را دوباره دریافت کنید.'});
  return res.status(201).json({
    success:true,data:{curriculum:clone,copiedCourses:courseCopies.length,copiedRules:ruleCopies.length},
  });
});

// Admin: Review and pin legacy profiles to the exact version they already resolve to.
curriculumRouter.post('/:id/pin-legacy-profiles',authenticate,requirePermission('curriculum.manage'),(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const chart=db.curricula.find(c=>c.id===req.params.id);
  if(!chart)return res.status(404).json({success:false,error:'چارت یافت نشد.'});
  const body=req.body||{};
  if(typeof body!=='object'||Array.isArray(body)||
    Object.keys(body).some(key=>!['mode','expectedPlan'].includes(key))||
    !['preview','apply'].includes(body.mode)||
    (body.mode==='preview'&&body.expectedPlan!==undefined)||
    (body.mode==='apply'&&(typeof body.expectedPlan!=='string'||!/^[a-f0-9]{64}$/.test(body.expectedPlan)))){
    return res.status(400).json({success:false,error:'درخواست بررسی یا تأیید تثبیت نسخه معتبر نیست.'});
  }
  const active=db.curricula.filter(c=>c.status==='active'&&sameCurriculumScope(c,chart));
  if(chart.status!=='active'||active.length!==1||active[0].id!==chart.id){
    return res.status(409).json({success:false,error:'تثبیت نسخه تنها برای چارت فعال یکتای همین حوزه مجاز است.'});
  }
  const profiles=db.studentProfiles.filter(profile=>sameCurriculumScope(profile,chart));
  const pending=profiles.filter(profile=>profile.curriculumId==null);
  const invalidPins=profiles.filter(profile=>profile.curriculumId!=null&&
    studentCurriculumCandidates(profile,db.curricula).length!==1).length;
  const duplicateProfiles=profiles.filter(profile=>db.studentProfiles.filter(row=>row.userId===profile.userId).length!==1).length;
  const plan=createHash('sha256').update(JSON.stringify([
    chart.id,chart.version,chart.universityId,chart.campusId,chart.degreeLevelId,chart.majorId,chart.entryYearId,
    profiles.map(profile=>JSON.stringify([profile.userId,profile.curriculumId??null])).sort(),
    invalidPins,duplicateProfiles,
  ])).digest('hex');
  const summary={curriculumId:chart.id,version:chart.version,pending:pending.length,
    alreadyPinned:profiles.length-pending.length-invalidPins,invalidPins,duplicateProfiles,plan};
  if(body.mode==='preview')return res.json({success:true,data:summary});
  if(body.expectedPlan!==plan||invalidPins||duplicateProfiles){
    return res.status(409).json({success:false,error:'اطلاعات پرونده‌ها تغییر کرده یا ناسازگار است؛ ابتدا پیش‌نمایش را دوباره بررسی کنید.'});
  }
  if(!pending.length)return res.json({success:true,data:{...summary,pinned:0}});
  const selected=new Set(pending);
  const updated=db.studentProfiles.map(profile=>selected.has(profile)?{...profile,curriculumId:chart.id}:profile);
  const audit={
    id:'audit-chart-pin-'+randomUUID(),adminId:(req as AuthenticatedRequest).user!.id,
    action:'CURRICULUM_LEGACY_PROFILES_PINNED',entityType:'CURRICULUM',entityId:chart.id,
    details:JSON.stringify({count:pending.length}),createdAt:new Date().toISOString(),
  };
  try{db.commitCurriculumProfilePins(updated,audit);}
  catch{
    return res.status(503).json({success:false,error:'تأیید ذخیره ممکن نبود؛ قبل از تلاش دوباره وضعیت فعلی را بررسی کنید.'});
  }
  return res.json({success:true,data:{...summary,pinned:pending.length}});
});

// Admin: Update Curriculum
curriculumRouter.put('/:id', authenticate, requirePermission('curriculum.manage'), (req, res) => {
  const idx = db.curricula.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, error: 'چارت درسی یافت نشد.' });

  const { name, version, status, majorId, entryYearId, replaceActiveId, retainExistingPins } = req.body;
  if(retainExistingPins!==undefined&&(typeof retainExistingPins!=='boolean'||replaceActiveId===undefined)){
    return res.status(400).json({success:false,error:'تأیید حفظ نسخه‌ها فقط در درخواست جایگزینی معتبر است.'});
  }
  if ((status !== undefined && !['draft','active','archived'].includes(status)) ||
      (name !== undefined && (typeof name!=='string'||!name.trim()||name.length>150)) ||
      (version !== undefined && (typeof version!=='string'||!version.trim()||version.length>48))) {
    return res.status(400).json({success:false,error:'عنوان، نسخه یا وضعیت چارت معتبر نیست.'});
  }
  const existing=db.curricula[idx];
  // Published identities must survive archival and must not be made deletable by reverting to draft.
  if(existing.status!=='draft' && (
    status==='draft' ||
    (version!==undefined && version.trim()!==existing.version) ||
    (majorId!==undefined && majorId!==existing.majorId) ||
    (entryYearId!==undefined && entryYearId!==existing.entryYearId)
  )){
    return res.status(409).json({success:false,error:'شناسهٔ نسخه، رشته و ورودی چارت منتشرشده یا آرشیوشده قابل تغییر نیست؛ پیش‌نویس مستقل بسازید.'});
  }
  // A survey owns historical cohort context; never mask its 409 integrity block
  // with a generic 400 for a newly supplied invalid major or entry year.
  if(db.demandSurveys.some(survey=>survey.curriculumId===existing.id)&&
    ((majorId&&majorId!==existing.majorId)||
     (entryYearId&&entryYearId!==existing.entryYearId)||
     (status==='archived'&&db.demandSurveys.some(survey=>
       survey.curriculumId===existing.id&&(survey.status==='OPEN'||survey.status==='DRAFT'))))) {
    return res.status(409).json({success:false,error:'این چارت سابقهٔ نیازسنجی دارد؛ تغییر حوزه یا آرشیو تا بستن نیازسنجی‌ها مجاز نیست.'});
  }
  const futureMajor=majorId||existing.majorId;
  const futureYear=entryYearId||existing.entryYearId;
  let replacement:Curriculum|undefined;
  if(replaceActiveId!==undefined){
    if(typeof replaceActiveId!=='string'||!replaceActiveId.trim()||status!=='active'||
       existing.status!=='draft'||name!==undefined||version!==undefined||majorId!==undefined||entryYearId!==undefined){
      return res.status(400).json({success:false,error:'جایگزینی فقط با پیش‌نویس آماده و شناسهٔ چارت فعال، بدون تغییر هم‌زمان مشخصات، مجاز است.'});
    }
    const sameScope=(row:Pick<Curriculum,'universityId'|'campusId'|'degreeLevelId'|'majorId'|'entryYearId'>)=>
      row.universityId===existing.universityId&&row.campusId===existing.campusId&&
      row.degreeLevelId===existing.degreeLevelId&&row.majorId===existing.majorId&&row.entryYearId===existing.entryYearId;
    const active=db.curricula.filter(chart=>chart.status==='active'&&sameScope(chart));
    if(active.length!==1||active[0].id!==replaceActiveId){
      return res.status(409).json({success:false,error:'چارت فعال این حوزه تغییر کرده یا یکتا نیست؛ اطلاعات را دوباره دریافت کنید.'});
    }
    // Replacement changes only the default chart for future profiles. Every
    // existing profile must retain an independently resolvable stored version.
    const affected=db.studentProfiles.filter(profile=>sameScope(profile)||
      profile.curriculumId===replaceActiveId||profile.curriculumId===existing.id);
    const counts=new Map<string,number>();
    for(const profile of db.studentProfiles)counts.set(profile.userId,(counts.get(profile.userId)||0)+1);
    if(affected.length&&(!retainExistingPins||affected.some(profile=>
      !sameScope(profile)||!profile.curriculumId||counts.get(profile.userId)!==1||
      studentCurriculumCandidates(profile,db.curricula).length!==1))){
      return res.status(409).json({success:false,error:'همهٔ پرونده‌های این ورودی باید نسخهٔ معتبر و یکتا داشته باشند و حفظ نسخه‌های فعلی صریحاً تأیید شود.'});
    }
    if(db.demandSurveys.some(survey=>(survey.status==='OPEN'||survey.status==='DRAFT')&&
      (survey.curriculumId===replaceActiveId||survey.curriculumId===existing.id||
       (survey.universityId===existing.universityId&&survey.campusId===existing.campusId&&
        survey.degreeLevelId===existing.degreeLevelId&&survey.majorId===existing.majorId&&
        survey.entryYearIds.includes(existing.entryYearId))))){
      return res.status(409).json({success:false,error:'پیش از جایگزینی چارت، نیازسنجی‌های باز یا پیش‌نویس این حوزه را تعیین تکلیف کنید.'});
    }
    replacement=active[0];
  }
  // Direct archival must not bypass the guarded replacement workflow or
  // leave a legacy profile or a scoped open survey without a current chart.
  if(existing.status==='active'&&status==='archived'&&(
    db.studentProfiles.some(profile=>sameCurriculumScope(profile,existing)||profile.curriculumId===existing.id)||
    db.demandSurveys.some(survey=>(survey.status==='OPEN'||survey.status==='DRAFT')&&
      (survey.curriculumId===existing.id||(
        survey.universityId===existing.universityId&&survey.campusId===existing.campusId&&
        survey.degreeLevelId===existing.degreeLevelId&&survey.majorId===existing.majorId&&
        survey.entryYearIds?.includes(existing.entryYearId)))))){
    return res.status(409).json({success:false,error:'چارت دارای پرونده یا نیازسنجی باز است؛ از مسیر جایگزینی کنترل‌شده استفاده کنید.'});
  }
  if ((majorId && !db.majors.some(m=>m.id===majorId&&m.degreeLevelId===existing.degreeLevelId&&m.active)) ||
      (entryYearId && !db.entryYears.some(y=>y.id===entryYearId&&y.active))) {
    return res.status(400).json({success:false,error:'رشته یا ورودی جدید با مقطع/چارت سازگار نیست.'});
  }
  if (db.curricula.some(other=>other.id!==existing.id&&other.universityId===existing.universityId&&
      other.campusId===existing.campusId&&other.degreeLevelId===existing.degreeLevelId&&
      other.majorId===futureMajor&&other.entryYearId===futureYear&&
      other.version===(version?.trim()||existing.version))) {
    return res.status(409).json({success:false,error:'نسخهٔ چارت برای این رشته و ورودی تکراری است.'});
  }
  if (status==='active') {
    const assigned=db.curriculumCourses.filter(link=>link.curriculumId===existing.id&&link.active!==false);
    if(!assigned.length || assigned.some(link=>!db.courses.some(course=>course.id===link.courseId&&course.active))) {
      return res.status(400).json({success:false,error:'چارت بدون درس فعال یا دارای درس نامعتبر قابل انتشار نیست.'});
    }
    const validTrack=(trackId:string|null|undefined)=>!trackId||db.tracks.some(track=>
      track.id===trackId&&track.majorId===futureMajor&&track.active);
    const rules=db.academicRules.filter(rule=>rule.curriculumId===existing.id);
    // Revalidate legacy/imported relationships before publishing; course membership alone is not enough.
    if(assigned.some(link=>!validTrack(link.trackId)) || rules.some(rule=>{
      const allowed=ruleScopeCourseIds(assigned,existing.id,rule.trackId);
      const sources=readDependencySources(rule.expression);
      return !validTrack(rule.trackId)||(rule.majorId&&rule.majorId!==futureMajor)||
        (rule.entryYearId&&rule.entryYearId!==futureYear)||!allowed.has(rule.targetCourseId)||
        !sources?.length||sources.some(source=>!allowed.has(source.id));
    })) {
      return res.status(400).json({success:false,error:'گرایش، حوزه یا روابط آموزشی چارت معتبر نیست؛ قبل از انتشار بازبینی کنید.'});
    }
    if(scopedDependencyErrors(assigned,rules,existing.id).length){
      return res.status(400).json({success:false,error:'زنجیرهٔ پیش‌نیاز یا هم‌نیاز در دامنهٔ چارت معتبر نیست؛ ابتدا قوانین را اصلاح کنید.'});
    }
    if(db.curricula.some(other=>other.id!==existing.id&&other.id!==replacement?.id&&other.status==='active'&&
        other.universityId===existing.universityId&&other.campusId===existing.campusId&&
        other.degreeLevelId===existing.degreeLevelId&&other.majorId===futureMajor&&other.entryYearId===futureYear)) {
      return res.status(409).json({success:false,error:'برای همین رشته و ورودی چارت فعال دیگری وجود دارد.'});
    }
  }
  // Existing surveys are historical records tied to a specific chart and cohort.
  // Never silently reassign that chart to another cohort or major.
  if (db.demandSurveys.some(s => s.curriculumId === req.params.id) &&
      ((majorId && majorId !== db.curricula[idx].majorId) ||
       (entryYearId && entryYearId !== db.curricula[idx].entryYearId) ||
       (status === 'archived' && db.demandSurveys.some(s =>
         s.curriculumId === req.params.id && (s.status === 'OPEN' || s.status === 'DRAFT'))))) {
    return res.status(409).json({ success: false, error: 'این چارت در نیازسنجی استفاده شده؛ تغییر حوزه یا آرشیو پیش از بستن نیازسنجی‌ها مجاز نیست.' });
  }
  const before=structuredClone(db.curricula[idx]);
  const auditLength=db.auditLogs.length;
  if (name) db.curricula[idx].name = name.trim();
  if (version) db.curricula[idx].version = version.trim();
  if (status) db.curricula[idx].status = status;
  if (majorId) db.curricula[idx].majorId = majorId;
  if (entryYearId) db.curricula[idx].entryYearId = entryYearId;

  if(replacement){
    replacement.status='archived';
    db.auditLogs.push({
      id:'audit-chart-replacement-'+randomUUID(),adminId:(req as AuthenticatedRequest).user!.id,
      action:'CURRICULUM_REPLACED',entityType:'CURRICULUM',entityId:existing.id,
      details:JSON.stringify({previousCurriculumId:replacement.id,retainedExistingPins:retainExistingPins===true}),createdAt:new Date().toISOString(),
    });
  }
  if(saveVisibleMutation(()=>{
    Object.assign(db.curricula[idx],before);
    if(replacement)replacement.status='active';
    db.auditLogs.splice(auditLength);
  })!=='committed')return res.status(503).json({success:false,error:'تأیید ذخیرهٔ تغییر چارت ممکن نبود؛ ابتدا وضعیت فعلی را دوباره دریافت کنید.'});
  res.json({ success: true, data: db.curricula[idx] });
});

// Admin: Delete Curriculum
curriculumRouter.delete('/:id', authenticate, requirePermission('curriculum.manage'), (req, res) => {
  const idx = db.curricula.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, error: 'چارت درسی یافت نشد.' });

  if (db.demandSurveys.some(s => s.curriculumId === req.params.id)) {
    return res.status(409).json({
      success: false,
      error: 'چارت دارای نیازسنجی و سابقهٔ تقاضاست. به‌جای حذف، بعد از بستن نیازسنجی آن را آرشیو کنید.',
    });
  }
  if(db.curricula[idx].status!=='draft'){
    return res.status(409).json({success:false,error:'حذف دائمی چارت منتشرشده یا آرشیوشده مجاز نیست.'});
  }
  if(db.studentProfiles.some(profile=>profile.curriculumId===req.params.id)||db.demandResponses.some(response=>response.snapshot.curriculumId===req.params.id))return res.status(409).json({success:false,error:'چارت در سوابق دانشجو ارجاع شده است و قابل حذف مستقیم نیست.'});
  // Only unused drafts can be removed. Roll back all three collections only before replacement.
  const before={
    curricula:db.data.curricula,
    curriculumCourses:db.data.curriculumCourses,
    academicRules:db.data.academicRules,
  };
  db.data.curricula=before.curricula.filter(c=>c.id!==req.params.id);
  db.data.curriculumCourses=before.curriculumCourses.filter(c=>c.curriculumId!==req.params.id);
  db.data.academicRules=before.academicRules.filter(c=>c.curriculumId!==req.params.id);
  if(saveVisibleMutation(()=>{Object.assign(db.data,before);})!=='committed')return res.status(503).json({success:false,error:'تأیید حذف پیش‌نویس ممکن نبود؛ ابتدا فهرست چارت‌ها را دوباره دریافت کنید.'});
  res.json({ success: true, message: 'چارت با موفقیت حذف شد.' });
});

// Admin: Assign Course to Curriculum
curriculumRouter.post('/:id/courses', authenticate, requirePermission('curriculum.manage'), (req, res) => {
  const curriculumId = req.params.id;
  const { courseId, trackId, suggestedSemester = 1, classification = 'MAJOR_REQUIRED', categoryOverride } = req.body;
  const curriculum = db.curricula.find(c => c.id === curriculumId);
  if (!curriculum) return res.status(404).json({success:false,error:'چارت یافت نشد.'});
  if(curriculum.status!=='draft')return res.status(409).json({success:false,error:'دروس نسخهٔ منتشرشده یا آرشیوشده قابل تغییر نیستند؛ پیش‌نویس جدید بسازید.'});
  if (typeof courseId !== 'string' || !db.courses.some(c => c.id === courseId && c.active)) {
    return res.status(400).json({ success: false, error: 'درس فعال و معتبر انتخاب کنید.' });
  }
  if(trackId!==undefined&&trackId!==null&&typeof trackId!=='string')return res.status(400).json({success:false,error:'پارامتر گرایش معتبر نیست.'});
  if (trackId && (typeof trackId !== 'string' ||
      !db.tracks.some(t => t.id === trackId && t.majorId === curriculum.majorId && t.active))) {
    return res.status(400).json({ success: false, error: 'گرایش انتخابی متعلق به رشتهٔ این چارت نیست.' });
  }
  const semester = Number(suggestedSemester);
  if (!Number.isInteger(semester) || semester < 1 || semester > 16) {
    return res.status(400).json({ success: false, error: 'ترم پیشنهادی باید یک عدد معتبر باشد.' });
  }
  if (!['MAJOR_REQUIRED','MAJOR_ELECTIVE','TRACK_REQUIRED','TRACK_ELECTIVE'].includes(classification)) {
    return res.status(400).json({ success: false, error: 'نوع درس در چارت معتبر نیست.' });
  }

  const existing = db.curriculumCourses.find(
    (cc) => cc.curriculumId === curriculumId && cc.courseId === courseId && (cc.trackId || null) === (trackId || null)
  );
  if (existing) {
    return res.status(400).json({ success: false, error: 'این درس قبلاً به این چارت/گرایش اضافه شده است.' });
  }

  const newEntry: CurriculumCourse = {
    id: 'cc-' + randomUUID(),
    curriculumId,
    courseId,
    trackId: trackId || null,
    suggestedSemester: semester,
    classification,
    categoryOverride,
    active: true,
  };

  db.curriculumCourses.push(newEntry);
  if(saveVisibleMutation(()=>{db.curriculumCourses.pop();})!=='committed')return res.status(503).json({success:false,error:'تأیید ذخیرهٔ انتساب ممکن نبود؛ ابتدا چارت را دوباره دریافت کنید.'});
  res.json({ success: true, data: newEntry });
});

// Admin: Remove Course from Curriculum
curriculumRouter.delete('/:id/courses/:courseId', authenticate, requirePermission('curriculum.manage'), (req, res) => {
  const chart=db.curricula.find(item=>item.id===req.params.id);
  if(!chart)return res.status(404).json({success:false,error:'چارت یافت نشد.'});
  if(chart.status!=='draft')return res.status(409).json({success:false,error:'دروس نسخهٔ منتشرشده یا آرشیوشده قابل حذف نیستند؛ پیش‌نویس جدید بسازید.'});
  const matches = db.curriculumCourses.filter(
    cc => cc.curriculumId === req.params.id && cc.courseId === req.params.courseId
  );
  if (!matches.length) return res.status(404).json({ success: false, error: 'درس در این چارت یافت نشد.' });
  const rawTrack=req.query.trackId;
  if(rawTrack!==undefined&&typeof rawTrack!=='string')return res.status(400).json({success:false,error:'پارامتر گرایش مبهم است.'});
  // An empty string explicitly selects common courses; omitted is legacy unique-only selection.
  const selectedTrack=typeof rawTrack==='string'?rawTrack:undefined;
  if (selectedTrack===undefined && matches.length > 1) {
    return res.status(409).json({
      success: false, error: 'این درس برای بیش از یک گرایش ثبت شده؛ گرایش را با trackId مشخص کنید تا درس اشتباه حذف نشود.',
    });
  }
  const scoped=selectedTrack===undefined?matches:matches.filter(cc=>(cc.trackId||'')===selectedTrack);
  if(scoped.length>1)return res.status(409).json({success:false,error:'انتساب تکراری در همین دامنه نیازمند بازبینی است.'});
  const assignment=scoped[0];
  if (!assignment) return res.status(404).json({ success: false, error: 'این درس برای گرایش انتخاب‌شده ثبت نشده است.' });

  if (db.demandSurveys.some(s => s.curriculumId === req.params.id && s.courseIds.includes(req.params.courseId))) {
    return res.status(409).json({
      success: false,
      error: 'این درس در نیازسنجی ثبت شده است و حذف آن می‌تواند گزارش تاریخی مدیر گروه را تخریب کند.',
    });
  }
  const before=db.data.curriculumCourses;
  const remaining=before.filter(cc=>cc.id!==assignment.id);
  if(rulesBlockingAssignmentRemoval(remaining,db.academicRules,req.params.id,req.params.courseId).length){
    return res.status(409).json({success:false,error:'حذف این انتساب یکی از پیش‌نیازها یا هم‌نیازهای همان دامنه را نامعتبر می‌کند؛ ابتدا قوانین را بازبینی کنید.'});
  }
  db.data.curriculumCourses=remaining;
  if(saveVisibleMutation(()=>{db.data.curriculumCourses=before;})!=='committed')return res.status(503).json({success:false,error:'تأیید حذف انتساب ممکن نبود؛ ابتدا چارت را دوباره دریافت کنید.'});
  res.json({ success: true, message: 'انتساب درس به چارت/گرایش حذف شد.' });
});


// Admin: List all Academic Rules
curriculumRouter.get('/rules', authenticate, requirePermission('prerequisite.manage'), (req, res) => {
  const enriched = db.data.academicRules.map(r => {
    const targetCourse = db.data.courses.find(c => c.id === r.targetCourseId);
    const curr = db.data.curricula.find(c => c.id === r.curriculumId);
    const major = db.data.majors.find(m => m.id === r.majorId);
    const track = db.data.tracks.find(t => t.id === r.trackId);
    const entryYear = db.data.entryYears.find(ey => ey.id === r.entryYearId);
    return {
      ...r,
      targetCourseName: targetCourse?.name || r.targetCourseId,
      curriculumName: curr?.name || r.curriculumId,
      majorName: major?.name || r.majorId,
      trackName: track?.name || r.trackId,
      entryYearName: entryYear?.year || r.entryYearId,
    };
  });
  res.json({ success: true, data: enriched });
});

// Admin: Add Academic Rule
curriculumRouter.post('/rules', authenticate, requirePermission('prerequisite.manage'), validate(createAcademicRuleSchema), (req, res) => {
  const {
    curriculumId,
    entryYearId,
    majorId,
    trackId,
    targetCourseId,
    relationshipType,
    expression,
    notes,
  } = req.body;

  const chart = db.curricula.find(item => item.id === curriculumId);
  if (!chart) return res.status(404).json({success:false,error:'چارت انتخابی یافت نشد.'});
  if(chart.status!=='draft')return res.status(409).json({success:false,error:'قوانین نسخهٔ منتشرشده یا آرشیوشده قابل تغییر نیستند؛ پیش‌نویس جدید بسازید.'});
  // Relationships must remain inside their chart/cohort, not be accepted
  // merely because a course exists somewhere in the global catalogue.
  if ((majorId && majorId !== chart.majorId) ||
      (entryYearId && entryYearId !== chart.entryYearId) ||
      (trackId && !db.tracks.some(track => track.id === trackId && track.majorId === chart.majorId && track.active))) {
    return res.status(400).json({ success: false, error: 'حوزهٔ قانون با چارت انتخابی مطابقت ندارد.' });
  }
  const allowedCourses = ruleScopeCourseIds(db.curriculumCourses, curriculumId, trackId);
  const sourceIds = readDependencySources(expression)?.map(source=>source.id) || [];
  if (!allowedCourses.has(targetCourseId) || !sourceIds.length ||
      sourceIds.some(id => !allowedCourses.has(id))) {
    return res.status(400).json({
      success: false,
      error: 'درس هدف و همهٔ درس‌های مرتبط باید در بخش مشترک یا گرایش انتخابی چارت حضور داشته باشند.',
    });
  }

  // A concurrent tab or another administrator may bypass the visual
  // preview; reject identical standalone edges at the API boundary too.
  if (expression.type === 'COURSE' && db.academicRules.some(rule =>
    rule.curriculumId === curriculumId &&
    rule.targetCourseId === targetCourseId &&
    rule.relationshipType === relationshipType &&
    rule.expression.type === 'COURSE' &&
    rule.expression.courseId === expression.courseId &&
    (rule.entryYearId || null) === (entryYearId || null) &&
    (rule.majorId || null) === (majorId || null) &&
    (rule.trackId || null) === (trackId || null))) {
    return res.status(409).json({ success: false, error: 'این رابطه قبلاً در همین چارت ثبت شده است.' });
  }

  // Validate the entire existing prerequisite graph plus the new edge.
  // The old recursive guard accidentally rejected valid A→B→C chains,
  // and traversed rules belonging to unrelated charts and corequisites.
  // Corequisites may be reciprocal; only prerequisites form the DAG.
  if (relationshipType === 'PREREQUISITE') {
    const candidate:AcademicRule = {
      id: 'candidate', curriculumId, targetCourseId,
      relationshipType, expression, trackId:trackId||null,
    };
    const errors=scopedDependencyErrors(db.curriculumCourses,[...db.academicRules,candidate],curriculumId,trackId);
    if(errors.length){
      return res.status(400).json({success:false,error:errors[0]});
    }
  }

  const newRule = {
    id: `rule-${randomUUID()}`,
    curriculumId,
    entryYearId: entryYearId || null,
    majorId: majorId || null,
    trackId: trackId || null,
    targetCourseId,
    relationshipType,
    expression,
    notes: notes?.trim() || undefined,
  };

  db.data.academicRules.push(newRule as any);
  if(saveVisibleMutation(()=>{db.data.academicRules.pop();})!=='committed')return res.status(503).json({success:false,error:'تأیید ذخیرهٔ قانون ممکن نبود؛ ابتدا قوانین را دوباره دریافت کنید.'});
  res.json({ success: true, data: newRule });
});

// Admin: Delete Academic Rule
curriculumRouter.delete('/rules/:ruleId', authenticate, requirePermission('prerequisite.manage'), (req, res) => {
  const idx = db.data.academicRules.findIndex((r) => r.id === req.params.ruleId);
  if (idx === -1) return res.status(404).json({ success: false, error: 'قانون یافت نشد.' });
  const chart=db.curricula.find(item=>item.id===db.academicRules[idx].curriculumId);
  if(!chart||chart.status!=='draft')return res.status(409).json({success:false,error:'قوانین نسخهٔ منتشرشده، آرشیوشده یا نامعتبر قابل حذف نیستند.'});
  const before=db.data.academicRules;
  db.data.academicRules=before.filter((_,index)=>index!==idx);
  if(saveVisibleMutation(()=>{db.data.academicRules=before;})!=='committed')return res.status(503).json({success:false,error:'تأیید حذف قانون ممکن نبود؛ ابتدا قوانین را دوباره دریافت کنید.'});
  res.json({ success: true, message: 'قانون حذف شد.' });
});