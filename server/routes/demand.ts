import { Router } from 'express';
import { preflightMultiCohortPlan, MAX_MULTI_COHORTS, MAX_MULTI_COHORT_DRAFTS_PER_SCOPE, type MultiCohortDraft } from '../../src/domain/demand-multi-cohort';
import { aggregateDemand, validAggregateSelection, DEMAND_AGGREGATE_MAX } from '../../src/domain/demand-aggregate';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '../db/database';
import { authenticate, isRootOwner, type AuthenticatedRequest } from '../middleware/auth';
import { exportDemandCsv, exportDemandSummaryCsv, exportDemandQuestionSummaryCsv, exportDemandAnswersCsv, managerCanAccessDemand, summarizeDemand, validDemandWindow } from '../../src/domain/course-demand';
import { demandDependencyReport } from '../../src/domain/demand-dependency';
import { parseDemandQuestions, validateDemandAnswers } from '../../src/domain/demand-form';
import type { DemandResponse, DemandSurvey } from '../../src/types';
import { demandChoicesMatchCohortCharts, previewDemandAudience, resolveDemandCohortCharts, demandSurveyMatchesStudent, demandResponseMatchesBinding } from '../../src/domain/demand-cohort-charts';
import { demandParticipants, demandGroupParticipants, DEMAND_PARTICIPANT_EXPORT_MAX } from '../../src/domain/demand-participants';
import { studentDemandSurvey, type StudentDemandSurvey } from '../../src/domain/student-demand-survey';
import { activeDemandTrackIds } from '../../src/domain/demand-catalog';

export const demandRouter = Router();
demandRouter.use(authenticate);
demandRouter.use((_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); });

const identifier = z.string().trim().min(1).max(120);
const surveySchema = z.object({
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().max(1000).default(''),
  targetTermId: identifier,
  universityId: identifier,
  campusId: identifier,
  degreeLevelId: identifier,
  majorId: identifier,
  curriculumId: identifier,
  entryYearIds: z.array(identifier).max(30).default([]),
  // One academic cohort and at most one chosen track per survey.
  trackIds: z.array(identifier).max(1).default([]),
  courseIds: z.array(identifier).min(1).max(100),
  recommendedMinimumByCourse: z.record(z.string(), z.number().int().min(0).max(500)).default({}),
  questions: z.array(z.unknown()).max(20).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
}).strict();
const responseSchema = z.object({
  courseIds: z.array(identifier).max(100),
  studentNumber: z.string().trim().regex(/^[0-9۰-۹٠-٩]{6,20}$/),
  anticipatedGraduation: z.enum(['YES', 'NO', 'UNKNOWN']),
  answers: z.record(z.string(),z.union([z.string(),z.array(z.string())])).optional(),
}).strict();
const statusSchema = z.object({ status: z.enum(['OPEN','CLOSED','ARCHIVED']) }).strict();
/** Editing questions and schedule is permitted only before the first public opening. */
const draftUpdateSchema = z.object({
  title:z.string().trim().min(5).max(160),
  targetTermId:identifier.optional(),
  courseIds:z.array(identifier).min(1).max(100).optional(),
  recommendedMinimumByCourse:z.record(z.string(),z.number().int().min(0).max(500)).optional(),
  description:z.string().trim().max(1000),
  questions:z.array(z.unknown()).max(20),
  startsAt:z.string().datetime().nullable().optional(),
  endsAt:z.string().datetime().nullable().optional(),
}).strict();
const fresh = () => new Date().toISOString();
const failure = (res: any, code: number, error: string) => res.status(code).json({ success: false, error });
function scopeStudent(req: AuthenticatedRequest, survey: DemandSurvey) {
  const profile = db.studentProfiles.find(x => x.userId === req.user!.id);
  return !!profile&&demandSurveyMatchesStudent(survey,profile,db.curricula,db.entryYears);
}
function ownResponse(req:AuthenticatedRequest,survey:DemandSurvey) {
  return db.demandResponses.find(row=>row.surveyId===survey.id&&row.userId===req.user!.id);
}
function mayManageDemand(
  req: AuthenticatedRequest,
  survey: Pick<DemandSurvey, 'campusId'|'degreeLevelId'|'majorId'>,
  exportPersonal = false,
): boolean {
  return isRootOwner(req.user) || managerCanAccessDemand(req.user!, survey, exportPersonal);
}
const getSurvey = (id: string) => db.demandSurveys.find(s => s.id === id);
function isOpen(survey: DemandSurvey) {
  const now = Date.now();
  return survey.status === 'OPEN' &&
    (!survey.startsAt || Date.parse(survey.startsAt) <= now) &&
    (!survey.endsAt || Date.parse(survey.endsAt) >= now);
}
function audit(adminId: string, action: string, entityId: string) {
  db.auditLogs.push({
    id: 'audit-demand-' + randomUUID(), adminId, action,
    entityType: 'DEMAND_SURVEY', entityId, createdAt: fresh(),
  });
}

type SurveyCatalogScope = Pick<DemandSurvey, 'universityId' | 'campusId' | 'degreeLevelId' |
  'majorId' | 'targetTermId' | 'curriculumId' | 'entryYearIds' | 'trackIds' | 'courseIds' |
  'recommendedMinimumByCourse'>;

function resolveStoredDemandChart(x: SurveyCatalogScope, requireActiveChart: boolean) {
  return resolveDemandCohortCharts(x, x.curriculumId && x.entryYearIds.length === 1
    ? [{entryYearId:x.entryYearIds[0], curriculumId:x.curriculumId}]
    : [], db.curricula, db.entryYears, requireActiveChart);
}

// Keep the live single-cohort schema, while sharing the per-cohort course policy.
function surveyChoicesMatchChart(x: SurveyCatalogScope, chart: ReturnType<typeof resolveStoredDemandChart>) {
  return chart.ok === true && demandChoicesMatchCohortCharts(chart.chartsByCohort,
    [{entryYearId:x.entryYearIds[0], courseIds:x.courseIds, recommendedMinimumByCourse:x.recommendedMinimumByCourse}],
    db.curriculumCourses, db.courses, x.trackIds, activeDemandTrackIds(db.tracks,x.majorId));
}

function hasUniqueDemandTerm(id: string): boolean {
  // A repeated identity cannot reliably identify the requested academic term.
  return db.academicTerms.filter(term => term.id === id).length === 1;
}

// Draft preparation can use an unpublished chart; student-facing publication cannot.
function surveyCatalogError(x: SurveyCatalogScope, requireActiveChart: boolean): string | undefined {
  const validScope = db.universities.some(u => u.id === x.universityId && u.active) &&
    db.campuses.some(c => c.id === x.campusId && c.universityId === x.universityId && c.active) &&
    db.degreeLevels.some(d => d.id === x.degreeLevelId && d.active) &&
    db.majors.some(m => m.id === x.majorId && m.degreeLevelId === x.degreeLevelId && m.active) &&
    hasUniqueDemandTerm(x.targetTermId);
  if (!validScope || !x.curriculumId) return requireActiveChart
    ? 'انتشار فقط با چارت فعال و نیمسال معتبر همین حوزه ممکن است.'
    : 'حوزه آموزشی، نیمسال یا چارت هدف معتبر نیست.';
  // The live schema still supports one binding. Do not turn on multi-cohort writes here.
  const activeTrackIds=activeDemandTrackIds(db.tracks,x.majorId);
  if (x.entryYearIds.length !== 1 ||
      x.trackIds.some(id => !activeTrackIds.has(id))) {
    return 'ورودی یا گرایش خارج از حوزهٔ چارت است.';
  }
  const resolved = resolveStoredDemandChart(x,requireActiveChart);
  if (resolved.ok === false) {
    if (resolved.reason === 'cohort-unavailable') return 'ورودی یا گرایش خارج از حوزهٔ چارت است.';
    return requireActiveChart
      ? 'انتشار فقط با چارت فعال و نیمسال معتبر همین حوزه ممکن است.'
      : 'حوزه آموزشی، نیمسال یا چارت هدف معتبر نیست.';
  }
  if (!surveyChoicesMatchChart(x,resolved)) {
    return 'درس‌های نیازسنجی باید یکتا و متعلق به چارت فعال باشند.';
  }
  return undefined;
}

const audienceQuery = z.object({
  universityId:identifier, campusId:identifier, degreeLevelId:identifier, majorId:identifier,
}).strict();

demandRouter.get('/audience-preview', (req: AuthenticatedRequest, res) => {
  const parsed=audienceQuery.safeParse(req.query);
  if(!parsed.success)return failure(res,400,'حوزهٔ پیش‌نمایش ورودی‌ها معتبر نیست.');
  const scope=parsed.data;
  if(!mayManageDemand(req,scope))
    return failure(res,403,'پیش‌نمایش این رشته در دسترسی شما نیست.');
  const activeScope=db.universities.some(u=>u.id===scope.universityId&&u.active)&&
    db.campuses.some(c=>c.id===scope.campusId&&c.universityId===scope.universityId&&c.active)&&
    db.degreeLevels.some(d=>d.id===scope.degreeLevelId&&d.active)&&
    db.majors.some(m=>m.id===scope.majorId&&m.degreeLevelId===scope.degreeLevelId&&m.active);
  if(!activeScope)return failure(res,400,'حوزهٔ آموزشی پیش‌نمایش فعال یا معتبر نیست.');
  return res.json({success:true,data:previewDemandAudience(scope,db.curricula,db.entryYears,
    db.curriculumCourses,db.courses,activeDemandTrackIds(db.tracks,scope.majorId))});
});

// Read-only preflight: validate every explicit cohort binding before any future write.
const multiCohortPlanSchema=audienceQuery.extend({
 targetTermId:identifier,
 cohorts:z.array(z.object({entryYearId:identifier,curriculumId:identifier,courseIds:z.array(identifier).min(1).max(100),
 trackIds:z.array(identifier).max(1).default([]),recommendedMinimumByCourse:z.record(z.string(),z.number().int().min(0).max(500))}).strict()).min(2).max(MAX_MULTI_COHORTS)
}).strict();
function validateMultiCohortPlan(plan:z.infer<typeof multiCohortPlanSchema>){
 const activeScope=db.universities.some(u=>u.id===plan.universityId&&u.active)&&
 db.campuses.some(c=>c.id===plan.campusId&&c.universityId===plan.universityId&&c.active)&&
 db.degreeLevels.some(d=>d.id===plan.degreeLevelId&&d.active)&&
 db.majors.some(m=>m.id===plan.majorId&&m.degreeLevelId===plan.degreeLevelId&&m.active);
 if(!activeScope)return {ok:false,reason:'invalid-scope'} as const;
 return preflightMultiCohortPlan(plan,db.curricula,db.entryYears,db.curriculumCourses,db.courses,activeDemandTrackIds(db.tracks,plan.majorId),db.academicTerms);
}
demandRouter.post('/multi-cohort-preflight',(req:AuthenticatedRequest,res)=>{
 const parsed=multiCohortPlanSchema.safeParse(req.body);
 if(!parsed.success)return failure(res,400,'طرح نیازسنجی چندورودی معتبر نیست.');
 if(!mayManageDemand(req,parsed.data))return failure(res,403,'مدیریت نیازسنجی این حوزه در دسترسی شما نیست.');
 const data=validateMultiCohortPlan(parsed.data);
 if(data.ok===false)return failure(res,data.reason==='invalid-scope'?400:409,'چارت، نیمسال، درس‌ها یا حدنصاب یکی از ورودی‌ها معتبر نیست؛ هیچ فرمی ایجاد نشد.');
 return res.json({success:true,data});
});
const draftPlanSchema=multiCohortPlanSchema.extend({title:z.string().trim().min(5).max(160)}).strict();
const draftListSchema=audienceQuery.extend({targetTermId:identifier}).strict();
const samePlanScope=(a:MultiCohortDraft,b:z.infer<typeof draftListSchema>)=>a.universityId===b.universityId&&a.campusId===b.campusId&&a.degreeLevelId===b.degreeLevelId&&a.majorId===b.majorId&&a.targetTermId===b.targetTermId;
demandRouter.get('/multi-cohort-drafts',(req:AuthenticatedRequest,res)=>{
 const parsed=draftListSchema.safeParse(req.query);
 if(!parsed.success)return failure(res,400,'حوزه طرح معتبر نیست.');
 if(!mayManageDemand(req,parsed.data))return failure(res,403,'دسترسی به طرح این حوزه مجاز نیست.');
 const rows=(db.data.demandMultiCohortDrafts||[]).filter(d=>samePlanScope(d,parsed.data)&&mayManageDemand(req,d));
 return res.json({success:true,data:rows});
});
demandRouter.post('/multi-cohort-drafts',(req:AuthenticatedRequest,res)=>{
 const parsed=draftPlanSchema.safeParse(req.body);
 if(!parsed.success)return failure(res,400,'عنوان یا طرح چندورودی معتبر نیست.');
 const plan=parsed.data;
 if(!mayManageDemand(req,plan))return failure(res,403,'مدیریت نیازسنجی این حوزه در دسترسی شما نیست.');
 if(!validateMultiCohortPlan(plan).ok)return failure(res,409,'چارت یا درس‌های طرح تغییر کرده‌اند؛ دوباره بررسی کنید.');
 const previous=db.data.demandMultiCohortDrafts;
 const rows=previous||[];
 if(rows.filter(d=>samePlanScope(d,plan)).length>=MAX_MULTI_COHORT_DRAFTS_PER_SCOPE)return failure(res,409,'سقف طرح‌های ذخیره‌شده این حوزه پر شده است.');
 const draft:MultiCohortDraft={...plan,id:'demand-plan-'+randomUUID(),createdAt:fresh(),updatedAt:fresh(),revision:1};
 const auditCount=db.auditLogs.length;
 db.data.demandMultiCohortDrafts=[...rows,draft];
 audit(req.user!.id,'DEMAND_MULTI_COHORT_PLAN_CREATED',draft.id);
 try{db.save();}catch{db.data.demandMultiCohortDrafts=previous;db.auditLogs.splice(auditCount);return failure(res,503,'طرح ذخیره نشد؛ دوباره تلاش کنید.');}
 return res.status(201).json({success:true,data:draft});
});

const revisePlanSchema=draftPlanSchema.extend({expectedRevision:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER-1)}).strict();
demandRouter.put('/multi-cohort-drafts/:id',(req:AuthenticatedRequest,res)=>{
 const parsed=revisePlanSchema.safeParse(req.body);
 if(!parsed.success)return failure(res,400,'ویرایش طرح چندورودی معتبر نیست.');
 const {expectedRevision,...plan}=parsed.data;
 const previous=db.data.demandMultiCohortDrafts;
 const rows=previous||[];
 const matching=rows.filter(d=>d.id===req.params.id);
 const original=matching.length===1?matching[0]:undefined;
 if(!original||original.createdSurveyGroupId||!mayManageDemand(req,original)||!mayManageDemand(req,plan)||!samePlanScope(original,plan))
   return failure(res,403,'ویرایش این طرح در دسترسی شما نیست.');
 if((original.revision??1)!==expectedRevision)return failure(res,409,'نسخهٔ جدیدتری از طرح وجود دارد؛ دوباره آن را باز کنید.');
 if(!validateMultiCohortPlan(plan).ok)return failure(res,409,'چارت یا درس‌های طرح تغییر کرده‌اند؛ دوباره بررسی کنید.');
 const updated:MultiCohortDraft={...plan,id:original.id,createdAt:original.createdAt,updatedAt:fresh(),revision:expectedRevision+1};
 const auditCount=db.auditLogs.length;
 db.data.demandMultiCohortDrafts=rows.map(d=>d===original?updated:d);
 audit(req.user!.id,'DEMAND_MULTI_COHORT_PLAN_UPDATED',updated.id);
 try{db.save();}catch{db.data.demandMultiCohortDrafts=previous;db.auditLogs.splice(auditCount);return failure(res,503,'ویرایش ذخیره نشد؛ نسخه قبلی حفظ شد.');}
 return res.json({success:true,data:updated});
});


const createGroupSchema=z.object({expectedRevision:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER-1)}).strict();
function multiCohortGroupSummary(id:string){
 const rows=db.demandSurveys.filter(s=>s.multiCohortGroupId===id);
 if(!rows.length)return null;
 const first=rows[0],size=first.multiCohortGroupSize;
 if(!Number.isInteger(size)||size!<2||size!>MAX_MULTI_COHORTS||rows.length!==size||
   new Set(rows.map(s=>s.id)).size!==size||new Set(rows.map(s=>s.entryYearIds[0])).size!==size||
   new Set(rows.map(s=>s.curriculumId)).size!==size||rows.some(s=>s.entryYearIds.length!==1||!s.curriculumId||s.multiCohortGroupTitle!==first.multiCohortGroupTitle||
   s.multiCohortGroupSize!==size||s.targetTermId!==first.targetTermId||s.universityId!==first.universityId||
   s.campusId!==first.campusId||s.degreeLevelId!==first.degreeLevelId||s.majorId!==first.majorId)||
   new Set(rows.map(s=>s.multiCohortGroupIndex)).size!==size||
   rows.some(s=>!Number.isInteger(s.multiCohortGroupIndex)||s.multiCohortGroupIndex!<0||s.multiCohortGroupIndex!>=size))return null;
 const ordered=[...rows].sort((a,b)=>a.multiCohortGroupIndex!-b.multiCohortGroupIndex!);
 const statuses=new Set(ordered.map(s=>s.status));
 return {id,title:first.multiCohortGroupTitle||first.title,status:statuses.size===1?first.status:'MIXED',
   surveys:ordered.map(s=>({id:s.id,title:s.title,status:s.status,entryYearId:s.entryYearIds[0],courseCount:s.courseIds.length}))};
}
demandRouter.post('/multi-cohort-drafts/:id/create-group',(req:AuthenticatedRequest,res)=>{
 const parsed=createGroupSchema.safeParse(req.body);
 if(!parsed.success)return failure(res,400,'نسخهٔ طرح برای ساخت فرم معتبر نیست.');
 const rows=db.data.demandMultiCohortDrafts||[];
 const matches=rows.filter(d=>d.id===req.params.id);
 const draft=matches.length===1?matches[0]:undefined;
 if(!draft||!mayManageDemand(req,draft))return failure(res,404,'طرح نیازسنجی یافت نشد.');
 if(draft.createdSurveyGroupId)return failure(res,409,'برای این طرح قبلاً گروه فرم ساخته شده است.');
 if((draft.revision??1)!==parsed.data.expectedRevision)return failure(res,409,'نسخهٔ جدیدتری از طرح وجود دارد؛ دوباره آن را باز کنید.');
 const plan={...draft,cohorts:draft.cohorts.map(c=>({...c,trackIds:c.trackIds??[]}))};
 const checked=validateMultiCohortPlan(plan);
 if(!checked.ok)return failure(res,409,'چارت، گرایش یا درس‌های طرح تغییر کرده‌اند؛ فرم ساخته نشد.');
 const groupId='demand-group-'+randomUUID(),stamp=fresh();
 const children:DemandSurvey[]=plan.cohorts.map((choice,index)=>{
  const year=db.entryYears.find(y=>y.id===choice.entryYearId)!;
  const title=(draft.title.slice(0,130)+' — ورودی '+String(year.year)).slice(0,160);
  return {id:'demand-'+randomUUID(),title,description:'',targetTermId:draft.targetTermId,
   universityId:draft.universityId,campusId:draft.campusId,degreeLevelId:draft.degreeLevelId,majorId:draft.majorId,
   curriculumId:choice.curriculumId,entryYearIds:[choice.entryYearId],trackIds:[...(choice.trackIds??[])],
   courseIds:[...choice.courseIds],recommendedMinimumByCourse:{...choice.recommendedMinimumByCourse},questions:[],
   status:'DRAFT',createdBy:req.user!.id,createdAt:stamp,updatedAt:stamp,
   multiCohortGroupId:groupId,multiCohortGroupTitle:draft.title,multiCohortGroupSize:plan.cohorts.length,multiCohortGroupIndex:index};
 });
 const oldDrafts=db.data.demandMultiCohortDrafts;
 const surveyCount=db.demandSurveys.length,auditCount=db.auditLogs.length;
 const updatedDraft:MultiCohortDraft={...draft,cohorts:plan.cohorts,createdSurveyGroupId:groupId,revision:(draft.revision??1)+1,updatedAt:stamp};
 db.demandSurveys.push(...children);
 db.data.demandMultiCohortDrafts=rows.map(d=>d===draft?updatedDraft:d);
 audit(req.user!.id,'DEMAND_MULTI_COHORT_GROUP_CREATED',groupId);
 try{db.save();}catch{
  db.demandSurveys.splice(surveyCount);db.data.demandMultiCohortDrafts=oldDrafts;db.auditLogs.splice(auditCount);
  return failure(res,503,'ساخت گروه فرم ذخیره نشد؛ هیچ ورودی منتشر یا ثبت نشد.');
 }
 return res.status(201).json({success:true,data:{...multiCohortGroupSummary(groupId),revision:updatedDraft.revision}});
});
demandRouter.get('/multi-cohort-groups/:id',(req:AuthenticatedRequest,res)=>{
 const group=multiCohortGroupSummary(req.params.id);
 if(!group)return failure(res,404,'گروه فرم‌ها یافت نشد یا ساختار آن ناقص است.');
 if(!db.demandSurveys.filter(s=>s.multiCohortGroupId===req.params.id).every(s=>mayManageDemand(req,s)))return failure(res,403,'دسترسی به گروه فرم‌ها مجاز نیست.');
 return res.json({success:true,data:group});
});
demandRouter.put('/multi-cohort-groups/:id/status',(req:AuthenticatedRequest,res)=>{
 const parsed=statusSchema.safeParse(req.body);
 if(!parsed.success)return failure(res,400,'وضعیت گروه فرم معتبر نیست.');
 const group=multiCohortGroupSummary(req.params.id);
 if(!group||group.status==='MIXED')return failure(res,409,'گروه فرم‌ها ناقص یا دارای وضعیت ناسازگار است.');
 const surveys=db.demandSurveys.filter(s=>s.multiCohortGroupId===req.params.id);
 if(!surveys.every(s=>mayManageDemand(req,s)))return failure(res,403,'مدیریت همهٔ ورودی‌های این گروه در دسترسی شما نیست.');
 const transitions:Record<string,string[]>={DRAFT:['OPEN','ARCHIVED'],OPEN:['CLOSED'],CLOSED:['OPEN','ARCHIVED'],ARCHIVED:[]};
 if(!transitions[group.status]?.includes(parsed.data.status))return failure(res,409,'انتقال وضعیت گروه مجاز نیست.');
 if(parsed.data.status==='OPEN'){
  for(const survey of surveys)if(surveyCatalogError(survey,true))return failure(res,409,'چارت یا درس‌های یکی از ورودی‌ها دیگر معتبر نیست؛ هیچ فرمی باز نشد.');
 }
 const previous=surveys.map(s=>({survey:s,status:s.status,updatedAt:s.updatedAt})),auditCount=db.auditLogs.length;
 const stamp=fresh();
 for(const survey of surveys){survey.status=parsed.data.status;survey.updatedAt=stamp;}
 audit(req.user!.id,'DEMAND_MULTI_COHORT_GROUP_'+parsed.data.status,req.params.id);
 try{db.save();}catch{
  for(const old of previous){old.survey.status=old.status;old.survey.updatedAt=old.updatedAt;}
  db.auditLogs.splice(auditCount);
  return failure(res,503,'تغییر وضعیت گروه ذخیره نشد؛ وضعیت قبلی همهٔ ورودی‌ها حفظ شد.');
 }
 return res.json({success:true,data:multiCohortGroupSummary(req.params.id)});
});

demandRouter.get('/surveys', (req: AuthenticatedRequest, res) => {
  const profile=db.studentProfiles.find(p=>p.userId===req.user!.id);
  const studentView=req.query.view==='student';
  const list=db.demandSurveys.flatMap<StudentDemandSurvey|(DemandSurvey&{canRespond:boolean})>(s=>{
    const response=ownResponse(req,s);
    const canRespond=!!profile&&isOpen(s)&&
      demandSurveyMatchesStudent(s,profile,db.curricula,db.entryYears)&&
      demandResponseMatchesBinding(s,profile,response);
    // Ownership permits historical reads, never a cross-cohort revision.
    if(!studentView&&mayManageDemand(req,s))return [{...s,canRespond}];
    return canRespond||response?[studentDemandSurvey(s,canRespond)]:[];
  });
  return res.json({success:true,data:list});
});

demandRouter.post('/surveys', (req: AuthenticatedRequest, res) => {
  const input = surveySchema.safeParse(req.body);
  if (!input.success) return failure(res, 400, 'داده‌های فرم نیازسنجی معتبر نیستند.');
  const x = input.data;
  const customQuestions=parseDemandQuestions(x.questions);
  if(!customQuestions.ok)return failure(res,400,customQuestions.error||'ساختار سؤال‌های فرم معتبر نیست.');
  if (!mayManageDemand(req, x)) return failure(res, 403, 'مدیریت نیازسنجی این رشته در دسترسی شما نیست.');
  const catalogError = surveyCatalogError(x, false);
  if (catalogError) return failure(res, 400, catalogError);
  if (!validDemandWindow(x.startsAt, x.endsAt)) return failure(res, 400, 'زمان پایان باید پس از آغاز باشد.');
  const survey: DemandSurvey = { ...x, questions:customQuestions.questions,
    id: 'demand-' + randomUUID(), status: 'DRAFT',
    createdBy: req.user!.id, createdAt: fresh(), updatedAt: fresh() };
  const auditCount = db.auditLogs.length;
  db.demandSurveys.push(survey);
  audit(req.user!.id, 'DEMAND_SURVEY_CREATED', survey.id);
  try {
    db.save();
  } catch {
    db.data.demandSurveys = db.demandSurveys.filter(row => row.id !== survey.id);
    db.auditLogs.splice(auditCount);
    return failure(res, 503, 'ثبت نیازسنجی ناموفق بود؛ لطفاً دوباره تلاش کنید.');
  }
  return res.status(201).json({ success: true, data: survey });
});

// Editing an unopened draft preserves the academic scope, questions and historical submissions.
demandRouter.put('/surveys/:id/draft', (req: AuthenticatedRequest, res) => {
  const survey=getSurvey(req.params.id);
  if(!survey)return failure(res,404,'نیازسنجی یافت نشد.');
  if(!mayManageDemand(req,survey))return failure(res,403,'ویرایش فرم این رشته در دسترسی شما نیست.');
  if(survey.multiCohortGroupId)return failure(res,409,'فرم وابسته به گروه از مسیر مستقل قابل ویرایش نیست.');
  if(survey.status!=='DRAFT'||db.demandResponses.some(item=>item.surveyId===survey.id))
    return failure(res,409,'سؤال‌های فرم پس از انتشار یا ثبت پاسخ قابل تغییر نیستند؛ فرم جدید بسازید.');
  const parsed=draftUpdateSchema.safeParse(req.body);
  if(!parsed.success)return failure(res,400,'ویرایش عنوان، سؤال‌ها یا زمان‌بندی معتبر نیست.');
  const questions=parseDemandQuestions(parsed.data.questions);
  if(!questions.ok)return failure(res,400,questions.error||'پرسش‌ها معتبر نیستند.');
  const changeCourses=parsed.data.courseIds!==undefined||
    parsed.data.recommendedMinimumByCourse!==undefined;
  if(changeCourses){
    const courseIds=parsed.data.courseIds;
    const minimum=parsed.data.recommendedMinimumByCourse;
    if(!courseIds||!minimum||new Set(courseIds).size!==courseIds.length)
      return failure(res,400,'درس‌ها و حدنصاب‌ها باید با هم و بدون تکرار ارسال شوند.');
    const chart=resolveStoredDemandChart(survey,false);
    if(chart.ok===false)return failure(res,409,'چارت این پیش‌نویس معتبر یا قابل استفاده نیست.');
    if(!surveyChoicesMatchChart({...survey,courseIds,recommendedMinimumByCourse:minimum},chart))
      return failure(res,400,'درس‌ها یا حدنصاب‌ها با چارت و گرایش این ورودی سازگار نیستند.');
  }
  if(parsed.data.targetTermId && !hasUniqueDemandTerm(parsed.data.targetTermId))
    return failure(res,400,'نیمسال هدف معتبر نیست.');
  const {startsAt,endsAt,...fields}=parsed.data;
  const start=startsAt===undefined?survey.startsAt:startsAt||undefined;
  const end=endsAt===undefined?survey.endsAt:endsAt||undefined;
  if(!validDemandWindow(start,end))return failure(res,400,'پایان پاسخ‌دهی باید پس از آغاز باشد.');
  const previous=structuredClone(survey);
  Object.assign(survey,fields,{
    questions:questions.questions,
    startsAt:start,endsAt:end,updatedAt:fresh(),
  });
  const auditCount=db.auditLogs.length;
  audit(req.user!.id,'DEMAND_SURVEY_DRAFT_EDITED',survey.id);
  try {db.save();}
  catch {
    Object.assign(survey,previous);
    db.auditLogs.splice(auditCount);
    return failure(res,503,'ویرایش پیش‌نویس ذخیره نشد؛ نسخه قبلی حفظ شد.');
  }
  return res.json({success:true,data:survey});
});

demandRouter.put('/surveys/:id/status', (req: AuthenticatedRequest, res) => {
  const survey = getSurvey(req.params.id);
  if (!survey) return failure(res, 404, 'نیازسنجی یافت نشد.');
  if (!mayManageDemand(req, survey)) return failure(res, 403, 'دسترسی مدیر گروه برای این حوزه ندارید.');
  if(survey.multiCohortGroupId)return failure(res,409,'وضعیت فرم وابسته فقط از مسیر گروه تغییر می‌کند.');
  const input = statusSchema.safeParse(req.body);
  if (!input.success) return failure(res, 400, 'وضعیت جدید معتبر نیست.');
  const changes: Record<string,string[]> = {
    DRAFT: ['OPEN','ARCHIVED'], OPEN: ['CLOSED'], CLOSED: ['OPEN','ARCHIVED'], ARCHIVED: [],
  };
  if (!changes[survey.status].includes(input.data.status)) return failure(res, 409, 'انتقال وضعیت مجاز نیست.');
  if (input.data.status === 'OPEN') {
    const catalogError = surveyCatalogError(survey, true);
    if (catalogError) return failure(res, 409, catalogError);
  }
  const previousStatus = survey.status;
  const previousUpdatedAt = survey.updatedAt;
  const auditCount = db.auditLogs.length;
  survey.status = input.data.status;
  survey.updatedAt = fresh();
  audit(req.user!.id, 'DEMAND_SURVEY_' + survey.status, survey.id);
  try {
    db.save();
  } catch {
    survey.status = previousStatus;
    survey.updatedAt = previousUpdatedAt;
    db.auditLogs.splice(auditCount);
    return failure(res, 503, 'تغییر وضعیت نیازسنجی ذخیره نشد.');
  }
  return res.json({ success: true, data: survey });
});

demandRouter.get('/surveys/:id/response', (req: AuthenticatedRequest, res) => {
  const survey = getSurvey(req.params.id);
  if (!survey || (!mayManageDemand(req, survey) && !scopeStudent(req, survey) && !ownResponse(req,survey))) {
    return failure(res, 404, 'نیازسنجی قابل دسترسی نیست.');
  }
  return res.json({success:true,data:ownResponse(req,survey)??null});
});

demandRouter.put('/surveys/:id/response', (req: AuthenticatedRequest, res) => {
  const survey = getSurvey(req.params.id);
  if (!survey || !scopeStudent(req, survey)) return failure(res, 404, 'نیازسنجی متناسب با پروندهٔ شما یافت نشد.');
  if (!isOpen(survey)) return failure(res, 409, 'زمان پاسخ‌دهی این نیازسنجی پایان یافته است.');
  const parsed = responseSchema.safeParse(req.body);
  if (!parsed.success) return failure(res, 400, 'شماره دانشجویی، وضعیت ترم آخر یا لیست دروس معتبر نیست.');
  const x = parsed.data;
  const parsedAnswers=validateDemandAnswers(survey.questions||[],x.answers);
  if(!parsedAnswers.ok)return failure(res,400,parsedAnswers.error||'پاسخ پرسش‌ها معتبر نیست.');
  if (new Set(x.courseIds).size !== x.courseIds.length || x.courseIds.some(id => !survey.courseIds.includes(id))) {
    return failure(res, 400, 'فقط دروس تعریف‌شدهٔ همین نیازسنجی قابل درخواست‌اند.');
  }
  const profile = db.studentProfiles.find(p => p.userId === req.user!.id)!;
  const studentNumber = x.studentNumber.replace(/[۰-۹]/g, d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const previous=ownResponse(req,survey);
  if(!demandResponseMatchesBinding(survey,profile,previous))
    return failure(res,409,'پاسخ مربوط به ورودی یا چارت قبلی است و فقط قابل مشاهده است.');
  const response: DemandResponse = {
    id: previous?.id || 'demand-response-' + randomUUID(),
    surveyId: survey.id, userId: req.user!.id,
    studentNumber, anticipatedGraduation: x.anticipatedGraduation, courseIds: x.courseIds,
    answers:parsedAnswers.answers,
    snapshot: {
      ...(survey.curriculumId?{curriculumId:survey.curriculumId}:{}),
      studentName: req.user!.name, campusId: profile.campusId, majorId: profile.majorId,
      entryYearId: profile.entryYearId, isTrackSelected: profile.isTrackSelected,
      selectedTrackId: profile.selectedTrackId,
    },
    submittedAt: previous?.submittedAt || fresh(), updatedAt: fresh(),
  };
  const index = db.demandResponses.findIndex(r => r.surveyId === survey.id && r.userId === req.user!.id);
  if (index === -1) db.demandResponses.push(response); else db.demandResponses[index] = response;
  // Reuse the identifier on the next survey; students do not refill identical fields.
  const originalStudentNumber = profile.studentNumber;
  profile.studentNumber = studentNumber;
  try {
    db.save();
  } catch {
    if (index === -1) {
      db.data.demandResponses = db.demandResponses.filter(row => row.id !== response.id);
    } else {
      db.demandResponses[index] = previous!;
    }
    profile.studentNumber = originalStudentNumber;
    return failure(res, 503, 'پاسخ نیازسنجی ذخیره نشد؛ دوباره تلاش کنید.');
  }
  return res.json({ success: true, data: response, message: 'تقاضای شما ثبت شد؛ این ثبت‌نام درسی نیست.' });
});

demandRouter.get('/surveys/:id/report', (req: AuthenticatedRequest, res) => {
  const survey = getSurvey(req.params.id);
  if (!survey) return failure(res, 404, 'نیازسنجی یافت نشد.');
  if (!mayManageDemand(req, survey)) return failure(res, 403, 'گزارش این رشته در دسترسی شما نیست.');
  return res.json({ success: true, data: {...summarizeDemand(survey, db.demandResponses),
    dependency:demandDependencyReport(survey,db.curricula,db.curriculumCourses,db.academicRules,db.tracks)} });
});

// All selected forms must independently pass authorization before any aggregation.
demandRouter.post('/surveys/:id/aggregate', (req: AuthenticatedRequest,res)=>{
  const input=z.object({surveyIds:z.array(identifier).min(2).max(DEMAND_AGGREGATE_MAX)}).strict().safeParse(req.body);
  if(!input.success)return failure(res,400,'فهرست فرم‌های گزارش معتبر نیست.');
  const anchor=getSurvey(req.params.id);
  if(!anchor||!mayManageDemand(req,anchor))return failure(res,403,'گزارش تجمیعی در دسترسی شما نیست.');
  if(!hasUniqueDemandTerm(anchor.targetTermId))return failure(res,409,'نیمسال گزارش تجمیعی معتبر یا یکتا نیست.');
  const selected=validAggregateSelection(anchor,db.demandSurveys,input.data.surveyIds);
  if(!selected||selected.some(s=>!mayManageDemand(req,s)))return failure(res,403,'گزارش تجمیعی در دسترسی شما نیست.');
  return res.json({success:true,data:aggregateDemand(selected,db.demandResponses)});
});

// Aggregate export for scoped managers; no student names, numbers or row-level records.
demandRouter.get('/surveys/:id/summary.csv', (req: AuthenticatedRequest, res) => {
  const survey=getSurvey(req.params.id);
  if(!survey)return failure(res,404,'نیازسنجی یافت نشد.');
  if(!mayManageDemand(req,survey))return failure(res,403,'دسترسی به گزارش رشتهٔ دیگر مجاز نیست.');
  const names=new Map(db.courses.map(course=>[course.id,course.name]));
  const codes=new Map(db.courses.map(course=>[course.id,course.code]));
  const csv=exportDemandSummaryCsv(survey,db.demandResponses,names,codes);
  if(req.query.format==='json')return res.json({success:true,data:{csv}});
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  res.setHeader('Content-Disposition','attachment; filename="darschin-demand-summary-'+survey.id+'.csv"');
  return res.send(csv);
});

// Scoped aggregate question statistics; raw answers remain in the private export.
demandRouter.get('/surveys/:id/questions.csv', (req: AuthenticatedRequest, res) => {
  const survey=getSurvey(req.params.id);
  if(!survey)return failure(res,404,'نیازسنجی یافت نشد.');
  if(!mayManageDemand(req,survey))return failure(res,403,'دسترسی به گزارش رشتهٔ دیگر مجاز نیست.');
  const csv=exportDemandQuestionSummaryCsv(survey,db.demandResponses);
  res.setHeader('Cache-Control','no-store');
  if(req.query.format==='json')return res.json({success:true,data:{csv}});
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  res.setHeader('Content-Disposition','attachment; filename="darschin-demand-questions-'+survey.id+'.csv"');
  return res.send(csv);
});

// Free text may contain identifying information: only demand.export may obtain raw answers.
demandRouter.get('/surveys/:id/answers.csv', (req: AuthenticatedRequest, res) => {
  const survey=getSurvey(req.params.id);
  if(!survey)return failure(res,404,'نیازسنجی یافت نشد.');
  if(!mayManageDemand(req,survey,true))
    return failure(res,403,'مجوز ویژهٔ مشاهده پاسخ‌های متنی دانشجویان را ندارید.');
  const csv=exportDemandAnswersCsv(survey,db.demandResponses);
  const auditCount=db.auditLogs.length;
  audit(req.user!.id,'DEMAND_PRIVATE_ANSWERS_EXPORTED',survey.id);
  try {db.save();}
  catch {db.auditLogs.splice(auditCount);return failure(res,503,'ثبت رویداد دسترسی به پاسخ‌ها ناموفق بود.');}
  if(req.query.format==='json')return res.json({success:true,data:{csv}});
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  res.setHeader('Content-Disposition','attachment; filename="darschin-demand-answers-'+survey.id+'.csv"');
  return res.send(csv);
});

const participantQuery = z.object({
  cohort: identifier.optional(),
  track: identifier.optional(),
  trackState: z.literal('undeclared').optional(),
  page: z.string().regex(/^[1-9]\d{0,5}$/).transform(Number).optional(),
}).strict().refine(value => !(value.track && value.trackState));

demandRouter.get('/surveys/:id/participants', (req: AuthenticatedRequest, res) => {
  const survey = getSurvey(req.params.id);
  if (!survey) return failure(res, 404, 'نیازسنجی یافت نشد.');
  if (!mayManageDemand(req, survey, true))
    return failure(res, 403, 'دسترسی به اطلاعات شناسایی‌کنندهٔ دانشجویان ندارید.');
  const filter = participantQuery.safeParse(req.query);
  if (!filter.success) return failure(res, 400, 'فیلتر گزارش دانشجویان معتبر نیست.');
  const data = demandParticipants(survey, db.demandResponses, {
    cohorts: new Map(db.entryYears.map(year => [year.id, String(year.year)])),
    majors:new Map(db.majors.map(m=>[m.id,m.name])),degrees:new Map(db.degreeLevels.map(d=>[d.id,d.name])),
    tracks: new Map(db.tracks.filter(track => track.majorId === survey.majorId).map(track => [track.id, track.name])),
    courses: new Map(db.courses.map(course => [course.id, course])),
  }, { ...filter.data, page: filter.data.page ?? 1 });
  const auditCount = db.auditLogs.length;
  audit(req.user!.id, 'DEMAND_PERSONAL_REPORT_VIEWED', survey.id);
  try { db.save(); }
  catch {
    db.auditLogs.splice(auditCount);
    return failure(res, 503, 'ثبت رویداد مشاهدهٔ گزارش ممکن نیست.');
  }
  return res.json({ success: true, data });
});

// Private search uses POST so names and student numbers stay out of URL histories.
const participantBody=z.object({cohort:identifier.optional(),track:identifier.optional(),
  trackState:z.literal('undeclared').optional(),page:z.number().int().min(1).max(999999).default(1),
  query:z.string().trim().max(120).optional(),course:identifier.optional(),
  sort:z.enum(['name','courses-desc','recent']).optional(),
  includeAnswers:z.boolean().optional(),
  responseState:z.enum(['with-courses','without-courses']).optional(),
  graduation:z.enum(['YES','NO','UNKNOWN']).optional()}).strict().refine(v=>!(v.track&&v.trackState));
function filteredParticipants(req:AuthenticatedRequest,res:any,download:boolean){
  const survey=getSurvey(req.params.id);
  if(!survey)return failure(res,404,'نیازسنجی یافت نشد.');
  if(!mayManageDemand(req,survey)||!mayManageDemand(req,survey,true))
    return failure(res,403,'دسترسی به اطلاعات شناسایی‌کنندهٔ دانشجویان ندارید.');
  const filter=participantBody.safeParse(req.body);
  if(!filter.success)return failure(res,400,'فیلتر گزارش دانشجویان معتبر نیست.');
  if(download&&filter.data.includeAnswers)return failure(res,400,'پاسخ‌های اختصاصی در خروجی فهرست قرار نمی‌گیرند.');
  const data=demandParticipants(survey,db.demandResponses,{
    cohorts:new Map(db.entryYears.map(y=>[y.id,String(y.year)])),
    majors:new Map(db.majors.map(m=>[m.id,m.name])),degrees:new Map(db.degreeLevels.map(d=>[d.id,d.name])),
    tracks:new Map(db.tracks.filter(t=>t.majorId===survey.majorId).map(t=>[t.id,t.name])),
    courses:new Map(db.courses.map(c=>[c.id,c])),
  },filter.data,download);
  if(download&&data.total>DEMAND_PARTICIPANT_EXPORT_MAX)return failure(res,413,'برای دریافت فایل محدودهٔ گزارش را کوچک‌تر کنید.');
  const auditCount=db.auditLogs.length;
  audit(req.user!.id,download?'DEMAND_PERSONAL_FILTERED_REPORT_EXPORTED':'DEMAND_PERSONAL_REPORT_VIEWED',survey.id);
  try{db.save();}catch{db.auditLogs.splice(auditCount);return failure(res,503,'ثبت رویداد دسترسی ممکن نیست.');}
  return res.json({success:true,data:{...data,surveyId:survey.id}});
}
demandRouter.post('/surveys/:id/participants',(req:AuthenticatedRequest,res)=>filteredParticipants(req,res,false));
demandRouter.post('/surveys/:id/participants/export',(req:AuthenticatedRequest,res)=>filteredParticipants(req,res,true));


function filteredGroupParticipants(req:AuthenticatedRequest,res:any,download:boolean){
 const group=multiCohortGroupSummary(req.params.id);
 if(!group)return failure(res,404,'گروه فرم‌ها یافت نشد.');
 const surveys=db.demandSurveys.filter(s=>s.multiCohortGroupId===req.params.id);
 if(!surveys.length||!surveys.every(s=>mayManageDemand(req,s)&&mayManageDemand(req,s,true)))
   return failure(res,403,'دسترسی به اطلاعات شناسایی‌کنندهٔ دانشجویان ندارید.');
 const filter=participantBody.safeParse(req.body);
 if(!filter.success)return failure(res,400,'فیلتر گزارش دانشجویان معتبر نیست.');
 if(download&&filter.data.includeAnswers)return failure(res,400,'پاسخ‌های اختصاصی در خروجی فهرست قرار نمی‌گیرند.');
 const majorId=surveys[0].majorId;
 const data=demandGroupParticipants(surveys,db.demandResponses,{
  cohorts:new Map(db.entryYears.map(y=>[y.id,String(y.year)])),
  majors:new Map(db.majors.map(m=>[m.id,m.name])),degrees:new Map(db.degreeLevels.map(d=>[d.id,d.name])),
  tracks:new Map(db.tracks.filter(t=>t.majorId===majorId).map(t=>[t.id,t.name])),
  courses:new Map(db.courses.map(c=>[c.id,c])),
 },filter.data,download);
 if(download&&data.total>DEMAND_PARTICIPANT_EXPORT_MAX)return failure(res,413,'برای دریافت فایل محدودهٔ گزارش را کوچک‌تر کنید.');
 const auditCount=db.auditLogs.length;
 audit(req.user!.id,download?'DEMAND_PERSONAL_FILTERED_REPORT_EXPORTED':'DEMAND_PERSONAL_REPORT_VIEWED',req.params.id);
 try{db.save();}catch{db.auditLogs.splice(auditCount);return failure(res,503,'ثبت رویداد دسترسی ممکن نیست.');}
 return res.json({success:true,data:{...data,groupId:req.params.id}});
}
demandRouter.post('/multi-cohort-groups/:id/participants',(req:AuthenticatedRequest,res)=>filteredGroupParticipants(req,res,false));
demandRouter.post('/multi-cohort-groups/:id/participants/export',(req:AuthenticatedRequest,res)=>filteredGroupParticipants(req,res,true));

demandRouter.get('/surveys/:id/export.csv', (req: AuthenticatedRequest, res) => {
  const survey = getSurvey(req.params.id);
  if (!survey) return failure(res, 404, 'نیازسنجی یافت نشد.');
  if (!mayManageDemand(req, survey, true)) return failure(res, 403, 'دسترسی به اطلاعات شناسایی‌کنندهٔ دانشجویان ندارید.');
  const contents = exportDemandCsv(
    survey, db.demandResponses,
    new Map(db.courses.map(c=>[c.id, c.name])),
    new Map(db.entryYears.map(y=>[y.id, String(y.year)])),
    new Map(db.tracks.map(t=>[t.id, t.name])),
    new Map(db.majors.map(m=>[m.id, m.name])),
  );
  const auditCount = db.auditLogs.length;
  audit(req.user!.id, 'DEMAND_PERSONAL_REPORT_EXPORTED', survey.id);
  try {
    db.save();
  } catch {
    db.auditLogs.splice(auditCount);
    return failure(res, 503, 'ثبت رویداد دانلود گزارش ممکن نیست.');
  }
  if (req.query.format === 'json') return res.json({ success: true, data: { csv: contents } });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="darschin-demand-' + survey.id + '.csv"');
  return res.send(contents);
});
