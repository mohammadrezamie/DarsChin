import { isDeepStrictEqual } from 'node:util';
import { catalogReferenceRegressions } from './academic-reference-integrity';
import { publishedCourseIds, courseAcademicIdentity } from '../../src/domain/published-course-identity';
import type { DatabaseSchema } from './database';
import { activeDemandTrackIds, demandChartCourseIds } from '../../src/domain/demand-catalog';
import { resolveDemandCohortCharts } from '../../src/domain/demand-cohort-charts';
import { studentCurriculumCandidates, sameCurriculumScope } from '../../src/domain/student-curriculum';

/**
 * Admin-uploaded backups are permitted to restore a *catalogue snapshot*.
 * Student-owned records, account credentials, current registration queues,
 * demand submissions and security/audit state must never be rolled back by
 * uploading an older JSON file through an ordinary web request.
 *
 * Full database disaster recovery remains an offline, operator-controlled
 * process with verified backups and a write freeze.
 */
export class InvalidCatalogBackupError extends Error {}

export const CATALOG_RESTORE_COLLECTIONS = [
  'universities', 'provinces', 'campuses', 'degreeLevels', 'majors',
  'tracks', 'entryYears', 'academicTerms', 'curricula', 'courses',
  'curriculumCourses', 'academicRules', 'courseOfferings',
] as const satisfies readonly (keyof DatabaseSchema)[];

const REQUIRED_COLLECTIONS = [
  'universities', 'campuses', 'degreeLevels', 'majors', 'entryYears',
  'academicTerms', 'curricula', 'courses', 'curriculumCourses', 'courseOfferings',
] as const;

type CatalogCollection = (typeof CATALOG_RESTORE_COLLECTIONS)[number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function idSet(collection: readonly unknown[]): Set<string> {
  return new Set(collection.map(entry => (entry as { id: string }).id));
}

function ensureReferences(references: readonly (string | null | undefined)[], ids: ReadonlySet<string>, label: string): void {
  if (references.some(ref => typeof ref !== 'string' || !ids.has(ref))) {
    throw new InvalidCatalogBackupError(`بازیابی فهرست آموزشی با داده‌های موجود سازگار نیست: ${label}.`);
  }
}

export function prepareCatalogRestore(current: DatabaseSchema, incoming: unknown): DatabaseSchema {
  if (!isRecord(incoming)) throw new InvalidCatalogBackupError('ساختار فایل پشتیبان معتبر نیست.');

  for (const name of REQUIRED_COLLECTIONS) {
    if (!Array.isArray(incoming[name])) {
      throw new InvalidCatalogBackupError(`فهرست ضروری «${name}» در فایل پشتیبان وجود ندارد.`);
    }
  }
  const candidate: DatabaseSchema = { ...current };

  for (const name of CATALOG_RESTORE_COLLECTIONS) {
    const value = incoming[name];
    if (value === undefined) continue;
    if (!Array.isArray(value)) throw new InvalidCatalogBackupError(`فهرست «${name}» باید آرایه باشد.`);

    const ids = new Set<string>();
    for (const entry of value) {
      if (!isRecord(entry) || typeof entry.id !== 'string' || !entry.id.trim() || ids.has(entry.id)) {
        throw new InvalidCatalogBackupError(`شناسهٔ نامعتبر یا تکراری در «${name}» موجود است.`);
      }
      ids.add(entry.id);
    }
    // Do not retain references to the request object in mutable database state.
    (candidate as unknown as Record<CatalogCollection, unknown>)[name] = structuredClone(value);
  }

  if (incoming.academicSettings !== undefined) {
    if (!isRecord(incoming.academicSettings)) {
      throw new InvalidCatalogBackupError('ساختار تنظیمات آموزشی در فایل پشتیبان معتبر نیست.');
    }
    // Preserve current policy unless a separate, reviewed policy change occurs.
    // A backup from another term must not silently change unit limits.
  }

  if (candidate.courses.length === 0 || candidate.curricula.length === 0) {
    throw new InvalidCatalogBackupError('فایل پشتیبان بدون درس یا چارت معتبر قابل جایگزینی نیست.');
  }

  const courses = idSet(candidate.courses);
  const offerings = idSet(candidate.courseOfferings);
  const curricula = idSet(candidate.curricula);
  const terms = idSet(candidate.academicTerms);
  const campuses = idSet(candidate.campuses);
  const majors = idSet(candidate.majors);
  const universities = idSet(candidate.universities);
  const levels = idSet(candidate.degreeLevels);
  const years = idSet(candidate.entryYears);

  // The restored catalogue itself must not contain dangling academic links.
  ensureReferences(candidate.campuses.map(x => x.universityId), universities, 'دانشگاه واحدها');
  ensureReferences(candidate.majors.map(x => x.degreeLevelId), levels, 'مقطع رشته‌ها');
  ensureReferences(candidate.curricula.map(x => x.universityId), universities, 'دانشگاه چارت‌ها');
  ensureReferences(candidate.curricula.map(x => x.campusId), campuses, 'واحد چارت‌ها');
  ensureReferences(candidate.curricula.map(x => x.degreeLevelId), levels, 'مقطع چارت‌ها');
  ensureReferences(candidate.curricula.map(x => x.majorId), majors, 'رشتهٔ چارت‌ها');
  ensureReferences(candidate.curricula.map(x => x.entryYearId), years, 'ورودی چارت‌ها');
  ensureReferences(candidate.academicRules.map(x => x.curriculumId), curricula, 'چارت قوانین آموزشی');
  ensureReferences(candidate.academicRules.map(x => x.targetCourseId), courses, 'درس مقصد قوانین آموزشی');
  ensureReferences(candidate.curriculumCourses.map(x => x.courseId), courses, 'دروس چارت');
  ensureReferences(candidate.curriculumCourses.map(x => x.curriculumId), curricula, 'شناسهٔ چارت');
  ensureReferences(candidate.courseOfferings.map(x => x.courseId), courses, 'دروس گروه‌ها');
  ensureReferences(candidate.courseOfferings.map(x => x.termId), terms, 'ترم گروه‌ها');
  ensureReferences(candidate.courseOfferings.map(x => x.campusId), campuses, 'واحد گروه‌ها');

  // Never orphan current student plans or survey responses when applying a
  // catalogue backup. Student data is always preserved, not overwritten.
  ensureReferences(current.studentPlans?.flatMap(x => x.selectedOfferingIds) ?? [], offerings, 'برنامهٔ جاری دانشجویان');
  ensureReferences(current.studentPassedCourses.map(x => x.courseId), courses, 'درس‌های گذرانده‌شده');
  ensureReferences(current.studentProfiles.map(x => x.universityId), universities, 'دانشگاه دانشجویان');
  ensureReferences(current.studentProfiles.map(x => x.campusId), campuses, 'واحد دانشجویان');
  ensureReferences(current.studentProfiles.map(x => x.degreeLevelId), levels, 'مقطع دانشجویان');
  ensureReferences(current.studentProfiles.map(x => x.majorId), majors, 'رشتهٔ دانشجویان');
  ensureReferences(current.studentProfiles.map(x => x.entryYearId), years, 'ورودی دانشجویان');
  ensureReferences(current.studentProfiles.flatMap(x => x.currentTermId ? [x.currentTermId] : []), terms, 'ترم دانشجویان');
  ensureReferences(current.studentPlans?.map(x => x.termId) ?? [], terms, 'ترم برنامهٔ دانشجویان');
  ensureReferences(current.demandSurveys.map(x => x.targetTermId), terms, 'ترم نیازسنجی');
  ensureReferences(current.demandSurveys.map(x => x.majorId), majors, 'رشتهٔ نیازسنجی');
  ensureReferences(current.demandSurveys.flatMap(x => x.courseIds), courses, 'نیازسنجی‌های فعال/ثبت‌شده');

  // A catalogue upload is not a new academic revision. Preserve published
  // identities and their complete assignment/rule rows, even without students.
  const scopedRows=<T extends {id:string;curriculumId:string}>(rows:readonly T[],id:string)=>
    rows.filter(row=>row.curriculumId===id).sort((a,b)=>a.id.localeCompare(b.id));
  // Persisted JSON ignores undefined optional fields; object key order is immaterial.
  const equalRows=(a:unknown,b:unknown)=>isDeepStrictEqual(
    JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));
  for(const previous of current.curricula){
    if(previous.status!=='active'&&previous.status!=='archived')continue;
    const next=candidate.curricula.find(chart=>chart.id===previous.id);
    if(!next||!sameCurriculumScope(previous,next)||previous.version!==next.version||
      !['active','archived'].includes(next.status)||
      !equalRows(scopedRows(current.curriculumCourses,previous.id),scopedRows(candidate.curriculumCourses,previous.id))||
      !equalRows(scopedRows(current.academicRules,previous.id),scopedRows(candidate.academicRules,previous.id))){
      throw new InvalidCatalogBackupError('بازیابی نباید شناسه، دروس یا مقررات نسخهٔ منتشرشده یا آرشیوشده را تغییر دهد؛ نسخهٔ مستقل بسازید.');
    }
  }

  // Assignment rows alone do not freeze the shared course definitions they reference.
  const protectedCourses=publishedCourseIds(current.curricula,current.curriculumCourses,current.academicRules);
  const oldCourses=new Map(current.courses.map(course=>[course.id,course]));
  const nextCourses=new Map(candidate.courses.map(course=>[course.id,course]));
  for(const id of protectedCourses){
    const previous=oldCourses.get(id),next=nextCourses.get(id);
    if(!previous||!next||!equalRows(courseAcademicIdentity(previous),courseAcademicIdentity(next))){
      throw new InvalidCatalogBackupError('بازیابی نباید مشخصات آموزشی درس وابسته به نسخهٔ منتشرشده را تغییر دهد.');
    }
  }

  // Track identifiers remain part of the academic scope, even when the only
  // reference is a rule, a student's preference or a historical survey.
  const trackReferences=(data:DatabaseSchema)=>[
    ...data.curriculumCourses.flatMap(row=>row.trackId?[row.trackId]:[]),
    ...data.academicRules.flatMap(rule=>rule.trackId?[rule.trackId]:[]),
    ...data.courses.flatMap(course=>(course.courseCodes||[]).flatMap(code=>code.trackId?[code.trackId]:[])),
    ...data.studentProfiles.flatMap(profile=>[profile.selectedTrackId,...(profile.desiredTrackIds||[])].filter((id):id is string=>!!id)),
    ...data.demandSurveys.flatMap(survey=>survey.trackIds||[]),
  ];
  const oldTracks=new Map(current.tracks.map(track=>[track.id,track]));
  const nextTracks=new Map(candidate.tracks.map(track=>[track.id,track]));
  const protectedTracks=new Set(trackReferences(current));
  for(const id of protectedTracks){
    const previous=oldTracks.get(id),next=nextTracks.get(id);
    if(!next||(previous&&(next.majorId!==previous.majorId||next.code!==previous.code||next.active!==previous.active))){
      throw new InvalidCatalogBackupError('بازیابی نباید گرایش وابسته به چارت، قانون، پرونده یا نیازسنجی را حذف یا تغییر حوزه دهد.');
    }
  }
  ensureReferences(candidate.tracks.map(track=>track.majorId),majors,'رشتهٔ گرایش‌ها');
  ensureReferences(trackReferences(candidate),idSet(candidate.tracks),'گرایش‌های مرتبط');
  const chartsById=new Map(candidate.curricula.map(chart=>[chart.id,chart]));
  for(const row of [...candidate.curriculumCourses,...candidate.academicRules]){
    if(row.trackId&&nextTracks.get(row.trackId)?.majorId!==chartsById.get(row.curriculumId)?.majorId){
      throw new InvalidCatalogBackupError('گرایش انتساب یا قانون با رشتهٔ چارت سازگار نیست.');
    }
  }
  for(const profile of candidate.studentProfiles){
    for(const id of [profile.selectedTrackId,...(profile.desiredTrackIds||[])]){
      if(id&&nextTracks.get(id)?.majorId!==profile.majorId){
        throw new InvalidCatalogBackupError('گرایش پروندهٔ دانشجو با رشته سازگار نیست.');
      }
    }
  }
  for(const survey of candidate.demandSurveys){
    if((survey.trackIds||[]).some(id=>nextTracks.get(id)?.majorId!==survey.majorId)){
      throw new InvalidCatalogBackupError('گرایش نیازسنجی با رشته سازگار نیست.');
    }
  }

  // A catalogue upload must not silently change a live student's resolved version.
  for(const profile of current.studentProfiles){
    const previous=studentCurriculumCandidates(profile,current.curricula);
    const next=studentCurriculumCandidates(profile,candidate.curricula);
    if((profile.curriculumId!=null && next.length!==1) ||
      (previous.length===1 && (next.length!==1 || next[0].id!==previous[0].id ||
        next[0].version!==previous[0].version))){
      throw new InvalidCatalogBackupError('بازیابی، نسخهٔ چارت پروندهٔ دانشجو را نامعتبر یا جایگزین می‌کند.');
    }
  }
  for(const survey of current.demandSurveys){
    if(!survey.curriculumId)continue;
    const previous=current.curricula.find(c=>c.id===survey.curriculumId);
    const next=candidate.curricula.find(c=>c.id===survey.curriculumId);
    if(!next || next.universityId!==survey.universityId || next.campusId!==survey.campusId ||
      next.degreeLevelId!==survey.degreeLevelId || next.majorId!==survey.majorId ||
      !survey.entryYearIds?.includes(next.entryYearId) ||
      (previous && (!sameCurriculumScope(previous,next)||previous.version!==next.version)) ||
      (survey.status==='OPEN' && next.status!=='active') ||
      (survey.status==='DRAFT' && next.status==='archived')){
      throw new InvalidCatalogBackupError('بازیابی، چارت مرتبط با نیازسنجی ثبت‌شده را نامعتبر می‌کند.');
    }
    if(survey.status==='DRAFT'||survey.status==='OPEN'){
      // Preserving an ID alone is insufficient: disabling an exact, currently
      // usable cohort hides open forms and blocks publication of drafts.
      if(survey.entryYearIds.length===1 && !candidate.entryYears.some(year=>year.id===next.entryYearId&&year.active===true)){
        const binding={entryYearId:next.entryYearId,curriculumId:survey.curriculumId};
        if(resolveDemandCohortCharts(survey,[binding],current.curricula,current.entryYears,survey.status==='OPEN').ok){
          throw new InvalidCatalogBackupError('بازیابی نباید ورودی مرتبط با نیازسنجی باز یا پیش‌نویس را غیرفعال کند.');
        }
      }
      // A restore may repair a stale draft, but may not turn any currently valid
      // choice into a stale one by removing an assignment or deactivating a course.
      const oldAllowed=demandChartCourseIds(current.curriculumCourses,survey.curriculumId,survey.trackIds??[],
        activeDemandTrackIds(current.tracks,survey.majorId));
      const newAllowed=demandChartCourseIds(candidate.curriculumCourses,survey.curriculumId,survey.trackIds??[],
        activeDemandTrackIds(candidate.tracks,survey.majorId));
      if(survey.courseIds.some(id=>oldAllowed.has(id)&&oldCourses.get(id)?.active&&
        (!newAllowed.has(id)||!nextCourses.get(id)?.active))){
        throw new InvalidCatalogBackupError('بازیابی نباید درس قابل انتخاب را از نیازسنجی باز یا پیش‌نویس خارج کند.');
      }
    }
  }

  // Protect retained references and group meaning, including historical
  // fallback choices and demand responses. Permit repairs of unchanged
  // legacy defects; never publish private diagnostic identities to the API.
  if(Object.keys(catalogReferenceRegressions(current,candidate)).length){
    throw new InvalidCatalogBackupError('بازیابی نباید وابستگی‌های برنامه، سابقه یا دامنهٔ داده‌های آموزشی را نامعتبر کند.');
  }

  // All non-catalogue collections (users and session versions, plans,
  // responses, SMS configuration, audit logs, OTP and captcha challenges,
  // support conversations, sync state, imports) stay exactly as they are.
  return candidate;
}
