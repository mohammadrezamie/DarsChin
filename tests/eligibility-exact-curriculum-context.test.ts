import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { db, type DatabaseSchema } from '../server/db/database';
import { eligibilityRouter } from '../server/routes/eligibility';
import { curriculumRouter } from '../server/routes/curriculum';
import { studentRouter } from '../server/routes/student';
import { generateToken } from '../server/middleware/auth';
import type { CourseAttemptStatus, StudentAcademicProfile, User } from '../src/types';

const app = express();
app.use(express.json());
app.use('/api/eligibility', eligibilityRouter);
app.use('/api/student', studentRouter);
app.use('/api/curriculum', curriculumRouter);

const userId = 'synthetic-exact-chart-student';
let previous: DatabaseSchema;
let auth = '';

beforeAll(async () => { await db.init(true); });

beforeEach(() => {
  previous = db.data;
  const source = previous.curricula.find(c => c.status === 'active');
  const term = previous.academicTerms[0];
  if (!source || !term) throw new Error('Missing synthetic active curriculum fixture');
  const user: User = {
    id: userId, name: 'Synthetic student', mobile: '09900009811',
    roles: ['student'], createdAt: new Date().toISOString(),
  };
  const profile: StudentAcademicProfile = {
    userId, universityId: source.universityId, campusId: source.campusId,
    degreeLevelId: source.degreeLevelId, majorId: source.majorId,
    entryYearId: source.entryYearId, isTrackSelected: false, desiredTrackIds: [],
    currentTermId: term.id, updatedAt: new Date().toISOString(),
  };
  db.data = {
    ...previous,
    users: [user],
    studentProfiles: [profile],
    curricula: [{ ...source }],
    academicTerms: [{ ...term }],
    studentPassedCourses: [],
    courseOfferings: [...previous.courseOfferings],
  };
  auth = 'Bearer ' + generateToken(user);
});

afterEach(() => { db.data = previous; });

const evaluate = () => request(app).post('/api/eligibility/evaluate')
  .set('Authorization', auth).send({});

describe('student-specific curriculum and campus isolation', () => {
  it('evaluates only the exact active chart and keeps the result private', async () => {
    const result = await evaluate();
    expect(result.status).toBe(200);
    expect(result.headers['cache-control']).toBe('no-store');
    expect(result.body.data.context.curriculum.id).toBe(db.curricula[0].id);
  });

  it('never substitutes a different entry-year chart when the student has no match', async () => {
    db.studentProfiles[0].entryYearId = 'missing-entry-year';
    const result = await evaluate();
    expect(result.status).toBe(400);
    expect(result.body.data?.recommendations).toBeUndefined();
  });

  it('never substitutes another campus or degree even if university, major and year match', async () => {
    db.studentProfiles[0].campusId = 'synthetic-other-campus';
    expect((await evaluate()).status).toBe(400);
    db.studentProfiles[0].campusId = db.curricula[0].campusId;
    db.studentProfiles[0].degreeLevelId = 'synthetic-other-degree';
    expect((await evaluate()).status).toBe(400);
  });

  it('excludes draft charts and flags two active charts instead of picking an arbitrary version', async () => {
    db.curricula[0].status = 'draft';
    expect((await evaluate()).status).toBe(400);
    db.curricula[0].status = 'active';
    db.curricula.push({ ...db.curricula[0], id: 'synthetic-duplicate-active-chart', version: 'duplicate' });
    expect((await evaluate()).status).toBe(409);
  });

  it('never lets offerings from a different campus enter the student eligibility report', async () => {
    const sample = db.courseOfferings[0];
    if (!sample) throw new Error('Missing demo offering');
    db.courseOfferings.push({
      ...sample,
      id: 'synthetic-foreign-campus-offering',
      campusId: 'synthetic-other-campus',
      termId: db.studentProfiles[0].currentTermId!,
      active: true,
    });
    const result = await evaluate();
    expect(result.status).toBe(200);
    expect(result.body.data.report.results.some((o: { offeringId: string }) =>
      o.offeringId === 'synthetic-foreign-campus-offering')).toBe(false);
  });

  it('does not present archived-term offerings as eligible even when a new current term exists', async () => {
    const term = db.academicTerms[0];
    db.data.academicTerms = [
      { ...term, active: false, isCurrent: false },
      { ...term, id: 'synthetic-new-current-term', active: true, isCurrent: true },
    ];
    const result = await evaluate();
    expect(result.status).toBe(400);
    expect(result.headers['cache-control']).toBe('no-store');
    expect(result.body.data).toBeUndefined();
    const planner = await request(app).get('/api/student/plan').set('Authorization', auth);
    expect(planner.status).toBe(409);
  });

  it('uses the same active fallback term in evaluations and the current planner', async () => {
    const term = db.academicTerms[0];
    db.studentProfiles[0].currentTermId = null;
    db.data.academicTerms = [
      { ...term, id: 'synthetic-inactive-current', active: false, isCurrent: true },
      { ...term, active: true, isCurrent: true },
    ];
    const result = await evaluate();
    const planner = await request(app).get('/api/student/plan').set('Authorization', auth);
    expect(result.status).toBe(200);
    expect(planner.status).toBe(200);
    expect(result.body.data.context.term.id).toBe(term.id);
    expect(result.body.data.context.term.id).toBe(planner.body.data.termId);
  });

  it('rejects a stale term ID rather than silently falling back to a sample term', async () => {
    db.studentProfiles[0].currentTermId = 'synthetic-missing-term';
    expect((await evaluate()).status).toBe(400);
  });
});


describe('هماهنگی قبولی درس در کارنامه و پیشرفت چارت', () => {
  const cases: { label: string; status?: CourseAttemptStatus; grade?: number; earned: boolean }[] = [
    {label:'برچسب قبول با نمرهٔ زیر حد فعلی',status:'PASSED',grade:9.75,earned:false},
    {label:'قبولی در مرز نمرهٔ فعلی',status:'PASSED',grade:10,earned:true},
    {label:'قبولی بدون نمرهٔ ثبت‌شده',status:'PASSED',earned:true},
    {label:'رکورد قدیمی بدون وضعیت یا نمره',earned:true},
    {label:'مردودی با نمرهٔ متناقض',status:'FAILED',grade:18,earned:false},
    {label:'غیبت با نمرهٔ متناقض',status:'ABSENT',grade:18,earned:false},
  ];
  it.each(cases)('$label', async ({status, grade, earned}) => {
    const profile = db.studentProfiles[0];
    const offering = db.courseOfferings.find(row => row.active && row.termId === profile.currentTermId &&
      row.campusId === profile.campusId && db.curriculumCourses.some(link => link.curriculumId === db.curricula[0].id &&
        link.courseId === row.courseId && link.active !== false && !link.trackId));
    if (!offering) throw new Error('Missing synthetic on-chart offering');
    const course = db.courses.find(row => row.id === offering.courseId && row.active);
    if (!course?.units) throw new Error('Missing active synthetic course with units');
    db.studentPassedCourses.push({id:'synthetic-attempt',userId,courseId:course.id,grade,status,passedAt:''});
    const history = await request(app).get('/api/student/passed-courses').set('Authorization', auth);
    const result = await evaluate();
    expect(history.status).toBe(200);
    expect(result.status).toBe(200);
    const expectedUnits = earned ? course.units : 0;
    expect(history.body.data.totalUnits).toBe(expectedUnits);
    expect(result.body.data.academicLimits.passedUnits).toBe(expectedUnits);
    const group = result.body.data.report.results.find((row: {offeringId: string}) => row.offeringId === offering.id);
    expect(group?.overallStatus === 'ALREADY_PASSED').toBe(earned);
  });
});

describe('Server-owned curriculum version selection',()=>{
  const profile=()=>request(app).get('/api/student/profile').set('Authorization',auth);
  function versions(){
    const old=db.curricula[0];old.status='archived';
    const newer={...old,id:'synthetic-new-version',version:'new',status:'active' as const};
    db.curricula.push(newer);
    db.studentProfiles[0].curriculumId=old.id;
    return {old,newer};
  }
  it('resolves the pinned archived version consistently in profile, evaluation and private detail read',async()=>{
    const {old}=versions();
    const p=await profile(),r=await evaluate();
    expect(p.body.data.curriculum.id).toBe(old.id);
    expect(r.status).toBe(200);
    expect(r.body.data.context.curriculum.id).toBe(old.id);
    expect(r.body.data.academicLimits.totalCurriculumUnits).toBeGreaterThan(0);
    const detail='/api/curriculum/'+old.id+'/full';
    expect((await request(app).get(detail)).status).toBe(404);
    const own=await request(app).get(detail).set('Authorization',auth);
    expect(own.status).toBe(200);
    expect(own.headers['cache-control']).toBe('private, no-store');
  });
  it('does not silently fall back when a stored version is missing, foreign or draft',async()=>{
    const {old,newer}=versions();
    for(const id of ['missing-version',old.id]){
      db.studentProfiles[0].curriculumId=id;
      old.status='draft';
      expect((await profile()).body.data.curriculum).toBeNull();
      expect((await evaluate()).status).toBe(400);
    }
    old.status='archived';old.campusId='foreign-campus';
    expect((await evaluate()).status).toBe(400);
    expect((await request(app).get('/api/curriculum/'+old.id+'/full').set('Authorization',auth)).status).toBe(404);
    delete db.studentProfiles[0].curriculumId;
    expect((await profile()).body.data.curriculum.id).toBe(newer.id);
  });
  it('legacy unpinned students cannot access an unrelated archived version',async()=>{
    const {old,newer}=versions();
    delete db.studentProfiles[0].curriculumId;
    expect((await profile()).body.data.curriculum.id).toBe(newer.id);
    expect((await request(app).get('/api/curriculum/'+old.id+'/full').set('Authorization',auth)).status).toBe(404);
  });
});
