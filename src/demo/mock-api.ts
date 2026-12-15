import { aggregateDemand, validAggregateSelection, DEMAND_AGGREGATE_MAX } from '../domain/demand-aggregate';
import { preflightMultiCohortPlan, MAX_MULTI_COHORTS, MAX_MULTI_COHORT_DRAFTS_PER_SCOPE, type MultiCohortPlan, type MultiCohortDraft } from '../domain/demand-multi-cohort';
import { previewDemandAudience, demandSurveyMatchesStudent } from '../domain/demand-cohort-charts';
import { demandParticipants, demandGroupParticipants, DEMAND_PARTICIPANT_EXPORT_MAX, DEMAND_PARTICIPANT_SORTS, type DemandParticipantFilter } from '../domain/demand-participants';
import {activeDemandTrackIds,demandChartCourseIds} from '../domain/demand-catalog';
import { DEMO_COURSES } from './course-planner';
import {hasSavedOfferingReference,offeringIdentityChanged,validOfferingNumericInput} from '../domain/offering-reference';
import { processImportPayload } from '../domain/import-validator';
import {importReview,isImportOperationId} from '../domain/import-operation';
import { summarizeCourseTeachers, validRatingScores, type TeacherRating } from '../domain/teacher-ratings';
import { ruleScopeCourseIds, rulesBlockingAssignmentRemoval, scopedDependencyErrors } from '../domain/curriculum-rule-scope';
import type { Curriculum, CurriculumCourse, EntryYear } from '../types';
import { sameCurriculumScope, studentCurriculumCandidates } from '../domain/student-curriculum';
import {summarizeStudentChartProgress} from '../domain/student-chart-progress';
import { demandResponseMatchesBinding } from '../domain/demand-cohort-charts';
import { readDependencySources } from '../domain/course-dependency-insights';
import { demandDependencyReport } from '../domain/demand-dependency';
import { summarizeDemand, exportDemandCsv, exportDemandSummaryCsv, exportDemandQuestionSummaryCsv, exportDemandAnswersCsv, validDemandWindow, demandWindowPhase } from '../domain/course-demand';
import { parseDemandQuestions, validateDemandAnswers } from '../domain/demand-form';
import { studentDemandSurvey } from '../domain/student-demand-survey';
import type { DemandSurvey, DemandResponse } from '../types';
import type { AcademicRule } from '../types';
import type {
  ApiResponse, AcademicLimitInfo, AcademicPolicySettings, Course, CourseEligibilityResult,
  CourseOffering, ImportBatch, ImportRecord, StudentAcademicProfile,
} from '../types';

/**
 * Synthetic, BROWSER-ONLY API simulator for /demo/* pages.
 * It must never be used to authorize users or declare university eligibility.
 * Unsupported operations fail explicitly instead of pretending to succeed.
 */
// New isolated demo generation: old browser records contained always-open surveys.
export const DEMO_API_STORE_KEY = 'darschin_browser_mock_pilot_v4';
const now = () => new Date().toISOString();
type Row = Record<string, any>;
interface DemoStore {
  /** Browser-only scenario migration; does not touch user/server data. */
  registrationDemoVersion?: number;
  collections: Record<string, Row[]>;
  profile: StudentAcademicProfile;
  plan: { selectedOfferingIds: string[]; coursePriorities: string[]; offeringPriorities: Record<string, string[]>; wishlistCourseIds?: string[]; journeyStep?: number };
  passed: Row[];
  tickets: Row[];
  messages: Row[];
  bugs: Row[];
  teacherRatings: TeacherRating[];
  importBatches: ImportBatch[];
  importRecords: ImportRecord[];
  demandSurveys: DemandSurvey[];
  demandMultiCohortDrafts?: MultiCohortDraft[];
  demandResponses: DemandResponse[];
  smsSettings?: {mode:'log'|'niazpardaz';senderLine:string;otpTemplate:string};
  smsHistory?: Row[];
  academicSettings: AcademicPolicySettings;
}
const semester = { id: 'demo-term', name: 'نیمسال فرضی برای تست', year: 1405, termNumber: 1, isCurrent: true, active: true };
const university = { id: 'demo-university', name: 'دانشگاه آزاد اسلامی (محیط آزمایشی)', code: 'DEMO-U', active: true };
const province = { id: 'demo-province', name: 'استان تهران', active: true };
const campus = { id: 'demo-campus', universityId: university.id, provinceId: province.id, type: 'INDEPENDENT_UNIT', name: 'واحد علوم و تحقیقات (دمو)', code: 'DEMO-C', active: true };
const degree = { id: 'demo-degree', name: 'کارشناسی پیوسته (دمو)', code: 'DEMO-BE', active: true };
const major = { id: 'demo-major', degreeLevelId: degree.id, name: 'مهندسی برق (پایلوت آزمایشی)', code: 'DEMO-EE', active: true };
const entryYear = { id: 'demo-entry', year: 1403, active: true };
const entryYear1402 = { id: 'demo-entry-1402', year: 1402, active: true };
const curriculum = { id: 'demo-curriculum', universityId: university.id, campusId: campus.id, degreeLevelId: degree.id, majorId: major.id, entryYearId: entryYear.id, version: '1403-demo', name: 'چارت آزمایشی کارشناسی برق ورودی ۱۴۰۳ (غیرمصوب)', status: 'active', createdAt: now() };
const curriculum1402 = { ...curriculum, id: 'demo-curriculum-1402', entryYearId: entryYear1402.id, version: '1402-demo', name: 'چارت آزمایشی کارشناسی برق ورودی ۱۴۰۲ (غیرمصوب)' };
const demo1402CourseIds = ['math2', 'circuits', 'logic', 'english'];
const demo1403CommonCourseIds = ['math2','circuits','physics','logic','lab','english'];
const tracks = [
  { id: 'demo-power', majorId: major.id, name: 'قدرت (دمو)', active: true },
  { id: 'demo-control', majorId: major.id, name: 'کنترل (دمو)', active: true },
];
const sampleCourses: Course[] = DEMO_COURSES.map((c) => ({
  id: c.id, code: c.code, name: c.name, units: c.units,
  category: c.units === 1 ? 'آزمایشگاه' : 'اصلی', active: true,
}));
// Synthetic Math II -> Differential Equations example, NOT an official SRBIAU rule.
sampleCourses.push({ id:'diff', code:'DEMO-109', name:'معادلات دیفرانسیل (نمونه)', units:3,
  category:'اصلی', active:true });
const sampleOfferings: CourseOffering[] = DEMO_COURSES.map((c) => ({
  id: 'off-' + c.id, termId: semester.id, campusId: campus.id,
  courseId: c.id, groupCode: '01', instructor: c.instructor, dayOfWeek: c.day,
  startTime: c.start, endTime: c.end, capacity: 40, enrolledCount: 16, source: 'manual', active: true,
}));
sampleOfferings.push({
  id:'off-diff',termId:semester.id,campusId:campus.id,courseId:'diff',
  rawCourseCode:'DEMO-109',groupCode:'01',instructor:'استاد نمونه معادلات',
  dayOfWeek:'دوشنبه',startTime:'14:00',endTime:'16:00',
  capacity:40,enrolledCount:10,source:'manual',active:true,
});
// Second synthetic class for demonstrating comparison of teachers within one course.
sampleOfferings.push({
  id: 'off-math2-alt', termId: semester.id, campusId: campus.id,
  courseId: 'math2', groupCode: '02', instructor: 'استاد نمونه جایگزین',
  dayOfWeek: 'دوشنبه', startTime: '08:00', endTime: '10:00',
  capacity: 35, enrolledCount: 10, source: 'manual', active: true,
});
const sampleRatings: TeacherRating[] = sampleOfferings.flatMap((o, idx) =>
  [1, 2, 3].map((n) => ({
    reviewerId: `synthetic-reviewer-${n}-${o.courseId}-${o.instructor}`,
    courseId: o.courseId, instructor: o.instructor,
    scores: {
      teachingClarity: Math.min(5, 3 + ((idx + n) % 3)),
      courseOrganization: 4, assessmentFairness: idx % 2 ? 3 : 4,
      studentSupport: 4,
    },
  })),
);
const defaults: AcademicPolicySettings = {
  normalMinUnits: 12, normalMaxUnits: 20, gpaBonusThreshold: 17, gpaBonusMaxUnits: 24,
  summerMinUnits: 1, summerMaxUnits: 8, finalSemesterMaxUnits: 24,
  finalSemesterThresholdUnits: 24, finalSemesterRuleEnabled: true,
};
function initialStore(): DemoStore {
  // Clone fixtures per reset; otherwise add/delete operations mutate the module-level
  // sample arrays and corrupt all subsequent demo sessions.
  return structuredClone({
    registrationDemoVersion: 1,
    collections: {
      '/api/academic/universities': [university],
      '/api/academic/provinces': [province],
      '/api/academic/campuses': [campus],
      '/api/academic/degrees': [degree],
      '/api/academic/majors': [major],
      '/api/academic/tracks': tracks,
      '/api/academic/entry-years': [entryYear1402, entryYear],
      '/api/academic/terms': [semester],
      '/api/academic/courses': sampleCourses,
      '/api/offerings': sampleOfferings,
      '/api/curriculum': [curriculum1402, curriculum],
      '/api/curriculum/rules': [{
        id:'demo-1403-coreq-differential',curriculumId:curriculum.id,
        targetCourseId:'diff',relationshipType:'COREQUISITE',
        expression:{type:'COURSE',courseId:'math2'},
        notes:'سناریوی ساختگی آموزشی برای تمرین ترتیب همنیاز؛ مصوبه رسمی دانشگاه نیست.',
      }],
      '/api/curriculum-courses': [
        { id:'cc-1403-diff',curriculumId:curriculum.id,courseId:'diff',
          classification:'MAJOR_REQUIRED',suggestedSemester:3,active:true,
          course:sampleCourses.find(c=>c.id==='diff') },
        ...DEMO_COURSES.map(c=>({
          id:'cc-1403-'+c.id, curriculumId:curriculum.id,courseId:c.id,classification:'MAJOR_REQUIRED',
          suggestedSemester:3,active:true,
          trackId: c.id==='em' ? 'demo-power' : c.id==='signals' ? 'demo-control' : undefined,
          course:sampleCourses.find(course=>course.id===c.id),
        })),
        ...DEMO_COURSES.filter(c=>demo1402CourseIds.includes(c.id)).map(c=>({
          id:'cc-1402-'+c.id, curriculumId:curriculum1402.id,courseId:c.id,classification:'MAJOR_REQUIRED',
          suggestedSemester:4,active:true,course:sampleCourses.find(course=>course.id===c.id),
        })),
      ],
      '/api/admin/users': [
        { id: 'demo-student', name: 'دانشجوی نمونه', mobile: 'شمارهٔ ساختگی', roles: ['student'] },
        { id: 'demo-department-manager', name: 'مدیر گروه نمونهٔ برق', mobile: 'مدیر ساختگی', roles: ['admin'],
          permissions: ['demand.manage', 'demand.export'], demandScopes: [] },
      ],
    },
    profile: {
      userId: 'demo-student', universityId: university.id, provinceId: province.id,
      campusId: campus.id, degreeLevelId: degree.id, majorId: major.id,
      entryYearId: entryYear.id, curriculumId:curriculum.id, isTrackSelected: false, desiredTrackIds: [],
      currentTermId: semester.id, studentNumber: '1403123456', previousTermGpa: null, updatedAt: now(),
    },
    plan: { selectedOfferingIds: ['off-math2', 'off-physics'], coursePriorities: [], offeringPriorities: {}, wishlistCourseIds: [], journeyStep: 0 },
    passed: [],
    tickets: [{
      id: 'demo-ticket-1', userId: 'demo-student',
      subject: 'نمونه تیکت برای تست گردش پاسخ‌گویی',
      status: 'OPEN', createdAt: '2026-10-25T00:00:00.000Z', updatedAt: '2026-10-25T00:00:00.000Z',
    }],
    messages: [],
    bugs: [{
      id: 'demo-bug-1', userId: 'demo-student',
      title: 'نمونه گزارش باگ دمو', category: 'UI', severity: 'LOW',
      description: 'این مورد کاملاً ساختگی است و فقط برای آزمایش پنل مدیریت ایجاد شده است.',
      pageContext: '/demo/student', status: 'OPEN', createdAt: '2026-10-25T00:00:00.000Z',
    }],
    teacherRatings: sampleRatings,
    importBatches: [],
    importRecords: [],
    demandSurveys: [{
      id:'demo-demand-fall',title:'نیازسنجی آزمایشی برق ورودی ۱۴۰۳',
      description:'فقط برای تست روند ثبت تقاضا و آمار مدیر گروه؛ داده رسمی نیست.',
      targetTermId:semester.id,universityId:university.id,campusId:campus.id,
      degreeLevelId:degree.id,majorId:major.id,curriculumId:curriculum.id,
      entryYearIds:[entryYear.id],trackIds:[],courseIds:demo1403CommonCourseIds,
      recommendedMinimumByCourse:Object.fromEntries(demo1403CommonCourseIds.map(id=>[id,3])),
      status:'DRAFT',createdBy:'demo-manager',createdAt:now(),updatedAt:now(),
    },{
      id:'demo-demand-1403-power',title:'نیازسنجی گرایش قدرت ورودی ۱۴۰۳',
      description:'در این آزمایش، الکترومغناطیس درس اختصاصی گرایش قدرت فرض شده است؛ این نسبت واقعی دانشگاه نیست.',
      targetTermId:semester.id,universityId:university.id,campusId:campus.id,
      degreeLevelId:degree.id,majorId:major.id,curriculumId:curriculum.id,
      entryYearIds:[entryYear.id],trackIds:['demo-power'],courseIds:['math2','em'],
      recommendedMinimumByCourse:{math2:3,em:3},
      status:'DRAFT',createdBy:'demo-manager',createdAt:now(),updatedAt:now(),
    },{
      id:'demo-demand-1403-control',title:'نیازسنجی گرایش کنترل ورودی ۱۴۰۳',
      description:'در این آزمایش، سیگنال‌ها درس اختصاصی گرایش کنترل فرض شده است؛ این نسبت واقعی دانشگاه نیست.',
      targetTermId:semester.id,universityId:university.id,campusId:campus.id,
      degreeLevelId:degree.id,majorId:major.id,curriculumId:curriculum.id,
      entryYearIds:[entryYear.id],trackIds:['demo-control'],courseIds:['math2','signals'],
      recommendedMinimumByCourse:{math2:3,signals:3},
      status:'DRAFT',createdBy:'demo-manager',createdAt:now(),updatedAt:now(),
    },{
      id:'demo-demand-1402',title:'نیازسنجی آزمایشی برق ورودی ۱۴۰۲',
      description:'فهرست درس‌های ورودی ۱۴۰۲ عمداً با ۱۴۰۳ فرق می‌کند تا تفکیک چارت‌ها تست شود.',
      targetTermId:semester.id,universityId:university.id,campusId:campus.id,
      degreeLevelId:degree.id,majorId:major.id,curriculumId:curriculum1402.id,
      entryYearIds:[entryYear1402.id],trackIds:[],courseIds:demo1402CourseIds,
      recommendedMinimumByCourse:Object.fromEntries(demo1402CourseIds.map(id=>[id,3])),
      status:'DRAFT',createdBy:'demo-manager',createdAt:now(),updatedAt:now(),
    }],
    demandResponses: [],
    smsSettings:{mode:'log',senderLine:'',otpTemplate:'کد تأیید درس‌چین: {code}\\nاعتبار: ۲ دقیقه'},
    smsHistory:[],
    academicSettings: { ...defaults },
  }) as DemoStore;
}
let volatileStore: DemoStore | undefined;
function readStore(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_API_STORE_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && obj.collections &&
          typeof obj.collections === 'object' && Array.isArray(obj.passed) &&
          Array.isArray(obj.tickets) && obj.plan && obj.profile) {
        // Upgrade older browser-only demo sessions without touching real users.
        if (!Array.isArray(obj.teacherRatings)) obj.teacherRatings = structuredClone(sampleRatings);
        if (!Array.isArray(obj.collections['/api/curriculum-courses'])) obj.collections['/api/curriculum-courses'] = [];
        if (!Array.isArray(obj.importBatches)) obj.importBatches = [];
        if (!Array.isArray(obj.importRecords)) obj.importRecords = [];
        if (!Array.isArray(obj.demandSurveys)) obj.demandSurveys = structuredClone(initialStore().demandSurveys);
        if (!Array.isArray(obj.demandResponses)) obj.demandResponses = [];
        if (!obj.smsSettings) obj.smsSettings = structuredClone(initialStore().smsSettings);
        if (!Array.isArray(obj.smsHistory)) obj.smsHistory = [];
        if (obj.registrationDemoVersion !== 1) {
          // Introduce the fictional Math II/differential exercise once in old
          // local demo sessions, keeping edits, passed courses and priorities.
          const latest=initialStore();
          for (const [key, identity] of [
            ['/api/academic/courses','diff'],
            ['/api/offerings','off-diff'],
            ['/api/curriculum-courses','cc-1403-diff'],
            ['/api/curriculum/rules','demo-1403-coreq-differential'],
          ]) {
            if (!Array.isArray(obj.collections[key])) obj.collections[key] = [];
            const item=latest.collections[key].find(row=>row.id===identity);
            if (item && !obj.collections[key].some((row:Row)=>row.id===identity)) {
              obj.collections[key].push(structuredClone(item));
            }
          }
          obj.registrationDemoVersion=1;
        }
        return obj as DemoStore;
      }
    }
  } catch { /* unavailable local storage */ }
  return volatileStore ?? initialStore();
}
function saveStore(store: DemoStore) {
  volatileStore = store;
  try { localStorage.setItem(DEMO_API_STORE_KEY, JSON.stringify(store)); }
  catch { /* continue with a volatile session */ }
}
export function resetBrowserDemo() {
  volatileStore = initialStore();
  try { localStorage.removeItem(DEMO_API_STORE_KEY); } catch { /* private mode */ }
}
function good<T>(data: T): ApiResponse<T> { return { success: true, data }; }
function fail(error: string): ApiResponse<any> { return { success: false, error }; }
function bodyJson(options: RequestInit): Record<string, any> {
  if (typeof options.body !== 'string') return {};
  try { const obj = JSON.parse(options.body); return obj && typeof obj === 'object' ? obj : {}; }
  catch { return {}; }
}
function demoChart(s:DemoStore):Curriculum|null{
  const candidates=studentCurriculumCandidates(s.profile,(s.collections['/api/curriculum']||[]) as Curriculum[]);
  return candidates.length===1?candidates[0]:null;
}
function demoSurveyApplies(s:DemoStore,survey:DemandSurvey):boolean{
  const previous=s.demandResponses.find(row=>row.userId==='demo-student'&&row.surveyId===survey.id);
  return demandSurveyMatchesStudent(survey,s.profile,(s.collections['/api/curriculum']||[]) as Curriculum[],
    (s.collections['/api/academic/entry-years']||[]) as EntryYear[])&&
    demandResponseMatchesBinding(survey,s.profile,previous);
}
function demoDemandTracks(s:DemoStore,majorId:string){
  return activeDemandTrackIds(s.collections['/api/academic/tracks'].map(({id,majorId,active})=>({id,majorId,active})),majorId);
}
function demoDemandCourses(s:DemoStore,curriculumId:string,trackIds:readonly string[],activeTracks:ReadonlySet<string>){
  const assignments=s.collections['/api/curriculum-courses'].map(
    ({curriculumId,courseId,trackId,active,classification})=>({curriculumId,courseId,trackId,active,classification}));
  return demandChartCourseIds(assignments,curriculumId,trackIds,activeTracks);
}
function currentCourses(s: DemoStore): Course[] {
  return (s.collections['/api/academic/courses'] || []) as Course[];
}

function currentOfferings(s: DemoStore): CourseOffering[] {
  return (s.collections['/api/offerings'] || []) as CourseOffering[];
}

function isUsableOffering(s: DemoStore, offeringId: unknown): boolean {
  if (typeof offeringId !== 'string') return false;
  const offering = currentOfferings(s).find(o => o.id === offeringId && o.active !== false);
  return Boolean(offering && currentCourses(s).some(c => c.id === offering.courseId && c.active !== false));
}

function demoPassedIds(s:DemoStore):Set<string>{
  return new Set(s.passed.filter(p=>p.status!=='FAILED'&&p.status!=='ABSENT'&&
    (p.grade===undefined||(typeof p.grade==='number'&&Number.isFinite(p.grade)&&p.grade>=10&&p.grade<=20)))
    .map(p=>p.courseId));
}
function demoAssignments(s:DemoStore,includeUnselectedTracks:boolean):CurriculumCourse[]{
  const chart=demoChart(s);
  if(!chart)return [];
  const activeTracks=new Set((s.collections['/api/academic/tracks']||[]).filter(row=>row.active&&row.majorId===s.profile.majorId).map(row=>row.id));
  return ((s.collections['/api/curriculum-courses']||[]) as CurriculumCourse[]).filter(row=>
    row.curriculumId===chart.id&&row.active!==false&&(!row.trackId||
    (activeTracks.has(row.trackId)&&(s.profile.isTrackSelected?row.trackId===s.profile.selectedTrackId:includeUnselectedTracks))));
}
function demoWishlistCatalog(s:DemoStore){
  const passed=demoPassedIds(s);
  const courses=new Map(currentCourses(s).filter(c=>c.active!==false).map(c=>[c.id,c]));
  const result=new Map<string,{id:string;name:string;code:string;units:number;category:Course['category'];suggestedSemester:number}>();
  for(const cc of demoAssignments(s,true)){
    const course=courses.get(cc.courseId);
    if(course&&!passed.has(course.id)&&!result.has(course.id))result.set(course.id,{
      id:course.id,name:course.name,code:course.code,units:course.units,category:course.category,suggestedSemester:cc.suggestedSemester,
    });
  }
  return result;
}
function cleanDemoWishlist(s:DemoStore){
  const catalog=demoWishlistCatalog(s);
  s.plan.wishlistCourseIds=[...new Set((s.plan.wishlistCourseIds||[]).filter(id=>catalog.has(id)))];
}
function academicLimits(s: DemoStore): AcademicLimitInfo {
  const assignments=demoAssignments(s,false);
  const byId=new Map<string,CurriculumCourse>();
  for(const row of assignments){
    // The common assignment takes precedence over an overlapping track row.
    if(!byId.has(row.courseId)||!row.trackId)byId.set(row.courseId,row);
  }
  const courses=currentCourses(s).filter(course=>course.active!==false&&byId.has(course.id));
  const earned=demoPassedIds(s);
  const total=courses.reduce((n,c)=>n+c.units,0);
  const passed=courses.filter(c=>earned.has(c.id)).reduce((n,c)=>n+c.units,0);
  const progress={majorRequiredPassed:0,majorRequiredRemaining:0,trackRequiredPassed:0,trackRequiredRemaining:0,electivesPassed:0,electivesRemaining:0};
  for(const c of courses){
    const type=byId.get(c.id)!.classification;
    const prefix=type==='MAJOR_REQUIRED'?'majorRequired':type==='TRACK_REQUIRED'?'trackRequired':'electives';
    const key=(prefix+(earned.has(c.id)?'Passed':'Remaining')) as keyof typeof progress;
    progress[key]+=c.units;
  }
  return {
    ...defaults, chartProgress:summarizeStudentChartProgress(s.profile,(s.collections['/api/curriculum']||[]) as Curriculum[],demoAssignments(s,true),currentCourses(s),earned), effectiveMinUnits: 0, effectiveMaxUnits: 99,
    isFinalSemester: s.profile.isFinalSemesterOverride === true,
    isGradeA: false, isSummer: false,
    totalCurriculumUnits: total, passedUnits: passed, remainingUnits: total - passed,
    remainingCoursesCount: courses.filter(c=>!earned.has(c.id)).length,
    policySettings: { ...s.academicSettings }, ...progress,
  };
}
function demoEvaluation(s: DemoStore, selectedChart:Curriculum) {
  const courses = currentCourses(s);
  const offerings = currentOfferings(s);
  // In demo ALL visible offerings are previewable, regardless of university rules.
  const results: CourseEligibilityResult[] = offerings.filter(o => isUsableOffering(s, o.id)).map(o => {
    const c = courses.find(course => course.id === o.courseId);
    return {
      offeringId: o.id, courseId: o.courseId, courseCode: c?.code || 'DEMO',
      rawCourseCode: o.rawCourseCode,
      courseName: o.rawCourseName?.trim() || c?.name || 'درس نمونه', units: c?.units || 0, category: c?.category || 'سایر',
      groupCode: o.groupCode, instructor: o.instructor, dayOfWeek: o.dayOfWeek,
      startTime: o.startTime, endTime: o.endTime, capacity: o.capacity,
      enrolledCount: o.enrolledCount, enrolledCountKnown: o.enrolledCountKnown, examDate: o.examDate,
      overallStatus: 'AVAILABLE', isEligible: true, canSelect: true,
      primaryReason: 'فقط دادهٔ ساختگی دمو؛ بررسی آموزشی انجام نشده است.',
      allReasons: ['فقط دادهٔ ساختگی دمو؛ بررسی آموزشی انجام نشده است.'],
      missingPrerequisites: [], missingCorequisites: [], warnings: ['این نتیجه صرفاً برای آزمایش ظاهر سامانه است.'],
    };
  });
  return {
    report: {
      studentId: s.profile.userId, termId: semester.id, curriculumId: selectedChart.id,
      totalOfferingsEvaluated: results.length, eligibleCount: results.length, blockedCount: 0,
      alreadyPassedCount: 0, needsReviewCount: 0, results, evaluatedAt: now(),
    },
    recommendations: results.map((r,i) => ({
      courseId: r.courseId, offeringId: r.offeringId, courseCode: r.courseCode,
      courseName: r.courseName, units: r.units, category: r.category, score: 80-i,
      suggestedSemester: 3, unlockedFutureCoursesCount: 0, unlockedCourseNames: [],
      reasons: ['پیشنهاد صرفاً نمونه؛ موتور قوانین دانشگاه اجرا نشده است.'], priority: 'MEDIUM',
    })),
    academicLimits: academicLimits(s),
    context: { profile: s.profile, curriculum:selectedChart, term: semester, campus, major, tracks: [] },
  };
}
function collectionRoute(endpoint: string) {
  const keys = ['/api/academic/universities', '/api/academic/provinces', '/api/academic/campuses',
    '/api/academic/degrees', '/api/academic/majors', '/api/academic/tracks',
    '/api/academic/entry-years', '/api/academic/terms', '/api/academic/courses',
    '/api/offerings', '/api/curriculum/rules', '/api/curriculum', '/api/admin/users'];
  const key = keys.find(k => endpoint === k || endpoint.startsWith(k + '/'));
  return key ? { key, id: endpoint === key ? null : endpoint.slice(key.length + 1).split('/')[0] } : null;
}
function id() { return 'demo-' + Math.random().toString(36).slice(2,10); }

export async function browserDemoRequest<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  // No request is sent over network. This adapter is never used outside /demo routes.
  const s = readStore(), method = (options.method || 'GET').toUpperCase();
  const path = endpoint.split('?')[0], data = bodyJson(options);
  if (!path.startsWith('/api/')) return fail('مسیر دمو نامعتبر است.');

  if (path === '/api/security/challenge' && method === 'GET')
    return good({enabled:false,siteKey:''}) as ApiResponse<T>;
  if(path==='/api/sms-center/settings'){
    if(method==='GET')return good({...s.smsSettings,readiness:{
      senderConfigured:Boolean(s.smsSettings?.senderLine),apiKeyConfigured:false,
      providerTemplateApproved:false,canDeliver:false,logMode:s.smsSettings?.mode==='log',
    }}) as ApiResponse<T>;
    if(method==='PUT'){
      if(!['log','niazpardaz'].includes(data.mode)||typeof data.senderLine!=='string'||
        !/^[0-9+]*$/.test(data.senderLine)||typeof data.otpTemplate!=='string'||
        data.otpTemplate.length>320||(data.otpTemplate.match(/\{code\}/g)||[]).length!==1){
        return fail('قالب پیامک دمو نامعتبر است.');
      }
      s.smsSettings={mode:data.mode,senderLine:data.senderLine,otpTemplate:data.otpTemplate};
      saveStore(s);
      return good({...s.smsSettings,readiness:{
        senderConfigured:Boolean(data.senderLine),apiKeyConfigured:false,
        providerTemplateApproved:false,canDeliver:false,logMode:data.mode==='log',
      }}) as ApiResponse<T>;
    }
  }
  if(path==='/api/sms-center/history' && method==='GET') return good(s.smsHistory||[]) as ApiResponse<T>;

  if (path === '/api/demo/teacher-ratings') {
    const courseId = new URL(endpoint, 'https://demo.invalid').searchParams.get('courseId');
    if (method === 'GET') {
      if (!courseId) return fail('شناسه درس مشخص نشده است.');
      const instructors = (s.collections['/api/offerings'] || [])
        .filter(o => o.courseId === courseId && o.active)
        .map(o => String(o.instructor || ''));
      return good(summarizeCourseTeachers(courseId, instructors, s.teacherRatings || [])) as ApiResponse<T>;
    }
    if (method === 'PUT') {
      const courseId = data.courseId, instructor = data.instructor;
      if (typeof courseId !== 'string' || typeof instructor !== 'string' || !courseId || !instructor || !validRatingScores(data.scores)
        || Object.keys(data).some(key => !['courseId', 'instructor', 'scores'].includes(key))) {
        return fail('فقط چهار امتیاز صحیح بین ۱ تا ۵ برای استاد و درس مجاز است؛ نظر متنی پذیرفته نمی‌شود.');
      }
      const offeringExists = (s.collections['/api/offerings'] || [])
        .some(o => o.active && o.courseId === courseId && o.instructor === instructor);
      if (!offeringExists) return fail('این استاد در گروه‌های فعال درس نمونه وجود ندارد.');
      s.teacherRatings ||= [];
      s.teacherRatings = s.teacherRatings.filter(r => !(r.courseId === courseId && r.instructor === instructor && r.reviewerId === 'demo-student'));
      s.teacherRatings.push({ reviewerId: 'demo-student', courseId, instructor, scores: data.scores });
      saveStore(s);
      return good(summarizeCourseTeachers(courseId,
        (s.collections['/api/offerings'] || []).filter(o => o.courseId === courseId && o.active).map(o => String(o.instructor || '')),
        s.teacherRatings)) as ApiResponse<T>;
    }
    return fail('درخواست ارزشیابی دمو پشتیبانی نمی‌شود.');
  }
  // Demand module is a separate local workflow, never a real academic enrollment.
  const aggregateMatch=/^\/api\/demand\/surveys\/([^/]+)\/aggregate$/.exec(path);
  if(aggregateMatch&&method==='POST'){
    const managerDemo=typeof window!=='undefined'&&(window.location.pathname.replace(/\/$/,'')==='/demo/admin'||/^#\/demo\/admin(?:\?|$)/.test(window.location.hash||''));
    const ids=data?.surveyIds;
    if(!managerDemo||!Array.isArray(ids)||ids.length>DEMAND_AGGREGATE_MAX||ids.some(id=>typeof id!=='string')||Object.keys(data).some(k=>k!=='surveyIds'))return fail('گزارش تجمیعی در دسترسی شما نیست.');
    const anchor=s.demandSurveys.find(x=>x.id===aggregateMatch[1]);
    const selected=anchor&&validAggregateSelection(anchor,s.demandSurveys,ids);
    if(!selected)return fail('گزارش تجمیعی در دسترسی شما نیست.');
    return good(aggregateDemand(selected,s.demandResponses)) as ApiResponse<T>;
  }
  if(path==='/api/demand/multi-cohort-drafts'&&method==='GET'){
    const managerDemo=typeof window!=='undefined'&&(window.location.pathname.replace(/\/$/,'')==='/demo/admin'||/^#\/demo\/admin(?:\?|$)/.test(window.location.hash||''));
    const params=new URL(endpoint,'https://demo.invalid').searchParams;
    const scope={universityId:university.id,campusId:campus.id,degreeLevelId:degree.id,majorId:major.id};
    if(!managerDemo||Object.entries(scope).some(([k,v])=>params.get(k)!==v)||!params.get('targetTermId'))return fail('دسترسی به طرح این حوزه مجاز نیست.');
    return good((s.demandMultiCohortDrafts||[]).filter(d=>d.targetTermId===params.get('targetTermId')&&Object.entries(scope).every(([k,v])=>d[k as keyof typeof scope]===v))) as ApiResponse<T>;
  }
  const planEdit=/^\/api\/demand\/multi-cohort-drafts\/([^/]+)$/.exec(path);
  if(((path==='/api/demand/multi-cohort-preflight'||path==='/api/demand/multi-cohort-drafts')&&method==='POST')||(planEdit&&method==='PUT')){
    const saving=path.endsWith('-drafts')||!!planEdit;
    const managerDemo=typeof window!=='undefined'&&(window.location.pathname.replace(/\/$/,'')==='/demo/admin'||/^#\/demo\/admin(?:\?|$)/.test(window.location.hash||''));
    const scope={universityId:university.id,campusId:campus.id,degreeLevelId:degree.id,majorId:major.id};
    if(!managerDemo||Object.entries(scope).some(([k,v])=>data[k]!==v)||
      Object.keys(data).some(k=>![...Object.keys(scope),'targetTermId','cohorts',...(saving?['title']:[]),...(planEdit?['expectedRevision']:[])].includes(k))||
      (saving&&(typeof data.title!=='string'||data.title.trim().length<5||data.title.trim().length>160))||
      typeof data.targetTermId!=='string'||!Array.isArray(data.cohorts)||data.cohorts.length>MAX_MULTI_COHORTS||
      data.cohorts.some(c=>!c||typeof c.entryYearId!=='string'||typeof c.curriculumId!=='string'||!Array.isArray(c.courseIds)||c.courseIds.some((id:unknown)=>typeof id!=='string')||
        !c.recommendedMinimumByCourse||typeof c.recommendedMinimumByCourse!=='object'||Array.isArray(c.recommendedMinimumByCourse)||Object.keys(c).some(k=>!['entryYearId','curriculumId','courseIds','recommendedMinimumByCourse','trackIds'].includes(k))||
        (c.trackIds!==undefined&&(!Array.isArray(c.trackIds)||c.trackIds.length>1||c.trackIds.some((id:unknown)=>typeof id!=='string')))))return fail('طرح نیازسنجی چندورودی معتبر نیست.');
    const result=preflightMultiCohortPlan(data as MultiCohortPlan,(s.collections['/api/curriculum']||[]) as Curriculum[],
      (s.collections['/api/academic/entry-years']||[]) as EntryYear[],(s.collections['/api/curriculum-courses']||[]) as CurriculumCourse[],
      currentCourses(s),demoDemandTracks(s,scope.majorId),s.collections['/api/academic/terms'] as {id:string}[]);
    if(!result.ok)return fail('چارت یا درس‌های یکی از ورودی‌ها معتبر نیست.');
    if(!saving)return good(result) as ApiResponse<T>;
    const rows=s.demandMultiCohortDrafts||[];
    const matches=planEdit?rows.filter(d=>d.id===decodeURIComponent(planEdit[1])):[];
    const original=matches.length===1?matches[0]:undefined;
    if(planEdit&&(!original||original.targetTermId!==data.targetTermId||Object.entries(scope).some(([k,v])=>original[k as keyof typeof scope]!==v)||!Number.isSafeInteger(data.expectedRevision)||data.expectedRevision!==(original.revision??1)||data.expectedRevision>=Number.MAX_SAFE_INTEGER))return fail('نسخه یا دسترسی طرح معتبر نیست.');
    if(!planEdit&&rows.filter(d=>d.targetTermId===data.targetTermId).length>=MAX_MULTI_COHORT_DRAFTS_PER_SCOPE)return fail('سقف طرح‌های ذخیره‌شده پر شده است.');
    const draft:MultiCohortDraft={...scope,targetTermId:data.targetTermId,cohorts:structuredClone(data.cohorts.map((c:any)=>({...c,trackIds:c.trackIds||[]}))),title:data.title.trim(),id:original?.id||'demo-plan-'+crypto.randomUUID(),createdAt:original?.createdAt||now(),updatedAt:now(),revision:original?(original.revision??1)+1:1,createdSurveyGroupId:original?.createdSurveyGroupId};
    s.demandMultiCohortDrafts=original?rows.map(d=>d===original?draft:d):[...rows,draft];saveStore(s);
    return good(draft) as ApiResponse<T>;
  }

  const createGroupMatch=/^\/api\/demand\/multi-cohort-drafts\/([^/]+)\/create-group$/.exec(path);
  if(createGroupMatch&&method==='POST'){
    const managerDemo=typeof window!=='undefined'&&(window.location.pathname.replace(/\/$/,'')==='/demo/admin'||/^#\/demo\/admin(?:\?|$)/.test(window.location.hash||''));
    const rows=s.demandMultiCohortDrafts||[],matches=rows.filter(d=>d.id===decodeURIComponent(createGroupMatch[1])),draft=matches.length===1?matches[0]:undefined;
    if(!managerDemo||!draft||draft.universityId!==university.id||draft.campusId!==campus.id||draft.degreeLevelId!==degree.id||draft.majorId!==major.id)return fail('طرح نیازسنجی یافت نشد.');
    if(draft.createdSurveyGroupId||data.expectedRevision!==(draft.revision??1))return fail('طرح قبلاً استفاده شده یا نسخهٔ آن تغییر کرده است.');
    const plan={...draft,cohorts:draft.cohorts.map(c=>({...c,trackIds:c.trackIds||[]}))};
    const valid=preflightMultiCohortPlan(plan,s.collections['/api/curriculum'] as Curriculum[],[entryYear,entryYear1402],
      s.collections['/api/curriculum-courses'] as CurriculumCourse[],currentCourses(s),demoDemandTracks(s,major.id),s.collections['/api/academic/terms'] as {id:string}[]);
    if(!valid.ok)return fail('چارت، گرایش یا درس‌های طرح تغییر کرده‌اند.');
    const groupId='demo-demand-group-'+crypto.randomUUID(),stamp=now();
    const children:DemandSurvey[]=plan.cohorts.map((choice,index)=>{
      const year=[entryYear,entryYear1402].find(y=>y.id===choice.entryYearId)!;
      return {id:id(),title:(draft.title.slice(0,130)+' — ورودی '+year.year).slice(0,160),description:'',targetTermId:draft.targetTermId,
        universityId:draft.universityId,campusId:draft.campusId,degreeLevelId:draft.degreeLevelId,majorId:draft.majorId,
        curriculumId:choice.curriculumId,entryYearIds:[choice.entryYearId],trackIds:[...(choice.trackIds||[])],
        courseIds:[...choice.courseIds],recommendedMinimumByCourse:{...choice.recommendedMinimumByCourse},questions:[],
        status:'DRAFT',createdBy:'demo-manager',createdAt:stamp,updatedAt:stamp,
        multiCohortGroupId:groupId,multiCohortGroupTitle:draft.title,multiCohortGroupSize:plan.cohorts.length,multiCohortGroupIndex:index};
    });
    const updated={...draft,cohorts:plan.cohorts,createdSurveyGroupId:groupId,revision:(draft.revision??1)+1,updatedAt:stamp};
    s.demandSurveys.push(...children);s.demandMultiCohortDrafts=rows.map(d=>d===draft?updated:d);saveStore(s);
    return good({id:groupId,title:draft.title,status:'DRAFT',revision:updated.revision,surveys:children.map(x=>({id:x.id,title:x.title,status:x.status,entryYearId:x.entryYearIds[0],courseCount:x.courseIds.length}))}) as ApiResponse<T>;
  }
  const groupParticipantsMatch=/^\/api\/demand\/multi-cohort-groups\/([^/]+)\/participants(\/export)?$/.exec(path);
  if(groupParticipantsMatch){
    const managerDemo=typeof window!=='undefined'&&(window.location.pathname.replace(/\/$/,'')==='/demo/admin'||/^#\/demo\/admin(?:\?|$)/.test(window.location.hash||''));
    if(!managerDemo||method!=='POST')return fail('گزارش خصوصی فقط در محیط مدیر نمونه در دسترس است.');
    const groupId=decodeURIComponent(groupParticipantsMatch[1]);
    const children=s.demandSurveys.filter(x=>x.multiCohortGroupId===groupId);
    const size=children[0]?.multiCohortGroupSize;
    if(!size||children.length!==size||new Set(children.map(x=>x.multiCohortGroupIndex)).size!==size||
      children.some(x=>x.multiCohortGroupSize!==size||x.universityId!==university.id||x.campusId!==campus.id||x.degreeLevelId!==degree.id||x.majorId!==major.id))
      return fail('گروه فرم‌ها ناقص یا خارج از حوزهٔ آزمایشی است.');
    if(!data||typeof data!=='object'||Array.isArray(data)||
      Object.keys(data).some(k=>!['cohort','track','trackState','page','query','course','graduation','responseState','includeAnswers','sort'].includes(k))||
      ['cohort','track','query','course'].some(k=>data[k]!==undefined&&(typeof data[k]!=='string'||data[k].length>120))||
      (data.trackState!==undefined&&data.trackState!=='undeclared')||(data.track&&data.trackState)||
        (data.sort!==undefined&&!DEMAND_PARTICIPANT_SORTS.some(sort=>sort===data.sort))||
      (data.includeAnswers!==undefined&&typeof data.includeAnswers!=='boolean')||
      (data.responseState!==undefined&&!['with-courses','without-courses'].includes(data.responseState))||
        (data.graduation!==undefined&&!['YES','NO','UNKNOWN'].includes(data.graduation))||
      (data.page!==undefined&&(!Number.isInteger(data.page)||data.page<1||data.page>999999)))return fail('فیلتر گزارش نامعتبر است.');
    const download=Boolean(groupParticipantsMatch[2]);
    if(download&&data.includeAnswers)return fail('پاسخ‌های اختصاصی در خروجی فهرست قرار نمی‌گیرند.');
    const result=demandGroupParticipants(children,s.demandResponses,{
      cohorts:new Map([[entryYear.id,String(entryYear.year)],[entryYear1402.id,String(entryYear1402.year)]]),
        majors:new Map([[major.id,major.name]]),degrees:new Map([[degree.id,degree.name]]),
      tracks:new Map(tracks.map(t=>[t.id,t.name])),courses:new Map(currentCourses(s).map(c=>[c.id,c])),
    },{...data,page:data.page||1} as DemandParticipantFilter,download);
    if(download&&result.total>DEMAND_PARTICIPANT_EXPORT_MAX)return fail('محدوده گزارش را کوچک‌تر کنید.');
    return good({...result,groupId}) as ApiResponse<T>;
  }
  const groupMatch=/^\/api\/demand\/multi-cohort-groups\/([^/]+)(?:\/status)?$/.exec(path);
  if(groupMatch){
    const managerDemo=typeof window!=='undefined'&&(window.location.pathname.replace(/\/$/,'')==='/demo/admin'||/^#\/demo\/admin(?:\?|$)/.test(window.location.hash||''));
    if(!managerDemo)return fail('دسترسی به گروه فرم‌ها مجاز نیست.');
    const groupId=decodeURIComponent(groupMatch[1]),children=s.demandSurveys.filter(x=>x.multiCohortGroupId===groupId);
    if(!children.length)return fail('گروه فرم‌ها یافت نشد.');
    const size=children[0].multiCohortGroupSize;
    if(!size||children.length!==size||new Set(children.map(x=>x.multiCohortGroupIndex)).size!==size)return fail('گروه فرم‌ها ناقص است.');
    const statuses=new Set(children.map(x=>x.status)),status=statuses.size===1?children[0].status:'MIXED';
    const summary=()=>({id:groupId,title:children[0].multiCohortGroupTitle||children[0].title,status:children.every(x=>x.status===children[0].status)?children[0].status:'MIXED',
      surveys:[...children].sort((a,b)=>a.multiCohortGroupIndex!-b.multiCohortGroupIndex!).map(x=>({id:x.id,title:x.title,status:x.status,entryYearId:x.entryYearIds[0],courseCount:x.courseIds.length}))});
    if(path.endsWith('/status')&&method==='PUT'){
      const transitions:Record<string,string[]>={DRAFT:['OPEN','ARCHIVED'],OPEN:['CLOSED'],CLOSED:['OPEN','ARCHIVED'],ARCHIVED:[]};
      if(status==='MIXED'||!transitions[status]?.includes(data.status))return fail('انتقال وضعیت گروه مجاز نیست.');
      if(data.status==='OPEN'){
        for(const x of children){
          const chart=(s.collections['/api/curriculum'] as Curriculum[]).filter(c=>c.id===x.curriculumId);
          if(chart.length!==1||chart[0].status!=='active'||chart[0].entryYearId!==x.entryYearIds[0]||
            !demoDemandCourses(s,x.curriculumId,x.trackIds,demoDemandTracks(s,x.majorId)).size||
            x.courseIds.some(courseId=>!demoDemandCourses(s,x.curriculumId,x.trackIds,demoDemandTracks(s,x.majorId)).has(courseId)))return fail('چارت یا درس یکی از ورودی‌ها دیگر معتبر نیست.');
        }
      }
      children.forEach(x=>{x.status=data.status;x.updatedAt=now();});saveStore(s);return good(summary()) as ApiResponse<T>;
    }
    return good(summary()) as ApiResponse<T>;
  }

  if(path==='/api/demand/audience-preview'&&method==='GET'){
    const managerDemo=typeof window!=='undefined'&&(
      window.location.pathname.replace(/\/$/,'')==='/demo/admin'||
      /^#\/demo\/admin(?:\?|$)/.test(window.location.hash || ''));
    if(!managerDemo)return fail('پیش‌نمایش فقط در محیط مدیر نمونه در دسترس است.');
    const args=new URL(endpoint,'https://demo.invalid').searchParams;
    const scope={universityId:university.id,campusId:campus.id,degreeLevelId:degree.id,majorId:major.id};
    if(Object.entries(scope).some(([field,id])=>args.get(field)!==id))return fail('حوزهٔ آزمایشی معتبر نیست.');
    return good(previewDemandAudience(scope,(s.collections['/api/curriculum']||[]) as Curriculum[],
      [entryYear,entryYear1402], (s.collections['/api/curriculum-courses']||[]) as CurriculumCourse[],
      currentCourses(s),demoDemandTracks(s,scope.majorId))) as ApiResponse<T>;
  }
  if (path === '/api/demand/surveys' && method === 'GET') {
    const studentView = new URL(endpoint, 'https://demo.invalid').searchParams.get('view')==='student' ||
      (typeof window !== 'undefined' && (
        window.location.pathname === '/demo/student' ||
        /^#\/demo\/student(?:\?|$)/.test(window.location.hash || '')
      ));
    const at=Date.now();
    const rows=s.demandSurveys.map(survey=>({...survey,canRespond:demoSurveyApplies(s,survey)&&
      demandWindowPhase(survey,at)==='active'}));
    return good(studentView?rows.filter(survey=>survey.canRespond||
      s.demandResponses.some(response=>response.userId==='demo-student'&&response.surveyId===survey.id))
      .map(survey=>studentDemandSurvey(survey,survey.canRespond)):rows) as ApiResponse<T>;
  }
  if (path === '/api/demand/surveys' && method === 'POST') {
    const chart=s.collections['/api/curriculum'].find(row=>row.id===data.curriculumId);
    const selectedTrackIds = Array.isArray(data.trackIds) ? data.trackIds : [];
    const validTrackIds=demoDemandTracks(s,chart?.majorId??'');
    const validCourseIds=demoDemandCourses(s,data.curriculumId,
      selectedTrackIds,validTrackIds);
    if (!Array.isArray(data.courseIds) || data.courseIds.length === 0 ||
      !chart || typeof data.title !== 'string' || data.title.trim().length < 5 ||
      data.title.length > 160 || typeof data.description !== 'string' ||
      data.description.length > 1000 || data.targetTermId !== semester.id ||
      data.universityId !== chart.universityId || data.campusId !== chart.campusId ||
      data.degreeLevelId !== chart.degreeLevelId || data.majorId !== chart.majorId ||
      !Array.isArray(data.entryYearIds) || data.entryYearIds.length!==1 ||
      data.entryYearIds[0]!==chart.entryYearId || !Array.isArray(data.trackIds) ||
      data.trackIds.length>1 || new Set(data.courseIds).size !== data.courseIds.length ||
      data.trackIds.some((trackId:string)=>!validTrackIds.has(trackId)) ||
      data.courseIds.some((courseId:string)=>!validCourseIds.has(courseId)||
        !currentCourses(s).some(c=>c.id===courseId&&c.active)) ||
      !data.recommendedMinimumByCourse ||
      typeof data.recommendedMinimumByCourse !== 'object' ||
      Array.isArray(data.recommendedMinimumByCourse) ||
      Object.entries(data.recommendedMinimumByCourse).some(([courseId, minimum]) =>
        !data.courseIds.includes(courseId) || typeof minimum !== 'number' ||
        !Number.isInteger(minimum) || minimum < 0 || minimum > 500)) {
      return fail('برای ساخت نیازسنجی، اطلاعات فرم، چارت و درس‌های معتبر نمونه لازم است.');
    }
    const checkedQuestions=parseDemandQuestions(data.questions);
    if(!checkedQuestions.ok)return fail(checkedQuestions.error||'سؤال‌های فرم نمونه معتبر نیستند.');
    if(!validDemandWindow(data.startsAt,data.endsAt))
      return fail('پایان فرم باید پس از شروع باشد.');
    // Match the typed real survey schema; never persist an unchecked body spread.
    const currentTime = now();
    const record: DemandSurvey = {
      id: id(),
      title: data.title.trim(),
      description: data.description.trim(),
      targetTermId: data.targetTermId,
      universityId: chart.universityId,
      campusId: chart.campusId,
      degreeLevelId: chart.degreeLevelId,
      majorId: chart.majorId,
      curriculumId: chart.id,
      entryYearIds: [...data.entryYearIds],
      trackIds: [...data.trackIds],
      courseIds: [...data.courseIds],
      recommendedMinimumByCourse: { ...data.recommendedMinimumByCourse },
      questions:checkedQuestions.questions,
      startsAt: typeof data.startsAt === 'string' ? data.startsAt : undefined,
      endsAt: typeof data.endsAt === 'string' ? data.endsAt : undefined,
      status: 'DRAFT',
      createdBy: 'demo-manager',
      createdAt: currentTime,
      updatedAt: currentTime,
    };
    s.demandSurveys.push(record);saveStore(s);return good(record) as ApiResponse<T>;
  }
  const demandRoute = path.match(/^\/api\/demand\/surveys\/([^/]+)(?:\/(response|report|participants|participants\/export|status|draft|summary\.csv|questions\.csv|answers\.csv|export\.csv))?$/);
  if (demandRoute) {
    const survey = s.demandSurveys.find(row=>row.id===demandRoute[1]);
    if(!survey)return fail('نیازسنجی نمونه یافت نشد.');
    const operation=demandRoute[2];
    if(survey.multiCohortGroupId&&method==='PUT'&&(operation==='draft'||operation==='status'))return fail('فرم وابسته فقط از مسیر گروه مدیریت می‌شود.');
    if(operation==='draft'&&method==='PUT'){
      if(survey.status!=='DRAFT'||s.demandResponses.some(r=>r.surveyId===survey.id))
        return fail('فرم منتشرشده یا دارای پاسخ قابل تغییر نیست.');
      const checked=parseDemandQuestions(data.questions);
      if(!checked.ok||typeof data.title!=='string'||data.title.trim().length<5||
        data.title.length>160||typeof data.description!=='string'||data.description.length>1000)
        return fail(checked.error||'ویرایش پیش‌نویس معتبر نیست.');
      const startsAt = data.startsAt === undefined ? survey.startsAt : data.startsAt ?? undefined;
      const endsAt = data.endsAt === undefined ? survey.endsAt : data.endsAt ?? undefined;
      if(!validDemandWindow(startsAt,endsAt))
        return fail('بازهٔ زمانی معتبر نیست.');
      if(data.courseIds!==undefined||data.recommendedMinimumByCourse!==undefined){
        const chart=s.collections['/api/curriculum'].find(c=>c.id===survey.curriculumId);
        const allowed=chart?demoDemandCourses(s,chart.id,
          survey.trackIds||[],demoDemandTracks(s,chart.majorId)):new Set<string>();
        if(!Array.isArray(data.courseIds)||!data.courseIds.length||data.courseIds.length>100||
          !data.recommendedMinimumByCourse||typeof data.recommendedMinimumByCourse!=='object'||
          Array.isArray(data.recommendedMinimumByCourse)||
          new Set(data.courseIds).size!==data.courseIds.length||
          data.courseIds.some((id:string)=>!allowed.has(id)||!currentCourses(s).some(c=>c.id===id&&c.active))||
          Object.entries(data.recommendedMinimumByCourse).some(([id,minimum])=>
            !data.courseIds.includes(id)||typeof minimum!=='number'||
            !Number.isInteger(minimum)||minimum<0||minimum>500)){
          return fail('درس‌ها یا حدنصاب‌ها با چارت پیش‌نویس سازگار نیستند.');
        }
      }
      if(data.targetTermId!==undefined && data.targetTermId!==semester.id)
        return fail('نیمسال هدف معتبر نیست.');
      survey.title=data.title.trim();survey.description=data.description.trim();
      survey.questions=checked.questions;
      if(data.courseIds){survey.courseIds=[...data.courseIds];
        survey.recommendedMinimumByCourse={...data.recommendedMinimumByCourse};}
      if(data.targetTermId)survey.targetTermId=data.targetTermId;
      survey.startsAt=startsAt;
      survey.endsAt=endsAt;
      survey.updatedAt=now();saveStore(s);return good(survey) as ApiResponse<T>;
    }
    if(operation==='status' && method==='PUT'){
      if(!['OPEN','CLOSED','ARCHIVED'].includes(data.status))return fail('وضعیت نیازسنجی نامعتبر است.');
      const allowed:Record<string,string[]>={DRAFT:['OPEN','ARCHIVED'],OPEN:['CLOSED'],CLOSED:['OPEN','ARCHIVED'],ARCHIVED:[]};
      if(!allowed[survey.status].includes(data.status))return fail('انتقال وضعیت نیازسنجی مجاز نیست.');
      survey.status=data.status;survey.updatedAt=now();saveStore(s);return good(survey) as ApiResponse<T>;
    }
    if(operation==='response' && method==='GET'){
      return good(s.demandResponses.find(x=>x.surveyId===survey.id&&x.userId==='demo-student')||null) as ApiResponse<T>;
    }
    if(operation==='response' && method==='PUT'){
      if(!demoSurveyApplies(s,survey)||demandWindowPhase(survey,Date.now())!=='active')
        return fail('نیازسنجی بسته، خارج از بازه یا نامنطبق است.');
      const checkedAnswers=validateDemandAnswers(survey.questions||[],data.answers);
      if(!checkedAnswers.ok)return fail(checkedAnswers.error||'پاسخ سؤال‌ها معتبر نیست.');
      if(!Array.isArray(data.courseIds)||new Set(data.courseIds).size!==data.courseIds.length||
        data.courseIds.some((courseId:string)=>!survey.courseIds.includes(courseId))||
        !/^[0-9۰-۹٠-٩]{6,20}$/.test(data.studentNumber||'') ||
        !['YES','NO','UNKNOWN'].includes(data.anticipatedGraduation))return fail('انتخاب‌ها یا شماره دانشجویی نامعتبرند.');
      const old=s.demandResponses.find(x=>x.surveyId===survey.id&&x.userId==='demo-student');
      const response:DemandResponse={
        id:old?.id||id(),surveyId:survey.id,userId:'demo-student',
        studentNumber:String(data.studentNumber),
        anticipatedGraduation:data.anticipatedGraduation,courseIds:data.courseIds,
        answers:checkedAnswers.answers,
        snapshot:{...(survey.curriculumId?{curriculumId:survey.curriculumId}:{}),
          studentName:'دانشجوی نمونه',campusId:s.profile.campusId,majorId:s.profile.majorId,
          entryYearId:s.profile.entryYearId,isTrackSelected:s.profile.isTrackSelected,
          selectedTrackId:s.profile.selectedTrackId},
        submittedAt:old?.submittedAt||now(),updatedAt:now(),
      };
      s.demandResponses=s.demandResponses.filter(x=>x.surveyId!==survey.id||x.userId!=='demo-student');
      s.demandResponses.push(response);s.profile.studentNumber=response.studentNumber;saveStore(s);
      return good(response) as ApiResponse<T>;
    }
    if(operation==='report' && method==='GET')return good({...summarizeDemand(survey,s.demandResponses),
      dependency:demandDependencyReport(survey,(s.collections['/api/curriculum']||[]) as Curriculum[],
        (s.collections['/api/curriculum-courses']||[]) as CurriculumCourse[],(s.collections['/api/curriculum/rules']||[]) as AcademicRule[],tracks)}) as ApiResponse<T>;
    if((operation==='participants'||operation==='participants/export')&&method==='POST'){
      const managerDemo=typeof window!=='undefined'&&(window.location.pathname.replace(/\/$/,'')==='/demo/admin'||/^#\/demo\/admin(?:\?|$)/.test(window.location.hash||''));
      if(!managerDemo)return fail('گزارش خصوصی فقط در محیط مدیر نمونه در دسترس است.');
      if(Object.keys(data).some(k=>!['cohort','track','trackState','page','query','course','graduation','responseState','includeAnswers','sort'].includes(k))||
        ['cohort','track','query','course'].some(k=>data[k]!==undefined&&(typeof data[k]!=='string'||data[k].length>120))||
        (data.trackState!==undefined&&data.trackState!=='undeclared')||(data.track&&data.trackState)||
        (data.sort!==undefined&&!DEMAND_PARTICIPANT_SORTS.some(sort=>sort===data.sort))||
        (data.includeAnswers!==undefined&&typeof data.includeAnswers!=='boolean')||
        (data.responseState!==undefined&&!['with-courses','without-courses'].includes(data.responseState))||
        (data.graduation!==undefined&&!['YES','NO','UNKNOWN'].includes(data.graduation))||
        (data.page!==undefined&&(!Number.isInteger(data.page)||data.page<1||data.page>999999)))return fail('فیلتر گزارش نامعتبر است.');
      if(operation==='participants/export'&&data.includeAnswers)return fail('پاسخ‌های اختصاصی در خروجی فهرست قرار نمی‌گیرند.');
      const filter={...data,page:data.page||1} as DemandParticipantFilter;
      const result=demandParticipants(survey,s.demandResponses,{
        cohorts:new Map([[entryYear.id,String(entryYear.year)],[entryYear1402.id,String(entryYear1402.year)]]),
        majors:new Map([[major.id,major.name]]),degrees:new Map([[degree.id,degree.name]]),
        tracks:new Map(tracks.map(t=>[t.id,t.name])),courses:new Map(currentCourses(s).map(c=>[c.id,c])),
      },filter,operation==='participants/export');
      if(operation==='participants/export'&&result.total>DEMAND_PARTICIPANT_EXPORT_MAX)return fail('محدوده گزارش را کوچک‌تر کنید.');
      return good({...result,surveyId:survey.id}) as ApiResponse<T>;
    }
    if(operation==='participants'&&method==='GET'){
      const managerDemo=typeof window!=='undefined'&&(
        window.location.pathname.replace(/\/$/,'')==='/demo/admin'||
        /^#\/demo\/admin(?:\?|$)/.test(window.location.hash));
      if(!managerDemo)return fail('گزارش خصوصی فقط در محیط مدیر نمونه در دسترس است.');
      const params=new URL(endpoint,'https://demo.invalid').searchParams;
      const cohort=params.get('cohort')||undefined,track=params.get('track')||undefined;
      const trackState=params.get('trackState');
      const page=params.get('page')||'1';
      if(!/^[1-9]\d{0,5}$/.test(page)||(trackState!==null&&trackState!=='undeclared')||(track&&trackState))
        return fail('فیلتر گزارش دانشجویان معتبر نیست.');
      return good(demandParticipants(survey,s.demandResponses,{
        cohorts:new Map([[entryYear.id,String(entryYear.year)],[entryYear1402.id,String(entryYear1402.year)]]),
        majors:new Map([[major.id,major.name]]),degrees:new Map([[degree.id,degree.name]]),
        tracks:new Map(tracks.map(track=>[track.id,track.name])),
        courses:new Map(currentCourses(s).map(course=>[course.id,course])),
      },{cohort,track,trackState:trackState==='undeclared'?'undeclared':undefined,page:Number(page)})) as ApiResponse<T>;
    }
    if(operation==='summary.csv'&&method==='GET')return good({
      csv:exportDemandSummaryCsv(survey,s.demandResponses,
        new Map(currentCourses(s).map(c=>[c.id,c.name])),
        new Map(currentCourses(s).map(c=>[c.id,c.code]))),
    }) as ApiResponse<T>;
    if(operation==='questions.csv'&&method==='GET')return good({
      csv:exportDemandQuestionSummaryCsv(survey,s.demandResponses),
    }) as ApiResponse<T>;
    if(operation==='answers.csv'&&method==='GET')return good({
      csv:exportDemandAnswersCsv(survey,s.demandResponses),
    }) as ApiResponse<T>;
    if(operation==='export.csv' && method==='GET') {
      const csv=exportDemandCsv(survey,s.demandResponses,
        new Map(currentCourses(s).map(course=>[course.id,course.name])),
        new Map([[entryYear.id,String(entryYear.year)],[entryYear1402.id,String(entryYear1402.year)]]),
        new Map(tracks.map(t=>[t.id,t.name])),new Map([[major.id,major.name]]));
      return good({csv}) as ApiResponse<T>;
    }
  }
  const demoCurriculumMatch = path.match(/^\/api\/curriculum\/([^/]+)\/full$/);
  if (demoCurriculumMatch && method === 'GET') {
    const selectedChart=s.collections['/api/curriculum'].find(row=>row.id===demoCurriculumMatch[1]);
    if(!selectedChart)return fail('چارت ورودی مورد نظر در دمو موجود نیست.');
    return good({curriculum:selectedChart,
      courses:(s.collections['/api/curriculum-courses']||[]).filter(row=>row.curriculumId===selectedChart.id),
      prerequisites:(s.collections['/api/curriculum/rules']||[]).filter(rule=>rule.curriculumId===selectedChart.id&&rule.relationshipType==='PREREQUISITE'),
      corequisites:(s.collections['/api/curriculum/rules']||[]).filter(rule=>rule.curriculumId===selectedChart.id&&rule.relationshipType==='COREQUISITE')}) as ApiResponse<T>;
  }
  if(path==='/api/demo/academic-cohort' && method==='PUT') {
    if(![entryYear.id,entryYear1402.id].includes(data.entryYearId))return fail('ورودی دمو معتبر نیست.');
    const selectedTrackId=typeof data.selectedTrackId==='string'&&data.selectedTrackId ? data.selectedTrackId : null;
    if(selectedTrackId && (data.entryYearId!==entryYear.id ||
      !tracks.some(track=>track.id===selectedTrackId)))return fail('گرایش با ورودی آزمایشی تطابق ندارد.');
    // The scenario selector is deliberately separate from ordinary profile
    // writes. Only synthetic cohorts can be selected in this local sandbox.
    const proposed={...s.profile,entryYearId:data.entryYearId,curriculumId:undefined,
      isTrackSelected:!!selectedTrackId,selectedTrackId,desiredTrackIds:[],updatedAt:now()};
    const candidates=studentCurriculumCandidates(proposed,(s.collections['/api/curriculum']||[]) as Curriculum[]);
    if(candidates.length!==1)return fail('چارت فعال و یکتای سناریوی نمونه موجود نیست.');
    s.profile={...proposed,curriculumId:candidates[0].id};
    cleanDemoWishlist(s);
    saveStore(s);
    return good({profile:s.profile}) as ApiResponse<T>;
  }
  if (path === '/api/student/profile') {
    if (method === 'GET') {
      return good({profile:s.profile,curriculum:demoChart(s)}) as ApiResponse<T>;
    }
    if(method==='PUT'){
      const editable=['universityId','campusId','degreeLevelId','majorId','entryYearId','currentTermId',
        'isTrackSelected','selectedTrackId','desiredTrackIds','previousTermGpa'] as const;
      const proposed:StudentAcademicProfile={...s.profile,...Object.fromEntries(editable.filter(key=>data[key]!==undefined)
        .map(key=>[key,data[key]])),userId:'demo-student',updatedAt:now()};
      if(s.profile.curriculumId!=null&&!sameCurriculumScope(s.profile,proposed)){
        return fail('نسخهٔ نمونه تثبیت شده است؛ برای تعویض ورودی از انتخاب سناریوی دمو استفاده کنید.');
      }
      if(!proposed.curriculumId){
        const candidates=studentCurriculumCandidates(proposed,(s.collections['/api/curriculum']||[]) as Curriculum[]);
        if(candidates.length===1)proposed.curriculumId=candidates[0].id;
      }
      s.profile=proposed;cleanDemoWishlist(s);saveStore(s);return good(s.profile) as ApiResponse<T>;
    }
  }
  if (path === '/api/academic/all-meta' && method === 'GET') {
    return good({
      universities: s.collections['/api/academic/universities'],
      provinces: s.collections['/api/academic/provinces'],
      campuses: s.collections['/api/academic/campuses'],
      degreeLevels: s.collections['/api/academic/degrees'],
      majors: s.collections['/api/academic/majors'],
      tracks: s.collections['/api/academic/tracks'],
      entryYears: s.collections['/api/academic/entry-years'],
      academicTerms: s.collections['/api/academic/terms'],
    }) as ApiResponse<T>;
  }
  if(path==='/api/eligibility/evaluate'&&method==='POST'){
    const selected=demoChart(s);
    if(!selected)return fail('نسخهٔ معتبر و یکتای چارت نمونه یافت نشد.');
    return good(demoEvaluation(s,selected)) as ApiResponse<T>;
  }
  // Synthetic-only guided student journey, strictly local to this browser.
  // Never treat this demonstration as proof of real university eligibility.
  if (path === '/api/student/wishlist/catalog' && method === 'GET') {
    if(!demoChart(s))return fail('نسخهٔ معتبر چارت نمونه یافت نشد.');
    const records=[...demoWishlistCatalog(s).values()];
    return good(records) as ApiResponse<T>;
  }
  if (path === '/api/student/wishlist' && method === 'PUT') {
    const ids = data.courseIds;
    if(!demoChart(s))return fail('نسخهٔ معتبر چارت نمونه یافت نشد.');
    const catalog=demoWishlistCatalog(s);
    const allValid = Array.isArray(ids) && ids.length <= 200 && ids.every((v: unknown) =>
      typeof v === 'string' && catalog.has(v));
    if (!allValid || new Set(ids).size !== ids.length) return fail('سبد درس‌های نمونه معتبر نیست.');
    s.plan.wishlistCourseIds = [...ids];
    saveStore(s);
    return good({ wishlistCourseIds: s.plan.wishlistCourseIds }) as ApiResponse<T>;
  }
  if (path === '/api/student/journey' && method === 'PUT') {
    if (!Number.isInteger(data.step) || data.step < 0 || data.step > 6) return fail('مرحلهٔ درخواستی معتبر نیست.');
    s.plan.journeyStep = data.step;
    saveStore(s);
    return good({ step: s.plan.journeyStep }) as ApiResponse<T>;
  }
  if (path === '/api/student/plan') {
    if (method === 'GET') {
      cleanDemoWishlist(s);
      return good({ ...s.plan, userId: s.profile.userId, termId: semester.id }) as ApiResponse<T>;
    }
    if (method === 'PUT') {
      if (data.selectedOfferingIds !== undefined &&
        (!Array.isArray(data.selectedOfferingIds) || data.selectedOfferingIds.some((id: unknown) => !isUsableOffering(s, id)))) {
        return fail('یکی از گروه‌های انتخاب‌شده دیگر در دمو فعال یا موجود نیست.');
      }
      s.plan = {
        ...s.plan, ...data,
        selectedOfferingIds: Array.isArray(data.selectedOfferingIds) ? [...new Set(data.selectedOfferingIds)] : s.plan.selectedOfferingIds,
      };
      saveStore(s);
      return good(s.plan) as ApiResponse<T>;
    }
  }
  if (path === '/api/student/plan/select' && method === 'POST') {
    if (typeof data.offeringId !== 'string' || !['add', 'remove'].includes(data.action)) {
      return fail('درخواست تغییر برنامهٔ دمو معتبر نیست.');
    }
    if (data.action === 'add' && !isUsableOffering(s, data.offeringId)) {
      return fail('این گروه درسی در داده‌های فعلی دمو موجود یا فعال نیست.');
    }
    const old = s.plan.selectedOfferingIds;
    s.plan.selectedOfferingIds = data.action === 'remove' ? old.filter(x=>x !== data.offeringId)
      : [...new Set([...old, data.offeringId])];
    saveStore(s);
    return good(s.plan) as ApiResponse<T>;
  }
  if (path === '/api/student/passed-courses' && method === 'GET') {
    const enriched = s.passed.map(row => ({ ...row, course: s.collections['/api/academic/courses'].find(c => c.id === row.courseId) }));
    const earned=demoPassedIds(s);
    const courses=currentCourses(s).filter(c=>earned.has(c.id));
    const totalUnits=courses.reduce((n,c)=>n+c.units,0);
    const categorySummary:Record<string,number>={};
    courses.forEach(c=>{categorySummary[c.category]=(categorySummary[c.category]||0)+c.units;});
    return good({ passedCourses: enriched, totalUnits, categorySummary }) as ApiResponse<T>;
  }
  if (path === '/api/student/passed-courses' && method === 'POST') {
    if (!currentCourses(s).some(c=>c.id === data.courseId)) return fail('این درس در بانک فعلی دمو نیست.');
    if(demoPassedIds(s).has(data.courseId))return fail('این درس قبلاً گذرانده شده است.');
    const grade=data.grade;
    if(grade!==undefined&&(typeof grade!=='number'||!Number.isFinite(grade)||grade<0||grade>20))return fail('نمره نمونه باید بین صفر و بیست باشد.');
    const status=data.status??(grade!==undefined&&grade<10?'FAILED':'PASSED');
    if(!['PASSED','FAILED','ABSENT'].includes(status)||(status==='ABSENT'&&grade!==undefined)||
      (status==='PASSED'&&grade!==undefined&&grade<10)||(status==='FAILED'&&grade!==undefined&&grade>=10))return fail('وضعیت و نمره نمونه سازگار نیستند.');
    s.passed.push({id:id(),userId:'demo-student',courseId:data.courseId,grade,status,passedAt:now()});
    cleanDemoWishlist(s);
    saveStore(s);return good(s.passed.at(-1)) as ApiResponse<T>;
  }
  if (path === '/api/student/passed-courses/batch' && method === 'POST') {
    const ids = Array.isArray(data.courseIds) ? data.courseIds : [];
    let addedCount=0;
    for(const courseId of ids){if(currentCourses(s).some(c=>c.id===courseId)&&!demoPassedIds(s).has(courseId)){s.passed.push({id:id(),userId:'demo-student',courseId,status:'PASSED',passedAt:now()});addedCount++;}}
    cleanDemoWishlist(s);
    saveStore(s);return good({addedCount,totalPassed:demoPassedIds(s).size}) as ApiResponse<T>;
  }
  if (path.startsWith('/api/student/passed-courses/') && method === 'DELETE') {
    s.passed=s.passed.filter(p=>p.id!==path.split('/').at(-1));saveStore(s);return good({}) as ApiResponse<T>;
  }
  if (path === '/api/admin/stats' && method === 'GET') return good({
    totalUsers: 1,totalStudents: 1,totalUniversities: 1,totalProvinces: s.collections['/api/academic/provinces'].length,
    totalCampuses: s.collections['/api/academic/campuses'].length,totalDegreeLevels: 1,totalMajors: 1,
    totalTracks: 0,totalCurricula: s.collections['/api/curriculum'].length,totalCourses: s.collections['/api/academic/courses'].length,
  }) as ApiResponse<T>;
  if (path === '/api/admin/academic-settings') {
    if (method === 'GET') return good(s.academicSettings) as ApiResponse<T>;
    if (method === 'PUT') {s.academicSettings={...s.academicSettings,...data};saveStore(s);return good(s.academicSettings) as ApiResponse<T>;}
  }
  if (path === '/api/admin/students-overview' && method === 'GET') return good([{
    userId: 'demo-student',
    name: 'دانشجوی نمونهٔ برق',
    mobile: 'شمارهٔ ساختگی',
    majorName: major.name,
    profile: s.profile,
    limits: academicLimits(s),
  }]) as ApiResponse<T>;
  const overrideMatch = path.match(/^\/api\/admin\/students\/([^/]+)\/final-semester-override$/);
  if (overrideMatch && method === 'PUT') {
    if (overrideMatch[1] !== 'demo-student' ||
        ![true, false, null].includes(data.isFinalSemesterOverride) ||
        typeof data.finalSemesterNotes !== 'string' || data.finalSemesterNotes.length > 500) {
      return fail('مجوز آزمایشی ترم آخر یا توضیحات واردشده معتبر نیستند.');
    }
    s.profile.isFinalSemesterOverride = data.isFinalSemesterOverride;
    s.profile.finalSemesterNotes = data.finalSemesterNotes;
    s.profile.updatedAt = now();
    saveStore(s);
    return good(s.profile) as ApiResponse<T>;
  }
  // User administration here edits fake rows only; it never changes real auth roles.
  if (path === '/api/admin-management' && method === 'GET') {
    return good(s.collections['/api/admin/users']) as ApiResponse<T>;
  }
  // Synthetic department scope assignment. Never reaches an authenticated server.
  const mockScopePath = path.match(/^\/api\/admin-management\/([^/]+)\/demand-scopes$/);
  if (mockScopePath && method === 'PUT') {
    const manager=s.collections['/api/admin/users'].find(row=>row.id===mockScopePath[1]);
    const scopes=data.scopes;
    if (!manager || !manager.roles.includes('admin') || !Array.isArray(scopes) || scopes.length>20 ||
      scopes.some((scope:unknown)=>{
        if(!scope || typeof scope!=='object' || Array.isArray(scope))return true;
        const row=scope as {campusId?:string;degreeLevelId?:string;majorId?:string};
        return !s.collections['/api/academic/campuses'].some(c=>c.id===row.campusId) ||
          !s.collections['/api/academic/degrees'].some(d=>d.id===row.degreeLevelId) ||
          !s.collections['/api/academic/majors'].some(m=>m.id===row.majorId && m.degreeLevelId===row.degreeLevelId);
      }) || new Set(scopes.map((scope:{campusId:string;degreeLevelId:string;majorId:string})=>
        [scope.campusId,scope.degreeLevelId,scope.majorId].join(':'))).size!==scopes.length) {
      return fail('محدودهٔ مدیریتی دمو نامعتبر یا تکراری است.');
    }
    manager.demandScopes=scopes;
    saveStore(s);
    return good({id:manager.id,demandScopes:manager.demandScopes}) as ApiResponse<T>;
  }
  const demoUserPermission = path.match(/^\/api\/admin-management\/([^/]+)$/);
  if (demoUserPermission && method === 'PUT') {
    const user = s.collections['/api/admin/users'].find(row => row.id === demoUserPermission[1]);
    if (!user || !Array.isArray(data.permissions) ||
        data.permissions.some((p: unknown) => typeof p !== 'string' || p.length > 100)) {
      return fail('دسترسی ساختگی کاربر قابل ثبت نیست.');
    }
    user.permissions = [...new Set(data.permissions)];
    saveStore(s);
    return good(user) as ApiResponse<T>;
  }
  const demoRoleUpdate = path.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
  if (demoRoleUpdate && method === 'PUT') {
    const user = s.collections['/api/admin/users'].find(row => row.id === demoRoleUpdate[1]);
    if (!user || !['student', 'admin'].includes(data.role)) {
      return fail('فقط نقش‌های مجازِ ساختگی دانشجو و مدیر در دمو پشتیبانی می‌شوند.');
    }
    user.roles = [data.role];
    saveStore(s);
    return good(user) as ApiResponse<T>;
  }
  if (path === '/api/admin/diagnostics' && method === 'GET') return fail('سرور واقعی در محیط دمو وجود ندارد؛ عیب‌یابی سرور شبیه‌سازی نشده است.');
  if ((path === '/api/admin/audit-logs' || path === '/api/admin/error-logs') && method === 'GET') return good([]) as ApiResponse<T>;
  if (path === '/api/sync/jobs' && method === 'GET') return good([]) as ApiResponse<T>;
  // Browser-only upload preview: never modifies canonical offerings.
  if(path.startsWith('/api/imports/operations/')&&method==='GET'){
    const requestId=path.split('/').at(-1);
    if(!isImportOperationId(requestId))return fail('شناسهٔ بررسی معتبر نیست.');
    const batch=(s.importBatches||[]).find(row=>row.id==='batch-review-'+requestId&&row.userId==='demo-student');
    return good(batch?{requestId,outcome:'STAGED',review:importReview(batch,
      (s.importRecords||[]).filter(row=>row.batchId===batch.id))}:{requestId,outcome:'NOT_OBSERVED'}) as ApiResponse<T>;
  }
  if (path === '/api/imports/process' && method === 'POST') {
    const requestId=data.requestId;
    if(requestId!==undefined&&!isImportOperationId(requestId))return fail('شناسهٔ بررسی معتبر نیست.');
    if(requestId&&(data.termId!==s.profile.currentTermId||data.campusId!==s.profile.campusId))
      return fail('نیمسال یا واحد این فایل با پروندهٔ آزمایشی یکسان نیست.');
    const batchId = requestId?'batch-review-'+requestId:id();
    if(requestId&&(s.importBatches||[]).some(row=>row.id===batchId))return fail('این بارگذاری قبلاً در صف بررسی ثبت شده است.');
    const review = processImportPayload(data.payload, batchId, semester.id, campus.id, currentCourses(s));
    if (!review.totalRecords) return fail(review.errors.join(' | ') || 'هیچ داده‌ای در فایل نمونه پیدا نشد.');
    const batch:ImportBatch = {
      id: batchId, userId: 'demo-student', termId: semester.id, source: 'extension',
      schemaVersion: '1.0', totalRecords: review.totalRecords, matchedRecords: review.matchedCount,
      reviewRecords: review.reviewCount, invalidRecords: review.invalidCount, createdAt: now(),
    };
    s.importBatches ||= [];
    s.importRecords ||= [];
    s.importBatches.unshift(batch);
    s.importRecords.push(...review.importRecords);
    saveStore(s);
    return good({
      batch, records: review.importRecords,
      summary: { total: review.totalRecords, matched: review.matchedCount, review: review.reviewCount,
        invalid: review.invalidCount },
      createdOfferingsCount: 0, requiresReview: true,...(requestId?{requestId}:{}),
      message: 'بسته نمونه ذخیره شد؛ هیچ گروه درسی واقعی یا ساختگی به فهرست ارائه‌های اصلی افزوده نشد.',
    }) as ApiResponse<T>;
  }
  if (path === '/api/imports/batches' && method === 'GET') return good(s.importBatches || []) as ApiResponse<T>;
  if (path.startsWith('/api/imports/batches/') && method === 'GET') {
    const id = path.split('/').at(-1);
    const batch = (s.importBatches || []).find(row => row.id === id);
    if (!batch) return fail('بسته آزمایشی یافت نشد.');
    return good({ batch, records: (s.importRecords || []).filter(row => row.batchId === id) }) as ApiResponse<T>;
  }
  const importReviewRoute = path.match(/^\/api\/imports\/batches\/([^/]+)\/records\/([^/]+)\/review$/);
  if (importReviewRoute && method === 'PUT') {
    const batch = (s.importBatches || []).find(item => item.id === importReviewRoute[1]);
    const record = (s.importRecords || []).find(item => item.batchId === batch?.id && item.id === importReviewRoute[2]);
    if (!batch || !record) return fail('ردیف مربوط به این بسته در دمو پیدا نشد.');
    const validKeys = data.action === 'CONFIRM_MATCH'
      ? ['action', 'courseId', 'reason'] : ['action', 'reason'];
    if (!['CONFIRM_MATCH', 'REJECT_MATCH'].includes(data.action) ||
        Object.keys(data).some(key => !validKeys.includes(key)) ||
        typeof data.reason !== 'string' || data.reason.trim().length < 10 ||
        data.reason.trim().length > 500) {
      return fail('درخواست بررسی باید دارای دلیل معتبر و بدون فیلد اضافی باشد.');
    }
    if (data.action === 'CONFIRM_MATCH' && !currentCourses(s)
      .some(course => course.id === data.courseId && course.active !== false)) {
      return fail('درس مقصد معتبر در کاتالوگ دمو یافت نشد.');
    }
    record.reviewDecision = data.action === 'CONFIRM_MATCH' ? 'COURSE_MATCH_CONFIRMED' : 'REJECTED';
    record.matchedCourseId = data.action === 'CONFIRM_MATCH' ? data.courseId : null;
    record.reviewNotes = data.reason.trim();
    record.reviewedBy = 'demo-manager';
    record.reviewedAt = now();
    saveStore(s);
    return good(record) as ApiResponse<T>;
  }
  if (path === '/api/support/tickets') {
    if(method==='GET') return good(s.tickets) as ApiResponse<T>;
    if(method==='POST'){const t={id:id(),userId:'demo-student',subject:String(data.subject||'درخواست دمو'),status:'OPEN',createdAt:now(),updatedAt:now()};s.tickets.push(t);saveStore(s);return good(t) as ApiResponse<T>;}
  }
  if (path.match(/^\/api\/support\/tickets\/[^/]+\/messages$/)) {
    const ticketId=path.split('/')[4];
    if(method==='GET') return good(s.messages.filter(m=>m.ticketId===ticketId)) as ApiResponse<T>;
    if(method==='POST'){const m={id:id(),ticketId,senderId:'demo-student',content:String(data.content||''),createdAt:now()};s.messages.push(m);saveStore(s);return good(m) as ApiResponse<T>;}
  }
  if (path === '/api/support/bugs') {
    if(method==='GET') return good(s.bugs) as ApiResponse<T>;
    if(method==='POST'){const bug={...data,id:id(),userId:'demo-student',status:'OPEN',createdAt:now()};s.bugs.push(bug);saveStore(s);return good(bug) as ApiResponse<T>;}
  }
  // Exercise exactly the status workflows shown by the real admin component.
  // This is an in-browser simulation, never a privileged server operation.
  const statusParts = path.split('/');
  const statusRoute = statusParts.length === 7 &&
    statusParts[1] === 'api' && statusParts[2] === 'support' &&
    statusParts[3] === 'admin' && ['tickets', 'bugs'].includes(statusParts[4]) &&
    statusParts[6] === 'status';
  if (statusRoute && method === 'PUT') {
    const kind = statusParts[4];
    const recordId = statusParts[5];
    const allowed = kind === 'tickets'
      ? ['OPEN', 'IN_PROGRESS', 'ANSWERED', 'CLOSED']
      : ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
    if (!allowed.includes(data.status)) return fail('وضعیت در این گردش پشتیبانی معتبر نیست.');
    const records = kind === 'tickets' ? s.tickets : s.bugs;
    const item = records.find(record => record.id === recordId);
    if (!item) return fail('رکورد ساختگی پیدا نشد.');
    item.status = data.status;
    if (kind === 'tickets') item.updatedAt = now();
    saveStore(s);
    return good(item) as ApiResponse<T>;
  }
  if (path === '/api/support/admin/tickets' && method === 'GET') return good(s.tickets) as ApiResponse<T>;
  if (path === '/api/support/admin/bugs' && method === 'GET') return good(s.bugs) as ApiResponse<T>;
  // Draft-only mock curriculum editor: changes are local and have NO effect
  // on demo eligibility or any actual academic regulations.
  if (path === '/api/curriculum') {
    if (method === 'GET') return good(s.collections['/api/curriculum']) as ApiResponse<T>;
    if (method === 'POST') {
      const required = ['universityId', 'campusId', 'degreeLevelId', 'majorId', 'entryYearId', 'name'];
      if (data.status !== 'draft' || required.some(key => typeof data[key] !== 'string' || !data[key].trim())) {
        return fail('چارت دمو فقط به صورت پیش‌نویس و با مشخصات کامل ساخته می‌شود.');
      }
      const found = (key: string, value: string) => (s.collections[key] || []).find(row => row.id === value);
      const match = found('/api/academic/campuses', data.campusId)?.universityId === data.universityId &&
        found('/api/academic/majors', data.majorId)?.degreeLevelId === data.degreeLevelId &&
        Boolean(found('/api/academic/degrees', data.degreeLevelId)) &&
        Boolean(found('/api/academic/entry-years', data.entryYearId)) &&
        Boolean(found('/api/academic/universities', data.universityId));
      if (!match) return fail('ترکیب واحد، رشته، مقطع و ورودی در دمو معتبر نیست.');
      const version = typeof data.version === 'string' && data.version.trim() ? data.version.trim() : 'draft-1';
      if (s.collections['/api/curriculum'].some(row => row.campusId === data.campusId &&
        row.majorId === data.majorId && row.entryYearId === data.entryYearId && row.degreeLevelId === data.degreeLevelId &&
        row.version === version)) return fail('نسخه تکراری چارت آزمایشی.');
      const row = { ...data, id: id(), version, status: 'draft', createdAt: now() };
      s.collections['/api/curriculum'].push(row);
      saveStore(s);
      return good(row) as ApiResponse<T>;
    }
  }
  const fullChartMatch = path.match(/^\/api\/curriculum\/([^/]+)\/full$/);
  if (fullChartMatch && method === 'GET') {
    const chart = s.collections['/api/curriculum'].find(row => row.id === fullChartMatch[1]);
    if (!chart) return fail('چارت نمونه یافت نشد.');
    const linked = (s.collections['/api/curriculum-courses'] || [])
      .filter(row => row.curriculumId === chart.id)
      .map(row => ({ ...row, course: currentCourses(s).find(course => course.id === row.courseId) }));
    const rules = (s.collections['/api/curriculum/rules'] || []).filter(row => row.curriculumId === chart.id);
    return good({ curriculum: chart, courses: linked,
      prerequisites: rules.filter(rule => rule.relationshipType === 'PREREQUISITE'),
      corequisites: rules.filter(rule => rule.relationshipType === 'COREQUISITE') }) as ApiResponse<T>;
  }
  const chartCourseMatch = path.match(/^\/api\/curriculum\/([^/]+)\/courses(?:\/([^/]+))?$/);
  if (chartCourseMatch) {
    const chart = s.collections['/api/curriculum'].find(row => row.id === chartCourseMatch[1]);
    if (!chart) return fail('چارت نمونه یافت نشد.');
    s.collections['/api/curriculum-courses'] ||= [];
    const rows = s.collections['/api/curriculum-courses'];
    if (method === 'GET') return good(rows.filter(row => row.curriculumId === chart.id)) as ApiResponse<T>;
    if (chart.status !== 'draft') return fail('فقط چارت پیش‌نویس نمونه قابل ویرایش است.');
    if (method === 'POST') {
      if (!currentCourses(s).some(course => course.id === data.courseId) ||
          !['MAJOR_REQUIRED', 'MAJOR_ELECTIVE', 'TRACK_REQUIRED', 'TRACK_ELECTIVE'].includes(data.classification) ||
          (data.trackId && !(s.collections['/api/academic/tracks'] || []).some(track => track.id === data.trackId && track.majorId === chart.majorId)) ||
          rows.some(row => row.curriculumId === chart.id && row.courseId === data.courseId && (row.trackId || '') === (data.trackId || ''))) {
        return fail('درس، گرایش یا رابطه تکراری این پیش‌نویس نامعتبر است.');
      }
      const row = { id: id(), curriculumId: chart.id, courseId: data.courseId,
        trackId: data.trackId || null, classification: data.classification,
        suggestedSemester: Number(data.suggestedSemester || 1), active: true };
      rows.push(row); saveStore(s); return good(row) as ApiResponse<T>;
    }
    if (method === 'DELETE' && chartCourseMatch[2]) {
      const courseId = chartCourseMatch[2];
      const matches=rows.filter(row=>row.curriculumId===chart.id && row.courseId===courseId);
      if(!matches.length)return fail('درس در چارت پیدا نشد.');
      const params=new URL(endpoint,'https://demo.invalid').searchParams;
      if(params.getAll('trackId').length>1)return fail('پارامتر گرایش مبهم است.');
      const trackId=params.get('trackId');
      if(trackId===null && matches.length>1)return fail('درس در چند گرایش تعریف شده؛ trackId را مشخص کن.');
      const scoped=trackId===null?matches:matches.filter(row=>(row.trackId||'')===trackId);
      if(scoped.length>1)return fail('انتساب تکراری نیازمند بازبینی است.');
      const selected=scoped[0];
      if(!selected)return fail('انتساب درس به گرایش انتخابی پیدا نشد.');
      if(s.demandSurveys.some(survey=>survey.curriculumId===chart.id && survey.courseIds.includes(courseId)))
        return fail('درس در نیازسنجی استفاده شده است؛ گزارش‌های تاریخی باید حفظ شوند.');
      const remaining=rows.filter(row=>row.id!==selected.id);
      if(rulesBlockingAssignmentRemoval(remaining as CurriculumCourse[],(s.collections['/api/curriculum/rules']||[]) as AcademicRule[],chart.id,courseId).length)
        return fail('ابتدا پیش‌نیاز یا هم‌نیاز وابسته را بازبینی کنید.');
      s.collections['/api/curriculum-courses']=remaining;
      saveStore(s);
      return good({}) as ApiResponse<T>;
    }
  }
  if (path === '/api/curriculum/rules' && method === 'POST') {
    const chart = s.collections['/api/curriculum'].find(row => row.id === data.curriculumId);
    if (!chart || chart.status !== 'draft' ||
        !['PREREQUISITE', 'COREQUISITE'].includes(data.relationshipType) ||
        typeof data.targetCourseId !== 'string' || !currentCourses(s).some(course => course.id === data.targetCourseId) ||
        !data.expression || !['COURSE', 'GROUP'].includes(data.expression.type)) {
      return fail('تعریف رابطه صرفاً برای چارت پیشنویس با درس مقصد و ساختار معتبر مجاز است.');
    }
    if ((data.majorId && data.majorId !== chart.majorId) ||
        (data.entryYearId && data.entryYearId !== chart.entryYearId) ||
        (data.trackId && !(s.collections['/api/academic/tracks'] || []).some(track =>
          track.id === data.trackId && track.majorId === chart.majorId && track.active !== false))) {
      return fail('حوزهٔ قانون با چارت انتخابی مطابقت ندارد.');
    }
    const sources = readDependencySources(data.expression)?.map(source=>source.id)||[];
    const assigned = ruleScopeCourseIds(
      (s.collections['/api/curriculum-courses'] || []) as CurriculumCourse[], chart.id, data.trackId);
    if (!assigned.has(data.targetCourseId) || !sources.length ||
        sources.some(source => !assigned.has(source))) {
      return fail('درس مقصد و تمام پیش‌نیازها/هم‌نیازها باید ابتدا در همین پیش‌نویس چارت ثبت شده باشند.');
    }
    s.collections['/api/curriculum/rules'] ||= [];
    const existingRules = s.collections['/api/curriculum/rules'] as AcademicRule[];
    if(data.relationshipType==='PREREQUISITE'){
      const candidate:AcademicRule={id:'candidate',curriculumId:chart.id,targetCourseId:data.targetCourseId,
        relationshipType:data.relationshipType,expression:data.expression,trackId:data.trackId||null};
      const errors=scopedDependencyErrors((s.collections['/api/curriculum-courses']||[]) as CurriculumCourse[],
        [...existingRules,candidate],chart.id,data.trackId);
      if(errors.length)return fail(errors[0]);
    }
    const row = { id: id(), curriculumId: chart.id, targetCourseId: data.targetCourseId,
      trackId: data.trackId || null, majorId: data.majorId || null, entryYearId: data.entryYearId || null,
      relationshipType: data.relationshipType, expression: data.expression, notes: 'صرفاً آزمایشی — تأییدنشده' };
    existingRules.push(row); saveStore(s); return good(row) as ApiResponse<T>;
  }
  const removeRuleMatch = path.match(/^\/api\/curriculum\/rules\/([^/]+)$/);
  if (removeRuleMatch && method === 'DELETE') {
    const rules = s.collections['/api/curriculum/rules'] || [];
    const rule = rules.find(row => row.id === removeRuleMatch[1]);
    const chart = s.collections['/api/curriculum'].find(row => row.id === rule?.curriculumId);
    if (!rule || chart?.status !== 'draft') return fail('رابطه در پیش‌نویس یافت نشد.');
    s.collections['/api/curriculum/rules'] = rules.filter(row => row.id !== rule.id);
    saveStore(s); return good({}) as ApiResponse<T>;
  }
  const route=collectionRoute(path);
  if (route) {
    const rows=s.collections[route.key]||[];
    if(method==='GET') return good(route.id ? rows.find(row=>row.id===route.id)||null : rows) as ApiResponse<T>;
    if(route.key === '/api/curriculum/rules' || route.key === '/api/curriculum') {
      return fail('ویرایش چارت و قوانین دانشگاهی در دمو غیرفعال است.');
    }
    // Referential checks are intentionally scoped to the academic demo records.
    // Real authorization and official eligibility policy remain server responsibilities.
    const isCourse = route.key === '/api/academic/courses';
    const isOffering = route.key === '/api/offerings';
    if (method === 'POST' || method === 'PUT') {
      if (isCourse) {
        const name = data.name ?? (route.id ? rows.find(row => row.id === route.id)?.name : undefined);
        const code = data.code ?? (route.id ? rows.find(row => row.id === route.id)?.code : undefined);
        const units = data.units ?? (route.id ? rows.find(row => row.id === route.id)?.units : undefined);
        if (typeof name !== 'string' || !name.trim() || typeof code !== 'string' || !code.trim() ||
          typeof units !== 'number' || !Number.isFinite(units) || units < 0) {
          return fail('عنوان، کد و تعداد واحد معتبر برای درس نمونه الزامی‌اند.');
        }
        if (rows.some(row => row.code === code && row.id !== route.id)) return fail('کد درس نمونه تکراری است.');
      }
      if (isOffering) {
        const previous = route.id ? rows.find(row => row.id === route.id) : null;
        const draft = { ...(previous || {}), ...data };
        const linkedCourseId = draft.courseId;
        if(previous&&hasSavedOfferingReference([s.plan],previous.id)&&offeringIdentityChanged(previous as CourseOffering,draft as CourseOffering))return fail('این گروه در برنامهٔ دانشجو استفاده شده است؛ برای تغییر هویت گروه، ارائهٔ جدید بسازید و گروه قبلی را غیرفعال کنید.');
        if (!currentCourses(s).some(course => course.id === linkedCourseId && course.active !== false) ||
            !(s.collections['/api/academic/terms'] || []).some(term => term.id === (draft.termId || semester.id)) ||
            !(s.collections['/api/academic/campuses'] || []).some(c => c.id === (draft.campusId || campus.id))) {
          return fail('درس فعال، نیمسال و واحد نمونه باید از فهرست معتبر دمو انتخاب شوند.');
        }
        const start = String(draft.startTime ?? '').trim();
        const end = String(draft.endTime ?? '').trim();
        const toMinute = (value: string): number | null => {
          const ascii = value.replace(/[۰-۹]/g, ch => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)))
            .replace(/[٠-٩]/g, ch => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch)));
          const match = /^(\d{1,2}):(\d{2})$/.exec(ascii);
          if (!match) return null;
          const hour = Number(match[1]), minute = Number(match[2]);
          return hour < 24 && minute < 60 ? hour * 60 + minute : null;
        };
        if (Boolean(start) !== Boolean(end) ||
            (start && (toMinute(start) === null || toMinute(end) === null ||
              toMinute(start)! >= toMinute(end)!))) {
          return fail('ساعت شروع و پایان را هر دو معتبر وارد کنید، یا هر دو خالی بگذارید.');
        }
        if((data.capacity!==undefined&&!validOfferingNumericInput(data.capacity))||(data.enrolledCount!==undefined&&!validOfferingNumericInput(data.enrolledCount))||
          (data.active!==undefined&&typeof data.active!=='boolean')||(data.enrolledCountKnown!==undefined&&typeof data.enrolledCountKnown!=='boolean'))return fail('نوع ظرفیت، تعداد ثبت‌نامی یا وضعیت گروه معتبر نیست.');
        const capacity = Number(draft.capacity ?? 40);
        const enrolled = Number(draft.enrolledCount ?? 0);
        if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 10000 ||
            !Number.isSafeInteger(enrolled) || enrolled < 0 || enrolled > capacity) {
          return fail('ظرفیت گروه در دمو باید مثبت و تعداد ثبت‌نامی بین صفر و ظرفیت باشد.');
        }
        // Normalize only an explicitly provided valid clock; leave unspecified
        // times empty for the unscheduled-class review list.
        const formatted = (value: string) => {
          const minute = toMinute(value);
          return minute === null ? '' : String(Math.floor(minute / 60)).padStart(2, '0') +
            ':' + String(minute % 60).padStart(2, '0');
        };
        data.startTime = start ? formatted(start) : '';
        data.endTime = end ? formatted(end) : '';
        data.dayOfWeek = typeof draft.dayOfWeek === 'string' ? draft.dayOfWeek : '';
        data.capacity = capacity;
        const enrollmentKnown=data.enrolledCountKnown===false?false:data.enrolledCount!==undefined?true:previous?.enrolledCountKnown??false;
        data.enrolledCount = enrolled;
        data.enrolledCountKnown = enrollmentKnown;
      }
    }
    if(method==='POST'){
      const row: Row={...data,id:id(),active:data.active!==false};
      if(isOffering){
        row.termId ??= semester.id;
        row.campusId ??= campus.id;
        row.source ??= 'manual';
        row.enrolledCount ??= 0;
        row.enrolledCountKnown ??= false;
        row.capacity ??= 40;
      }
      rows.push(row);s.collections[route.key]=rows;saveStore(s);return good(row) as ApiResponse<T>;
    }
    if(method==='PUT' && route.id){
      const idx=rows.findIndex(row=>row.id===route.id);
      if(idx<0)return fail('رکورد دمو یافت نشد.');
      const updated: Row={...rows[idx],...data,id:route.id};

      rows[idx]=updated;
      saveStore(s);
      return good(rows[idx]) as ApiResponse<T>;
    }
    if(method==='DELETE' && route.id){
      if (!rows.some(row => row.id === route.id)) return fail('رکورد دمو برای حذف پیدا نشد.');
      if(isOffering&&hasSavedOfferingReference([s.plan],route.id))return fail('این گروه در برنامهٔ دانشجو استفاده شده است؛ برای حفظ سوابق، آن را غیرفعال کنید.');
      if (isCourse && (currentOfferings(s).some(o => o.courseId === route.id) || s.passed.some(p => p.courseId === route.id)||s.plan.wishlistCourseIds?.includes(route.id)||s.plan.coursePriorities?.includes(route.id)||Object.hasOwn(s.plan.offeringPriorities||{},route.id))) {
        return fail('این درس در گروه‌های ارائه یا سوابق نمونه استفاده شده است؛ ابتدا وابستگی‌ها را بررسی کن.');
      }
      s.collections[route.key]=rows.filter(row=>row.id!==route.id);
      saveStore(s);
      return good({}) as ApiResponse<T>;
    }
  }
  return fail('این مسیر در شبیه‌ساز مرورگر هنوز پیاده‌سازی نشده است: '+path+'. برای تست واقعی آن Backend لازم است.');
}
