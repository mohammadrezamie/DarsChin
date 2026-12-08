import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { db, type DatabaseSchema } from '../server/db/database';
import { studentRouter } from '../server/routes/student';
import { eligibilityRouter } from '../server/routes/eligibility';
import { suggestSmartSchedules } from '../src/domain/smart-schedule';
import { generateToken } from '../server/middleware/auth';
import type { User, StudentAcademicProfile, Course, CourseOffering, CurriculumCourse } from '../src/types';

const app=express();
app.use(express.json());
app.use('/api/student',studentRouter);
app.use('/api/eligibility',eligibilityRouter);
const userId='synthetic-strict-conflict-student';
const syntheticPrefix='synthetic-conflict-';
let previous: DatabaseSchema;
let auth='';
let termId='',campusId='',chartId='';
const ids=['alpha','beta','beta-alternative','gamma'];
const authReq=(method:'put'|'post',route:string) =>
  request(app)[method]('/api/student'+route).set('Authorization',auth);
const offering=(id:string,courseId:string,day:string,start:string,end:string,examDate?:string):CourseOffering=>({
  id:syntheticPrefix+id,termId,campusId,courseId:syntheticPrefix+courseId,
  groupCode:id,instructor:'مدرس آزمایشی',dayOfWeek:day,startTime:start,endTime:end,
  examDate,capacity:30,enrolledCount:0,source:'manual',active:true,
});
beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
  previous=db.data;
  const chart=previous.curricula.find(row=>row.status==='active');
  const term=previous.academicTerms.find(row=>row.isCurrent)??previous.academicTerms[0];
  if(!chart||!term) throw Error('Missing academic fixtures');
  termId=term.id;campusId=chart.campusId;chartId=chart.id;
  const user:User={id:userId,mobile:'09900008432',name:'Synthetic planner',
    roles:['student'],createdAt:new Date().toISOString()};
  const profile:StudentAcademicProfile={
    userId,universityId:chart.universityId,campusId,degreeLevelId:chart.degreeLevelId,
    majorId:chart.majorId,entryYearId:chart.entryYearId,isTrackSelected:false,
    desiredTrackIds:[],currentTermId:termId,updatedAt:new Date().toISOString(),
  };
  const courses:Course[]=['alpha','beta','gamma'].map(id=>({
    id:syntheticPrefix+id,code:'SYN-CON-'+id,name:'Synthetic '+id,
    units:2,category:'تخصصی',active:true,
  }));
  const links:CurriculumCourse[]=courses.map(course=>({
    id:'link-'+course.id,curriculumId:chartId,courseId:course.id,
    classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true,
  }));
  const offerings=[
    offering('alpha','alpha','سه‌شنبه','09:00','10:00','۱۴۰۵/۱۰/۲۱ - ۰۹:۰۰'),
    offering('beta','beta','سهشنبه','09:30','10:30','1405/10/21 - 09:00'),
    offering('beta-alternative','beta','سه‌شنبه','10:00','11:00','1405/10/21 - 11:00'),
    offering('gamma','gamma','چهارشنبه','09:00','10:00','1405/10/21 - 09:00'),
  ];
  db.data={...previous,users:[user],
    studentProfiles:[profile],studentPlans:[],studentPassedCourses:[],
    curricula:[{...chart}],
    courses:[...previous.courses,...courses],
    curriculumCourses:[...previous.curriculumCourses,...links],
    courseOfferings:offerings,academicRules:[],
  };
  auth='Bearer '+generateToken(user);
});
afterEach(()=>{vi.restoreAllMocks();db.data=previous;});
it('binds reports to the active fallback term for older profiles without an explicit term', async () => {
  const profile = db.studentProfiles.find(row => row.userId === userId)!;
  profile.currentTermId = '';
  const plan = await request(app).get('/api/student/plan').set('Authorization', auth);
  const response = await request(app).post('/api/eligibility/evaluate').set('Authorization', auth).send({});
  expect(plan.status).toBe(200);
  expect(response.status).toBe(200);
  expect(response.body.data.report).toMatchObject({studentId:userId, termId, curriculumId:chartId});
  expect(response.body.data.context.term.id).toBe(plan.body.data.termId);
  expect(profile.currentTermId).toBe('');
});

describe('server-enforced clash safety for real course plans',()=>{
  it('identifies a retained passed course that the real save route would reject without changing the saved plan', async () => {
    const retained = syntheticPrefix + 'alpha', proposed = syntheticPrefix + 'beta-alternative';
    const initial = await authReq('put', '/plan').send({ selectedOfferingIds: [retained] });
    expect(initial.status).toBe(200);
    db.data.studentPassedCourses = [{
      id: syntheticPrefix + 'passed-alpha', userId, courseId: retained,
      status: 'PASSED', grade: 15, passedAt: new Date().toISOString(),
    }];
    const response = await request(app).post('/api/eligibility/evaluate').set('Authorization', auth).send({});
    expect(response.status).toBe(200);
    const evaluations = response.body.data.report.results;
    const rejected = await authReq('put', '/plan').send({ selectedOfferingIds: [retained, proposed] });
    expect(rejected.status).toBe(400);
    expect(rejected.body.invalidIds).toEqual([retained]);
    const args = {
      evaluations, chosenCourseIds: [syntheticPrefix + 'beta'], coursePriorities: [], offeringPriorities: {},
      maxDays: 2 as const, criterion: 'fewest-days' as const, selectedOfferingIds: [retained],
    };
    const proposal = suggestSmartSchedules(args);
    expect(proposal.options).toEqual([]);
    expect(proposal.ineligibleRetainedOfferings).toEqual([
      { offeringId: retained, courseName: 'Synthetic alpha', reason: 'ALREADY_PASSED' },
    ]);
    expect(db.studentPlans[0].selectedOfferingIds).toEqual([retained]);
    const removed = await authReq('post', '/plan/select').send({ action: 'remove', offeringId: retained });
    expect(removed.status).toBe(200);
    const next = suggestSmartSchedules({ ...args, selectedOfferingIds: [] });
    expect(next.options.some(option => option.offeringIds.includes(proposed))).toBe(true);
    expect((await authReq('put', '/plan').send({ selectedOfferingIds: [proposed] })).status).toBe(200);
  });

  it('rejects class overlaps on bulk PUT before writing any student plan',async()=>{
    const bad=await authReq('put','/plan').send({selectedOfferingIds:[
      syntheticPrefix+'alpha',syntheticPrefix+'beta']});
    expect(bad.status).toBe(409);
    expect(bad.body.conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({kind:'CLASS'}),
      expect.objectContaining({kind:'EXAM'}),
    ]));
    expect(db.studentPlans).toHaveLength(0);
  });
  it('rejects classroom clashes when an imported weekday uses Arabic letter variants', async () => {
    const imported = db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'alpha')!;
    imported.dayOfWeek = ' يك شنبه ';
    imported.examDate = undefined;
    const overlapping = db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'beta')!;
    overlapping.dayOfWeek = 'یکشنبه';
    const response = await authReq('put', '/plan').send({
      selectedOfferingIds: [imported.id, overlapping.id],
    });
    expect(response.status).toBe(409);
    expect(response.body.conflicts.map((row: { kind: string }) => row.kind)).toEqual(['CLASS']);
    expect(db.studentPlans).toHaveLength(0);
  });

  it('rejects a single conflicting group without replacing the previous selections',async()=>{
    const initial=await authReq('post','/plan/select').send({
      action:'add',offeringId:syntheticPrefix+'alpha',
    });
    expect(initial.status).toBe(200);
    const snapshot=JSON.stringify(db.studentPlans);
    const bad=await authReq('post','/plan/select').send({
      action:'add',offeringId:syntheticPrefix+'beta',
    });
    expect(bad.status).toBe(409);
    expect(JSON.stringify(db.studentPlans)).toBe(snapshot);
  });
  it('allows back-to-back classes and preserves group alternatives',async()=>{
    expect((await authReq('post','/plan/select').send({
      action:'add',offeringId:syntheticPrefix+'alpha',
    })).status).toBe(200);
    const added=await authReq('post','/plan/select').send({
      action:'add',offeringId:syntheticPrefix+'beta-alternative',
    });
    expect(added.status).toBe(200);
    expect(added.body.selectedOfferingIds).toEqual([
      syntheticPrefix+'alpha',syntheticPrefix+'beta-alternative',
    ]);
    expect(added.body.plan.offeringPriorities[syntheticPrefix+'beta']).toEqual([
      syntheticPrefix+'beta-alternative',
    ]);
  });
  it('blocks exact exam collisions even on different lecture weekdays',async()=>{
    expect((await authReq('post','/plan/select').send({
      action:'add',offeringId:syntheticPrefix+'alpha',
    })).status).toBe(200);
    const bad=await authReq('post','/plan/select').send({
      action:'add',offeringId:syntheticPrefix+'gamma',
    });
    expect(bad.status).toBe(409);
    expect(bad.body.conflicts.map((row:{kind:string})=>row.kind)).toEqual(['EXAM']);
  });
  it('rejects a confirmed exam clash across local ISO and Persian timetable formats',async()=>{
    db.data.courseOfferings.find(row=>row.id===syntheticPrefix+'gamma')!.examDate='1405-10-21T09:00:00';
    const result=await authReq('put','/plan').send({selectedOfferingIds:[
      syntheticPrefix+'alpha',syntheticPrefix+'gamma']});
    expect(result.status).toBe(409);
    expect(result.body.conflicts.map((row:{kind:string})=>row.kind)).toEqual(['EXAM']);
    expect(db.studentPlans).toHaveLength(0);
  });
  it('rejects the same physical exam start across Jalali and Gregorian calendars', async () => {
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'alpha')!.examDate = '۱۴۰۵/۰۱/۲۱ - ۰۹:۰۰';
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'gamma')!.examDate = '2026-04-10T09:00:00';
    const selectedOfferingIds = [syntheticPrefix + 'alpha', syntheticPrefix + 'gamma'];
    const bulk = await authReq('put', '/plan').send({ selectedOfferingIds });
    expect(bulk.status).toBe(409);
    expect(bulk.body.conflicts.map((row: { kind: string }) => row.kind)).toEqual(['EXAM']);
    expect(db.studentPlans).toHaveLength(0);

    expect((await authReq('post', '/plan/select').send({ action: 'add', offeringId: selectedOfferingIds[0] })).status).toBe(200);
    const snapshot = JSON.stringify(db.studentPlans);
    const single = await authReq('post', '/plan/select').send({ action: 'add', offeringId: selectedOfferingIds[1] });
    expect(single.status).toBe(409);
    expect(single.body.conflicts.map((row: { kind: string }) => row.kind)).toEqual(['EXAM']);
    expect(JSON.stringify(db.studentPlans)).toBe(snapshot);
  });

  it.each([
    ['2026-04-10 09:00-03:30', 200],
    ['2026-04-10 09:00:00', 409],
    ['2026-04-10 - 08:15:30 - 09:00', 200],
    ['2026-04-10 - 09:00:00 - 10:00', 409],
    ['2026-04-10 - 09:00 - 08:59', 200],
    ['۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۰۹:۰۰', 200],
  ])('does not block a saved plan unless the announced local start is verified: %s', async (examDate, status) => {
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'alpha')!.examDate = '۱۴۰۵/۰۱/۲۱ - ۰۹:۰۰';
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'gamma')!.examDate = examDate;
    const selectedOfferingIds = [syntheticPrefix + 'alpha', syntheticPrefix + 'gamma'];
    const result = await authReq('put', '/plan').send({ selectedOfferingIds });
    expect(result.status).toBe(status);
    if (status === 200) expect(result.body.data.selectedOfferingIds).toEqual(selectedOfferingIds);
    else expect(result.body.conflicts.map((row: { kind: string }) => row.kind)).toEqual(['EXAM']);
  });

  it('rejects overlapping announced windows in both save paths, but accepts adjacent exams', async () => {
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'alpha')!.examDate = '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۳۰';
    const other = db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'gamma')!;
    other.examDate = '2026-04-10 10:00 - 11:00';
    const selectedOfferingIds = [syntheticPrefix + 'alpha', other.id];
    const bulk = await authReq('put', '/plan').send({ selectedOfferingIds });
    expect(bulk.status).toBe(409);
    expect(bulk.body.conflicts.map((row: { kind: string }) => row.kind)).toEqual(['EXAM']);
    expect(db.studentPlans).toHaveLength(0);
    expect((await authReq('post', '/plan/select').send({ action: 'add', offeringId: selectedOfferingIds[0] })).status).toBe(200);
    const snapshot = JSON.stringify(db.studentPlans);
    const single = await authReq('post', '/plan/select').send({ action: 'add', offeringId: other.id });
    expect(single.status).toBe(409);
    expect(JSON.stringify(db.studentPlans)).toBe(snapshot);
    other.examDate = '2026-04-10 10:30 - 11:00';
    const adjacent = await authReq('put', '/plan').send({ selectedOfferingIds });
    expect(adjacent.status).toBe(200);
    expect(adjacent.body.data.selectedOfferingIds).toEqual(selectedOfferingIds);
  });

  it('keeps different exam start times on the same physical day selectable', async () => {
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'alpha')!.examDate = '۱۴۰۵/۰۱/۲۱ - ۰۹:۰۰';
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'gamma')!.examDate = '2026-04-10T09:30:00';
    const selectedOfferingIds = [syntheticPrefix + 'alpha', syntheticPrefix + 'gamma'];
    const bulk = await authReq('put', '/plan').send({ selectedOfferingIds });
    expect(bulk.status).toBe(200);
    expect(bulk.body.data.selectedOfferingIds).toEqual(selectedOfferingIds);
  });

  it('ثبت برنامه را به دلیل تاریخ خراب امتحان رد نمی‌کند',async()=>{
    db.data.courseOfferings.find(row=>row.id===syntheticPrefix+'gamma')!.examDate='1405/10/211 - 09:00';
    const result=await authReq('put','/plan').send({selectedOfferingIds:[
      syntheticPrefix+'alpha',syntheticPrefix+'gamma']});
    expect(result.status).toBe(200);
    expect(result.body.data.selectedOfferingIds).toEqual([
      syntheticPrefix+'alpha',syntheticPrefix+'gamma',
    ]);
  });
  it('does not persist an empty plan when asked to remove an unselected group',async()=>{
    const result=await authReq('post','/plan/select').send({
      action:'remove',offeringId:syntheticPrefix+'alpha',
    });
    expect(result.status).toBe(200);
    expect(db.studentPlans).toHaveLength(0);
  });
});

describe('removing a group from an academically valid plan', () => {
  const withRequiredCompanion = (relationshipType: 'COREQUISITE' | 'PREREQUISITE' = 'COREQUISITE') => {
    db.data.academicRules = [{
      id: syntheticPrefix + 'pair', curriculumId: chartId, targetCourseId: syntheticPrefix + 'beta',
      relationshipType, expression: { type: 'COURSE', courseId: syntheticPrefix + 'alpha' },
    }];
    if (relationshipType === 'PREREQUISITE') {
      db.data.studentPassedCourses = [{
        id: syntheticPrefix + 'failed-alpha', userId, courseId: syntheticPrefix + 'alpha',
        status: 'FAILED', grade: 8, passedAt: new Date().toISOString(),
      }];
    }
  };
  const savePair = () => authReq('put', '/plan').send({
    selectedOfferingIds: [syntheticPrefix + 'alpha', syntheticPrefix + 'beta-alternative'],
  });
  const remove = (id: string) => authReq('post', '/plan/select').send({
    action: 'remove', offeringId: syntheticPrefix + id,
  });

  it.each(['COREQUISITE', 'PREREQUISITE'] as const)(
    'rejects removal of a companion currently satisfying a %s and preserves both groups',
    async (ruleType) => {
      withRequiredCompanion(ruleType);
      expect((await savePair()).status).toBe(200);
      const original = JSON.stringify(db.studentPlans);
      const rejected = await remove('alpha');
      expect(rejected.status).toBe(409);
      expect(rejected.body.invalidIds).toEqual([syntheticPrefix + 'beta-alternative']);
      expect(JSON.stringify(db.studentPlans)).toBe(original);
      expect((await remove('beta-alternative')).status).toBe(200);
      expect((await remove('alpha')).body.selectedOfferingIds).toEqual([]);
    },
  );

  it('lets the student remove a companion that has since been passed', async () => {
    withRequiredCompanion();
    expect((await savePair()).status).toBe(200);
    db.data.studentPassedCourses = [{
      id: syntheticPrefix + 'passed-alpha', userId, courseId: syntheticPrefix + 'alpha',
      status: 'PASSED', grade: 15, passedAt: new Date().toISOString(),
    }];
    const response = await remove('alpha');
    expect(response.status).toBe(200);
    expect(response.body.selectedOfferingIds).toEqual([syntheticPrefix + 'beta-alternative']);
  });

  it('permits cleanup when a selected companion has become inactive', async () => {
    withRequiredCompanion();
    expect((await savePair()).status).toBe(200);
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'alpha')!.active = false;
    const response = await remove('alpha');
    expect(response.status).toBe(200);
    expect(response.body.selectedOfferingIds).toEqual([syntheticPrefix + 'beta-alternative']);
  });
  it('lets the student remove one alternative when a selected OR companion still satisfies the rule', async () => {
    withRequiredCompanion();
    db.data.academicRules[0].expression = {
      type: 'GROUP', operator: 'OR', operands: [
        { type: 'COURSE', courseId: syntheticPrefix + 'alpha' },
        { type: 'COURSE', courseId: syntheticPrefix + 'gamma' },
      ],
    };
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'gamma')!.examDate = undefined;
    expect((await authReq('put', '/plan').send({
      selectedOfferingIds: ['alpha', 'beta-alternative', 'gamma'].map(id => syntheticPrefix + id),
    })).status).toBe(200);
    const response = await remove('alpha');
    expect(response.status).toBe(200);
    expect(response.body.selectedOfferingIds).toEqual(['beta-alternative', 'gamma'].map(id => syntheticPrefix + id));
  });

});

describe('credit ceiling uses the resulting active-term groups', () => {
  const constrainCredits = (max: number) => {
    db.data.academicSettings = {
      ...db.academicSettings, normalMaxUnits: max, summerMaxUnits: max,
      gpaBonusMaxUnits: max, finalSemesterMaxUnits: max,
    };
  };
  const add = (id: string) => authReq('post', '/plan/select').send({
    action: 'add', offeringId: syntheticPrefix + id,
  });

  it('accepts a duplicate retry at the exact limit without another write', async () => {
    constrainCredits(2);
    expect((await add('alpha')).status).toBe(200);
    const original = JSON.stringify(db.studentPlans);
    const save = vi.spyOn(db, 'save');
    const retry = await add('alpha');
    expect(retry.status).toBe(200);
    expect(retry.body.selectedOfferingIds).toEqual([syntheticPrefix + 'alpha']);
    expect(JSON.stringify(db.studentPlans)).toBe(original);
    expect(save).not.toHaveBeenCalled();
  });

  it('does not count an inactive selection against an otherwise valid new group', async () => {
    constrainCredits(2);
    expect((await add('alpha')).status).toBe(200);
    db.data.courseOfferings.find(row => row.id === syntheticPrefix + 'alpha')!.active = false;
    const result = await add('beta-alternative');
    expect(result.status).toBe(200);
    expect(result.body.selectedOfferingIds).toEqual(['alpha', 'beta-alternative'].map(id => syntheticPrefix + id));
  });

  it('keeps an existing plan unchanged when a genuinely new group exceeds the cap', async () => {
    constrainCredits(2);
    expect((await add('alpha')).status).toBe(200);
    const original = JSON.stringify(db.studentPlans);
    const result = await add('beta-alternative');
    expect(result.status).toBe(400);
    expect(result.body.error).toContain('سقف');
    expect(JSON.stringify(db.studentPlans)).toBe(original);
  });

  it('matches the bulk save ceiling using the current eligibility report and explicit exemptions', async () => {
    constrainCredits(2);
    const retained = syntheticPrefix + 'alpha', proposed = syntheticPrefix + 'beta-alternative';
    const ids = [retained, proposed];
    expect((await authReq('put', '/plan').send({ selectedOfferingIds: [retained] })).status).toBe(200);
    const snapshot = JSON.stringify(db.studentPlans);
    const fromCurrentReport = async () => {
      const response = await request(app).post('/api/eligibility/evaluate').set('Authorization', auth)
        .send({ plannedCourseIds: [retained] });
      expect(response.status).toBe(200);
      const { report, academicLimits } = response.body.data;
      expect(academicLimits.effectiveMaxUnits).toBe(2);
      return suggestSmartSchedules({
        evaluations: report.results, academicMaxUnits: academicLimits.effectiveMaxUnits,
        chosenCourseIds: [syntheticPrefix + 'beta'], selectedOfferingIds: [retained],
        coursePriorities: [], offeringPriorities: {}, maxDays: 2, criterion: 'fewest-days',
      });
    };
    const blocked = await fromCurrentReport();
    expect(blocked.creditLimitBlock).toEqual({ totalUnits: 4, maxUnits: 2 });
    expect(blocked.options).toEqual([]);
    const rejected = await authReq('put', '/plan').send({ selectedOfferingIds: ids });
    expect(rejected.status).toBe(400);
    expect(rejected.body.error).toContain('سقف');
    expect(JSON.stringify(db.studentPlans)).toBe(snapshot);

    db.data.courses = db.data.courses.map(course =>
      course.id === syntheticPrefix + 'beta' ? { ...course, isExtraUnit: true } : course);
    const allowed = await fromCurrentReport();
    expect(allowed.creditLimitBlock).toBeNull();
    expect(allowed.options.map(option => option.offeringIds)).toEqual([[proposed]]);
    expect((await authReq('put', '/plan').send({ selectedOfferingIds: ids })).status).toBe(200);
    expect(db.studentPlans[0].selectedOfferingIds).toEqual(ids);
  });

  it('allows a section swap at the cap and preserves fallback priority', async () => {
    constrainCredits(2);
    expect((await add('beta')).status).toBe(200);
    const result = await add('beta-alternative');
    expect(result.status).toBe(200);
    expect(result.body.selectedOfferingIds).toEqual([syntheticPrefix + 'beta-alternative']);
    expect(result.body.plan.offeringPriorities[syntheticPrefix + 'beta']).toEqual(
      ['beta-alternative', 'beta'].map(id => syntheticPrefix + id),
    );
  });
});

describe('eligibility uses only active tracks in the current major', () => {
  const archivedId = syntheticPrefix + 'archived-track';
  const currentId = syntheticPrefix + 'current-track';
  const unrelatedId = syntheticPrefix + 'unrelated-track';

  const seedTracks = () => {
    const profile = db.data.studentProfiles[0];
    db.data.tracks = [
      { id: archivedId, majorId: profile.majorId, name: 'Archived track', code: 'OLD', active: false },
      { id: currentId, majorId: profile.majorId, name: 'Current track', code: 'NEW', active: true },
      { id: unrelatedId, majorId: 'unrelated-major', name: 'Unrelated track', code: 'OTHER', active: true },
    ];
    db.data.curriculumCourses.find(row => row.courseId === syntheticPrefix + 'beta')!.trackId = archivedId;
    db.data.curriculumCourses.find(row => row.courseId === syntheticPrefix + 'gamma')!.trackId = currentId;
    return profile;
  };

  const evaluate = () => request(app).post('/api/eligibility/evaluate')
    .set('Authorization', auth).send({});
  const statusFor = (report: { offeringId: string; overallStatus: string }[], id: string) =>
    report.find(row => row.offeringId === syntheticPrefix + id)?.overallStatus;

  it('does not make archived-track groups available during undeclared-track exploration', async () => {
    seedTracks();
    const response = await evaluate();
    expect(response.status).toBe(200);
    const results = response.body.data.report.results;
    expect(statusFor(results, 'beta-alternative')).toBe('NOT_IN_CURRICULUM');
    expect(statusFor(results, 'gamma')).toBe('AVAILABLE');
  });

  it('does not silently replace a stale official track, while keeping common courses available', async () => {
    const profile = seedTracks();
    profile.isTrackSelected = true;
    profile.selectedTrackId = archivedId;
    const response = await evaluate();
    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(statusFor(data.report.results, 'alpha')).toBe('AVAILABLE');
    expect(statusFor(data.report.results, 'beta-alternative')).toBe('NOT_IN_CURRICULUM');
    expect(statusFor(data.report.results, 'gamma')).toBe('NOT_IN_CURRICULUM');
    expect(data.context.profile.selectedTrackId).toBe(archivedId);
    expect(data.context.tracks.map((row: { id: string }) => row.id)).toEqual([currentId]);
    const single = await authReq('post', '/plan/select').send({
      action: 'add', offeringId: syntheticPrefix + 'beta-alternative',
    });
    expect(single.status).toBe(400);
    const bulk = await authReq('put', '/plan').send({
      selectedOfferingIds: [syntheticPrefix + 'beta-alternative'],
    });
    expect(bulk.status).toBe(400);
    expect(db.studentPlans).toHaveLength(0);
  });

  it('allows chosen active tracks but ignores stale desired tracks and active tracks from other majors', async () => {
    const profile = seedTracks();
    db.data.curriculumCourses.find(row => row.courseId === syntheticPrefix + 'alpha')!.trackId = unrelatedId;
    profile.desiredTrackIds = [archivedId, currentId, unrelatedId];
    const response = await evaluate();
    expect(response.status).toBe(200);
    const results = response.body.data.report.results;
    expect(statusFor(results, 'alpha')).toBe('NOT_IN_CURRICULUM');
    expect(statusFor(results, 'beta-alternative')).toBe('NOT_IN_CURRICULUM');
    expect(statusFor(results, 'gamma')).toBe('AVAILABLE');
  });
});

describe('student wishlist catalog and save agree about available courses', () => {
  const a = syntheticPrefix + 'alpha';
  const b = syntheticPrefix + 'beta';
  const c = syntheticPrefix + 'gamma';
  const wishlist = (courseIds: string[]) => authReq('put', '/wishlist').send({courseIds});
  const catalogIds = async () => {
    const response = await request(app).get('/api/student/wishlist/catalog').set('Authorization', auth);
    expect(response.status).toBe(200);
    return response.body.data.map((course: {id: string}) => course.id);
  };

  it('rejects a completed course already excluded from the authenticated catalog without replacing a saved wishlist', async () => {
    expect((await wishlist([a])).status).toBe(200);
    const record = await authReq('post', '/passed-courses').send({courseId: b, grade: 17});
    expect(record.status).toBe(200);
    expect(await catalogIds()).not.toContain(b);
    const snapshot = JSON.stringify(db.studentPlans);
    expect((await wishlist([a, b])).status).toBe(400);
    expect(JSON.stringify(db.studentPlans)).toBe(snapshot);
  });

  it('omits archived and unrelated track links while retaining common and active-major exploration', async () => {
    const profile = db.studentProfiles[0];
    const archived = syntheticPrefix + 'wishlist-archived-track';
    const unrelated = syntheticPrefix + 'wishlist-other-major';
    const active = syntheticPrefix + 'wishlist-active-track';
    db.data.tracks = [
      {id: archived, majorId: profile.majorId, code:'ARCHIVED', name:'Archived', active:false},
      {id: unrelated, majorId:'other-major', code:'OTHER', name:'Unrelated', active:true},
      {id: active, majorId:profile.majorId, code:'ACTIVE', name:'Active', active:true},
    ];
    const link = (id: string) => db.curriculumCourses.find(row => row.courseId === id)!;
    link(b).trackId = archived;
    link(c).trackId = unrelated;
    const ids = await catalogIds();
    expect(ids).toContain(a);
    expect(ids).not.toContain(b);
    expect(ids).not.toContain(c);
    expect((await wishlist([b])).status).toBe(400);
    expect((await wishlist([c])).status).toBe(400);
    expect(db.studentPlans).toHaveLength(0);

    link(c).trackId = active;
    expect(await catalogIds()).toContain(c);
    expect((await wishlist([a, c])).status).toBe(200);

    profile.isTrackSelected = true;
    profile.selectedTrackId = archived;
    expect(await catalogIds()).toContain(a);
    expect(await catalogIds()).not.toContain(b);
    expect(await catalogIds()).not.toContain(c);
    const snapshot = JSON.stringify(db.studentPlans);
    expect((await wishlist([b])).status).toBe(400);
    expect(JSON.stringify(db.studentPlans)).toBe(snapshot);
    expect(profile.selectedTrackId).toBe(archived);
  });
});

it('rejects a wishlist containing the saved archived track before persisting any change', async () => {
  const profile = db.studentProfiles[0];
  const archived = syntheticPrefix + 'archived-wishlist-direct';
  const courseId = syntheticPrefix + 'beta';
  db.data.tracks = [{id: archived, majorId: profile.majorId, code:'ARCHIVED', name:'Archived', active:false}];
  db.curriculumCourses.find(row => row.courseId === courseId)!.trackId = archived;
  profile.isTrackSelected = true;
  profile.selectedTrackId = archived;
  expect((await authReq('put', '/wishlist').send({courseIds:[courseId]})).status).toBe(400);
  expect(db.studentPlans).toHaveLength(0);
});
