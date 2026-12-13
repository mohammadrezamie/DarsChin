import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import request from 'supertest';
import { db, type DatabaseSchema } from '../server/db/database';
import { studentRouter } from '../server/routes/student';
import { generateToken } from '../server/middleware/auth';
import type { User, StudentAcademicProfile, Course, CourseOffering, CurriculumCourse } from '../src/types';

const app = express();
app.use(express.json());
app.use('/api/student', studentRouter);

const studentId='synthetic-atomic-planning-student';
const otherId='synthetic-atomic-planning-peer';
const courseId='synthetic-atomic-planning-course';
const offeringId='synthetic-atomic-planning-offer';
const alternateId='synthetic-atomic-planning-alternative';
const foreignId='synthetic-foreign-campus-offer';
const privateMarker='SYNTHETIC_PRIVATE_PATH:/private/student-plan.env';
let previous: DatabaseSchema;
let token='';
let otherToken='';
let chartId='';
let termId='';
let campusId='';

beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
  previous=db.data;
  const chart=previous.curricula.find(c=>c.status==='active');
  const term=previous.academicTerms.find(t=>t.isCurrent) ?? previous.academicTerms[0];
  if(!chart || !term)throw Error('Missing synthetic chart/term');
  chartId=chart.id;termId=term.id;campusId=chart.campusId;
  const user=(id:string,mobile:string):User=>({
    id,mobile,name:'Synthetic planning student',roles:['student'],createdAt:new Date().toISOString()
  });
  const me=user(studentId,'09900006713'),other=user(otherId,'09900006714');
  const profile:StudentAcademicProfile={
    userId:studentId,universityId:chart.universityId,campusId:chart.campusId,
    degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,entryYearId:chart.entryYearId,
    isTrackSelected:false,desiredTrackIds:[],currentTermId:termId,updatedAt:new Date().toISOString(),
  };
  const course:Course={id:courseId,code:'SYN-001',name:'درس آزمایشی برنامه‌ریز',
    units:2,category:'تخصصی',active:true};
  const curriculumCourse:CurriculumCourse={id:'cc-'+courseId,curriculumId:chartId,
    courseId,classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true};
  const offering=(id:string,campus=campusId,groupCode='41'):CourseOffering=>({
    id,termId,campusId:campus,courseId,groupCode,instructor:'Synthetic teacher',
    dayOfWeek:'شنبه',startTime:'08:00',endTime:'09:30',
    capacity:30,enrolledCount:0,active:true,source:'manual',
  });
  db.data={
    ...previous,
    users:[me,other],
    studentProfiles:[profile,{...profile,userId:otherId}],
    curricula:[{...chart}],
    courses:[...previous.courses,course],
    curriculumCourses:[...previous.curriculumCourses,curriculumCourse],
    courseOfferings:[
      offering(offeringId),offering(alternateId,campusId,'42'),
      offering(foreignId,'synthetic-foreign-campus','43'),
    ],
    studentPlans:[],studentPlanReceipts:[],studentPassedCourses:[],auditLogs:[],
  };
  token='Bearer '+generateToken(me);
  otherToken='Bearer '+generateToken(other);
});
afterEach(()=>{vi.restoreAllMocks();db.data=previous;});

const post=(route:string,auth=token)=>request(app).post('/api/student'+route).set('Authorization',auth);
const put=(route:string,auth=token)=>request(app).put('/api/student'+route).set('Authorization',auth);
const get=(route:string,auth=token)=>request(app).get('/api/student'+route).set('Authorization',auth);
const failedSave=()=>vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error(privateMarker);});
const noLeak=(res:{body:unknown})=>expect(JSON.stringify(res.body)).not.toContain(privateMarker);

describe('real student term/chart-scoped planning and durable writes',()=>{
  const op=(n:number)=>n.toString(16).padStart(32,'0');
  const headers=(version:string,operationId:string)=>({'X-Student-Plan-Version':version,'X-Student-Plan-Operation':operationId});

  it('records and observes every actual guarded mutation, without exposing request hashes',async()=>{
    let version=(await get('/plan')).body.planVersion;
    const actions=[
      ()=>put('/wishlist').set(headers(version,op(1))).send({courseIds:[courseId]}),
      ()=>put('/journey').set(headers(version,op(2))).send({step:4}),
      ()=>put('/plan').set(headers(version,op(3))).send({coursePriorities:[courseId]}),
      ()=>post('/plan/select').set(headers(version,op(4))).send({offeringId,action:'add'}),
      ()=>post('/plan/select').set(headers(version,op(5))).send({offeringId,action:'remove'}),
    ];
    for(let i=0;i<actions.length;i++){
      const saved=await actions[i]();
      expect(saved.status).toBe(200);
      version=saved.body.planVersion;
      const lookup=await get('/plan/receipts/'+op(i+1));
      expect(lookup.status).toBe(200);
      expect(lookup.body.data).toEqual({status:'observed',operationId:op(i+1),termId,planVersion:version});
      expect(lookup.headers['cache-control']).toContain('no-store');
    }
    const spy=vi.spyOn(db,'save');
    const noop=await post('/plan/select').set(headers(version,op(6))).send({offeringId,action:'remove'});
    expect(noop.status).toBe(200);
    expect((await get('/plan/receipts/'+op(6))).body.data.status).toBe('missing');
    expect(db.data.studentPlanReceipts).toHaveLength(5);
    expect(spy).not.toHaveBeenCalled();
    expect(JSON.stringify((await get('/plan')).body)).not.toContain('requestHash');
  });

  it('allows exactly one of six same-version writes and one independent peer write',async()=>{
    const initial=(await get('/plan')).body.planVersion;
    const peerInitial=(await get('/plan',otherToken)).body.planVersion;
    const spy=vi.spyOn(db,'save');
    const replies=await Promise.all([
      ...Array.from({length:6},(_,i)=>put('/journey').set(headers(initial,op(i+1))).send({step:i+1})),
      put('/journey',otherToken).set(headers(peerInitial,op(1))).send({step:0}),
    ]);
    const winners=replies.slice(0,6).map((reply,i)=>({reply,i})).filter(x=>x.reply.status===200);
    expect(winners).toHaveLength(1);
    expect(replies[6].status).toBe(200);
    const winner=winners[0];
    for(let i=0;i<6;i++)if(i!==winner.i){
      expect(replies[i].status).toBe(412);
      expect(replies[i].body.code).toBe('PLAN_VERSION_CONFLICT');
      expect((await get('/plan/receipts/'+op(i+1))).body.data.status).toBe('missing');
    }
    const own=await get('/plan'),peer=await get('/plan',otherToken);
    expect(own.body.data).toMatchObject({userId:studentId,termId,journeyStep:winner.i+1});
    expect(peer.body.data).toMatchObject({userId:otherId,termId,journeyStep:0});
    expect(own.body.planVersion).toBe(winner.reply.body.planVersion);
    expect(peer.body.planVersion).toBe(replies[6].body.planVersion);
    expect(db.data.studentPlanReceipts).toHaveLength(2);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('resolves simultaneous identical operation submissions without a second write',async()=>{
    const version=(await get('/plan')).body.planVersion;
    const spy=vi.spyOn(db,'save');
    const send=()=>put('/journey').set(headers(version,op(1))).send({step:4});
    const results=await Promise.all([send(),send()]);
    expect(results.map(r=>r.status).sort()).toEqual([200,409]);
    expect(results.find(r=>r.status===409)?.body.code).toBe('PLAN_OPERATION_RECORDED');
    expect((await get('/plan/receipts/'+op(1))).body.data.status).toBe('observed');
    expect(db.data.studentPlanReceipts).toHaveLength(1);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('rejects repeated or mismatched operation IDs without a write, even after newer commits',async()=>{
    const initial=(await get('/plan')).body.planVersion;
    const original=await put('/journey').set(headers(initial,op(1))).send({step:4});
    expect(original.status).toBe(200);
    expect((await put('/journey').set(headers(original.body.planVersion,op(2))).send({step:5})).status).toBe(200);
    const before=structuredClone(db.data.studentPlanReceipts);
    const spy=vi.spyOn(db,'save');
    const identical=await put('/journey').set(headers(initial,op(1))).send({step:4});
    expect(identical.status).toBe(409);
    expect(identical.body.code).toBe('PLAN_OPERATION_RECORDED');
    const changed=await put('/journey').set(headers(initial,op(1))).send({step:6});
    expect(changed.status).toBe(409);
    expect(changed.body.code).toBe('PLAN_OPERATION_MISMATCH');
    expect((await get('/plan')).body.data.journeyStep).toBe(5);
    expect((await get('/plan/receipts/'+op(1))).body.data.planVersion).toBe(original.body.planVersion);
    expect(db.data.studentPlanReceipts).toEqual(before);
    expect(spy).not.toHaveBeenCalled();
  });

  it('isolates observations by account and current term and rejects malformed IDs',async()=>{
    const version=(await get('/plan')).body.planVersion;
    expect((await put('/journey').set(headers(version,'invalid')).send({step:4})).status).toBe(400);
    expect((await put('/journey').set('X-Student-Plan-Operation',op(1)).send({step:4})).status).toBe(400);
    expect((await get('/plan/receipts/invalid')).status).toBe(400);
    expect((await get('/plan/receipts/'+op(1),'')).status).toBe(401);
    expect((await put('/journey').set(headers(version,op(1))).send({step:4})).status).toBe(200);
    expect((await get('/plan/receipts/'+op(1),otherToken)).body.data.status).toBe('missing');
    const term=db.academicTerms.find(t=>t.id===termId)!;
    db.data.academicTerms=[...db.academicTerms,{...term,id:'synthetic-next-receipt',active:true}];
    db.studentProfiles[0].currentTermId='synthetic-next-receipt';
    expect((await get('/plan/receipts/'+op(1))).body.data).toEqual({status:'missing',termId:'synthetic-next-receipt',operationId:op(1)});
  });

  it.skipIf(process.platform === 'win32')('does not acknowledge late flush failure but observes the same plan and receipt on disk',async()=>{
    const version=(await get('/plan')).body.planVersion;
    const rename=vi.spyOn(fs,'renameSync');
    const realSync=fs.fsyncSync;
    const fail=vi.spyOn(fs,'fsyncSync').mockImplementation(fd=>{
      if(fs.fstatSync(fd).isDirectory())throw Error(privateMarker);
      return realSync(fd);
    });
    const result=await put('/journey').set(headers(version,op(1))).send({step:4});
    fail.mockRestore();
    expect(result.status).toBe(503);noLeak(result);
    expect(result.body.planVersion).toBeUndefined();
    expect(rename).toHaveBeenCalledTimes(1);
    const disk=JSON.parse(fs.readFileSync(rename.mock.calls[0][1],'utf8'));
    rename.mockRestore();
    const fresh=await get('/plan');
    const receipt=await get('/plan/receipts/'+op(1));
    expect(receipt.body.data.status).toBe('observed');
    expect(receipt.body.data.planVersion).toBe(fresh.body.planVersion);
    expect(disk.studentPlanReceipts).toEqual(db.data.studentPlanReceipts);
    expect(disk.studentPlans).toEqual(db.studentPlans);
    expect(fresh.body.data.journeyStep).toBe(4);
  });

  it('does not create receipt or plan after pre-replacement failure',async()=>{
    const version=(await get('/plan')).body.planVersion;
    const fail=failedSave();
    const result=await put('/journey').set(headers(version,op(1))).send({step:4});
    fail.mockRestore();
    expect(result.status).toBe(503);
    expect((await get('/plan/receipts/'+op(1))).body.data.status).toBe('missing');
    expect(db.data.studentPlanReceipts).toEqual([]);
    expect(db.studentPlans).toEqual([]);
    expect((await get('/plan')).body.planVersion).toBe(version);
  });

  it('returns an empty plan on GET without writing a phantom record',async()=>{
    const spy=vi.spyOn(db,'save');
    const response=await get('/plan');
    expect(response.status).toBe(200);
    expect(response.body.data.selectedOfferingIds).toEqual([]);
    expect(db.studentPlans).toHaveLength(0);
    expect(spy).not.toHaveBeenCalled();
    expect(response.headers['cache-control']).toContain('no-store');
  });

  it('rejects stale versions across all four plan endpoints without modifying disk',async()=>{
    const initial=await get('/plan');
    const version=initial.body.planVersion;
    expect(version).toMatch(/^[a-f0-9]{64}$/);
    expect((await get('/plan')).body.planVersion).toBe(version);
    const fresh=await put('/wishlist').set('X-Student-Plan-Version',version).send({courseIds:[courseId]});
    expect(fresh.status).toBe(200);
    expect(fresh.body.planVersion).not.toBe(version);
    expect((await get('/plan')).body.planVersion).toBe(fresh.body.planVersion);
    const before=structuredClone(db.studentPlans);
    const spy=vi.spyOn(db,'save');
    const responses=await Promise.all([
      put('/wishlist').set('X-Student-Plan-Version',version).send({courseIds:[]}),
      put('/journey').set('X-Student-Plan-Version',version).send({step:4}),
      put('/plan').set('X-Student-Plan-Version',version).send({coursePriorities:[courseId]}),
      post('/plan/select').set('X-Student-Plan-Version',version).send({offeringId,action:'remove'}),
    ]);
    for(const result of responses){
      expect(result.status).toBe(412);
      expect(result.body.code).toBe('PLAN_VERSION_CONFLICT');
      expect(result.headers['cache-control']).toContain('no-store');
    }
    expect(spy).not.toHaveBeenCalled();
    expect(db.studentPlans).toEqual(before);
  });

  it('rotates versions for every committed mutation and keeps read-only selection stable',async()=>{
    let version=(await get('/plan')).body.planVersion;
    for(const action of [
      ()=>put('/journey').set('X-Student-Plan-Version',version).send({step:4}),
      ()=>put('/plan').set('X-Student-Plan-Version',version).send({coursePriorities:[courseId]}),
      ()=>post('/plan/select').set('X-Student-Plan-Version',version).send({offeringId,action:'add'}),
      ()=>post('/plan/select').set('X-Student-Plan-Version',version).send({offeringId,action:'remove'}),
    ]){
      const response=await action();
      expect(response.status).toBe(200);
      expect(response.body.planVersion).toMatch(/^[a-f0-9]{64}$/);
      expect(response.body.planVersion).not.toBe(version);
      version=response.body.planVersion;
    }
    const spy=vi.spyOn(db,'save');
    const noop=await post('/plan/select').set('X-Student-Plan-Version',version).send({offeringId,action:'remove'});
    expect(noop.status).toBe(200);
    expect(noop.body.planVersion).toBe(version);
    expect(noop.body.data.selectedOfferingIds).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('binds tokens to account and active term and supports legacy unguarded writers',async()=>{
    const version=(await get('/plan')).body.planVersion;
    expect((await get('/plan',otherToken)).body.planVersion).not.toBe(version);
    expect((await put('/journey',otherToken).set('X-Student-Plan-Version',version).send({step:3})).status).toBe(412);
    expect((await put('/journey').set('X-Student-Plan-Version','invalid').send({step:3})).status).toBe(400);
    expect(db.studentPlans).toHaveLength(0);
    expect((await put('/journey').send({step:3})).status).toBe(200);
    expect((await put('/journey').set('X-Student-Plan-Version',version).send({step:4})).status).toBe(412);
    const own=(await get('/plan')).body.planVersion;
    const term=db.academicTerms.find(t=>t.id===termId)!;
    db.data.academicTerms=[...db.academicTerms,{...term,id:'synthetic-next-guarded',active:true}];
    db.studentProfiles[0].currentTermId='synthetic-next-guarded';
    expect((await put('/journey').set('X-Student-Plan-Version',own).send({step:5})).status).toBe(412);
    expect(db.studentPlans).toHaveLength(1);
  });

  it('keeps the previous token on pre-rename failure and never issues a success receipt',async()=>{
    const version=(await get('/plan')).body.planVersion;
    const fail=failedSave();
    const response=await put('/journey').set('X-Student-Plan-Version',version).send({step:4});
    fail.mockRestore();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('PLAN_WRITE_UNCONFIRMED');
    expect(response.body.planVersion).toBeUndefined();
    expect((await get('/plan')).body.planVersion).toBe(version);
    noLeak(response);
  });

  it('allows exactly one of two simultaneous guarded writes',async()=>{
    const version=(await get('/plan')).body.planVersion;
    const results=await Promise.all([
      put('/journey').set('X-Student-Plan-Version',version).send({step:4}),
      put('/journey').set('X-Student-Plan-Version',version).send({step:5}),
    ]);
    expect(results.map(x=>x.status).sort()).toEqual([200,412]);
    const accepted=results.find(x=>x.status===200)!;
    const stored=await get('/plan');
    expect(stored.body.data.journeyStep).toBe(accepted.body.data.step);
    expect(stored.body.planVersion).toBe(accepted.body.planVersion);
  });

  it('does not alter a saved plan when its explicit term is inactive',async()=>{
    expect((await post('/plan/select').send({offeringId,action:'add'})).status).toBe(200);
    const stored=structuredClone(db.studentPlans);
    db.data.academicTerms=[
      {...db.academicTerms.find(term=>term.id===termId)!,active:false,isCurrent:false},
      {...db.academicTerms.find(term=>term.id===termId)!,id:'synthetic-next-active',active:true,isCurrent:true},
    ];
    const spy=vi.spyOn(db,'save');
    const responses=await Promise.all([
      get('/plan'),
      put('/plan').send({coursePriorities:[courseId]}),
      post('/plan/select').send({offeringId,action:'remove'}),
      put('/wishlist').send({courseIds:[courseId]}),
      put('/journey').send({step:5}),
      put('/profile').send({currentTermId:termId}),
    ]);
    expect(responses.map(response=>response.status)).toEqual([409,409,409,409,409,400]);
    expect(db.studentPlans).toEqual(stored);
    expect(db.studentProfiles[0].currentTermId).toBe(termId);
    expect(spy).not.toHaveBeenCalled();
  });

  it('uses the active current term only when there is no explicit term',async()=>{
    const fixture=db.academicTerms.find(term=>term.id===termId)!;
    db.data.academicTerms=[
      {...fixture,id:'synthetic-inactive-current',active:false,isCurrent:true},
      {...fixture,active:true,isCurrent:true},
    ];
    db.studentProfiles[0].currentTermId=null;
    expect((await put('/wishlist').send({courseIds:[courseId]})).status).toBe(200);
    expect(db.studentPlans.map(plan=>plan.termId)).toEqual([termId]);
    expect((await get('/plan')).body.data.termId).toBe(termId);
  });

  it('denies selecting another campus or a wrong entry year, without leaving a plan',async()=>{
    const foreign=await post('/plan/select').send({offeringId:foreignId,action:'add'});
    expect(foreign.status).toBe(403);
    const otherCampus=await put('/plan').send({selectedOfferingIds:[foreignId]});
    expect(otherCampus.status).toBe(400);
    db.studentProfiles[0].entryYearId='synthetic-wrong-year';
    expect((await post('/plan/select').send({offeringId,action:'add'})).status).toBe(409);
    expect((await put('/plan').send({selectedOfferingIds:[offeringId]})).status).toBe(409);
    expect(db.studentPlans).toHaveLength(0);
  });

  it('rejects unpublished or duplicate active charts and never chooses an arbitrary chart',async()=>{
    db.curricula[0].status='draft';
    expect((await put('/plan').send({selectedOfferingIds:[offeringId]})).status).toBe(409);
    db.curricula[0].status='active';
    db.curricula.push({...db.curricula[0],id:'synthetic-duplicate-active-chart'});
    expect((await post('/plan/select').send({offeringId,action:'add'})).status).toBe(409);
    expect(db.studentPlans).toHaveLength(0);
  });

  it('rejects duplicate groups of one course and keeps selected offerings authoritative',async()=>{
    const group=await put('/plan').send({selectedOfferingIds:[offeringId,alternateId]});
    expect(group.status).toBe(400);
    const same=await put('/plan').send({selectedOfferingIds:[offeringId,offeringId]});
    expect(same.status).toBe(400);
    expect(db.studentPlans).toHaveLength(0);
  });

  it('allows a scoped group and swaps its alternative without selecting both',async()=>{
    const first=await post('/plan/select').send({offeringId,action:'add'});
    expect(first.status).toBe(200);
    expect(first.body.selectedOfferingIds).toEqual([offeringId]);
    const swap=await post('/plan/select').send({offeringId:alternateId,action:'add'});
    expect(swap.status).toBe(200);
    expect(swap.body.selectedOfferingIds).toEqual([alternateId]);
    expect(swap.body.plan.offeringPriorities[courseId]).toEqual([alternateId,offeringId]);
    expect(db.studentPlans.filter(p=>p.userId===studentId)).toHaveLength(1);
    expect((await get('/plan',otherToken)).body.data.selectedOfferingIds).toEqual([]);
  });

  it('allows partial priority updates without revalidating or overwriting unrelated selected groups',async()=>{
    expect((await post('/plan/select').send({offeringId,action:'add'})).status).toBe(200);
    expect((await put('/plan').send({offeringPriorities:{[courseId]:[offeringId,alternateId]}})).status).toBe(200);
    const first=db.courseOfferings.find(item=>item.id===offeringId)!;
    first.enrolledCount=first.capacity;
    // Sorting is not a selection and must still work if an old group is now full.
    expect((await put('/plan').send({coursePriorities:[courseId]})).status).toBe(200);
    const sorted=(await get('/plan')).body.data;
    expect(sorted.selectedOfferingIds).toEqual([offeringId]);
    expect(sorted.offeringPriorities[courseId]).toEqual([offeringId,alternateId]);
    expect(sorted.coursePriorities).toEqual([courseId]);
    expect((await put('/plan').send({offeringPriorities:{[courseId]:[offeringId]}})).status).toBe(200);
    const updated=(await get('/plan')).body.data;
    expect(updated.selectedOfferingIds).toEqual([offeringId]);
    expect(updated.coursePriorities).toEqual([courseId]);
    expect(updated.offeringPriorities[courseId]).toEqual([offeringId]);
  });

  it('does not commit a phantom plan or altered priorities after write failure',async()=>{
    let fail=failedSave();
    const attempt=await post('/plan/select').send({offeringId,action:'add'});
    fail.mockRestore();
    expect(attempt.status).toBe(503);noLeak(attempt);
    expect(db.studentPlans).toHaveLength(0);

    const valid=await post('/plan/select').send({offeringId,action:'add'});
    expect(valid.status).toBe(200);
    const old=JSON.stringify(db.studentPlans);
    fail=failedSave();
    const update=await put('/plan').send({coursePriorities:[courseId]});
    fail.mockRestore();
    expect(update.status).toBe(503);noLeak(update);
    expect(JSON.stringify(db.studentPlans)).toBe(old);

    fail=failedSave();
    const removal=await post('/plan/select').send({offeringId,action:'remove'});
    fail.mockRestore();
    expect(removal.status).toBe(503);noLeak(removal);
    expect(JSON.stringify(db.studentPlans)).toBe(old);
  });

  it('saves wishlist and journey steps without phantom updates on failed disk writes',async()=>{
    const original=JSON.stringify(db.studentPlans);
    let fail=failedSave();
    const basket=await put('/wishlist').send({courseIds:[courseId]});
    fail.mockRestore();
    expect(basket.status).toBe(503);noLeak(basket);
    expect(JSON.stringify(db.studentPlans)).toBe(original);

    fail=failedSave();
    const step=await put('/journey').send({step:5});
    fail.mockRestore();
    expect(step.status).toBe(503);noLeak(step);
    expect(JSON.stringify(db.studentPlans)).toBe(original);
    expect((await put('/wishlist').send({courseIds:[courseId]})).status).toBe(200);
    expect((await put('/journey').send({step:5})).status).toBe(200);
    const after=(await get('/plan')).body.data;
    expect(after.wishlistCourseIds).toEqual([courseId]);
    expect(after.journeyStep).toBe(5);
  });
  // POSIX directory fsync happens after the replacement is visible on disk.
  // Inject the real late failure, rather than a mock that simply rejects save.
  it.skipIf(process.platform === 'win32')('keeps a newly visible wishlist after a late directory flush failure without acknowledging success',async()=>{
    const sync=fs.fsyncSync;
    const rename=vi.spyOn(fs,'renameSync');
    const fail=vi.spyOn(fs,'fsyncSync').mockImplementation(fd=>{
      if(fs.fstatSync(fd).isDirectory())throw Error(privateMarker);
      return sync(fd);
    });
    const result=await put('/wishlist').send({courseIds:[courseId]});
    fail.mockRestore();
    expect(result.status).toBe(503);noLeak(result);
    expect(rename).toHaveBeenCalledTimes(1);
    const file=rename.mock.calls[0][1];
    rename.mockRestore();
    expect(db.studentPlans).toHaveLength(1);
    expect(db.studentPlans[0].wishlistCourseIds).toEqual([courseId]);
    expect(JSON.parse(fs.readFileSync(file,'utf8')).studentPlans).toEqual(db.studentPlans);
    expect((await get('/plan')).body.data.wishlistCourseIds).toEqual([courseId]);
    expect((await get('/plan',otherToken)).body.data.wishlistCourseIds).toBeUndefined();
    // An unrelated subsequent save must not overwrite the visible plan.
    db.save();
    expect(JSON.parse(fs.readFileSync(file,'utf8')).studentPlans).toEqual(db.studentPlans);
  });

  it.skipIf(process.platform === 'win32')('keeps an existing plan and alternatives aligned with disk after a late flush failure',async()=>{
    expect((await post('/plan/select').send({offeringId,action:'add'})).status).toBe(200);
    const originalPlan=db.studentPlans[0];
    const sync=fs.fsyncSync;
    const rename=vi.spyOn(fs,'renameSync');
    const fail=vi.spyOn(fs,'fsyncSync').mockImplementation(fd=>{
      if(fs.fstatSync(fd).isDirectory())throw Error(privateMarker);
      return sync(fd);
    });
    const result=await post('/plan/select').send({offeringId:alternateId,action:'add'});
    fail.mockRestore();
    expect(result.status).toBe(503);noLeak(result);
    expect(rename).toHaveBeenCalledTimes(1);
    const file=rename.mock.calls[0][1];
    rename.mockRestore();
    expect(db.studentPlans[0]).toBe(originalPlan);
    expect(db.studentPlans[0].selectedOfferingIds).toEqual([alternateId]);
    expect(db.studentPlans[0].offeringPriorities?.[courseId]).toEqual([alternateId,offeringId]);
    expect(JSON.parse(fs.readFileSync(file,'utf8')).studentPlans).toEqual(db.studentPlans);
    const confirmed=await get('/plan');
    expect(confirmed.body.data.selectedOfferingIds).toEqual([alternateId]);
    expect((await get('/plan',otherToken)).body.data.selectedOfferingIds).toEqual([]);
    db.save();
    expect(JSON.parse(fs.readFileSync(file,'utf8')).studentPlans).toEqual(db.studentPlans);
  });

  it('calculates graduation units using only the exact active cohort, never another campus',()=>{
    const initial=db.calculateStudentAcademicLimits(studentId);
    expect(initial.totalCurriculumUnits).toBeGreaterThan(0);
    db.studentProfiles[0].campusId='synthetic-mismatched-campus';
    const wrong=db.calculateStudentAcademicLimits(studentId);
    expect(wrong.totalCurriculumUnits).toBe(0);
    expect(wrong.remainingUnits).toBe(0);
    expect(wrong.isFinalSemester).toBe(false);
    db.studentProfiles[0].campusId=campusId;
    db.curricula.push({...db.curricula[0],id:'synthetic-second-active-chart'});
    const conflicted=db.calculateStudentAcademicLimits(studentId);
    expect(conflicted.totalCurriculumUnits).toBe(0);
    expect(conflicted.isFinalSemester).toBe(false);
  });

  it('does not treat unchosen track subjects as required for graduation',()=>{
    const before=db.calculateStudentAcademicLimits(studentId);
    const trackCourse:Course={
      id:'synthetic-foreign-track-requirement',
      name:'درس گرایش انتخاب‌نشده',code:'TRACK-EXTRA',units:4,active:true,category:'تخصصی',
    };
    db.courses.push(trackCourse);
    db.curriculumCourses.push({
      id:'synthetic-foreign-track-link',curriculumId:chartId,
      courseId:trackCourse.id,trackId:'synthetic-track-not-selected',
      classification:'TRACK_REQUIRED',suggestedSemester:6,active:true,
    });
    expect(db.calculateStudentAcademicLimits(studentId).remainingUnits).toBe(before.remainingUnits);
    expect(db.calculateStudentAcademicLimits(studentId).totalCurriculumUnits).toBe(before.totalCurriculumUnits);
    db.studentProfiles[0].selectedTrackId='synthetic-track-not-selected';
    const chosen=db.calculateStudentAcademicLimits(studentId);
    expect(chosen.totalCurriculumUnits).toBe(before.totalCurriculumUnits+4);
  });

  it('rejects cross-campus, wrong-term and wrong-course fallbacks even without primary selection',async()=>{
    const foreign=await put('/plan').send({offeringPriorities:{[courseId]:[foreignId]}});
    expect(foreign.status).toBe(400);
    const wrongTerm='synthetic-old-semester-alternative';
    db.courseOfferings.push({...db.courseOfferings[0],id:wrongTerm,termId:'different-term'});
    expect((await put('/plan').send({offeringPriorities:{[courseId]:[wrongTerm]}})).status).toBe(400);
    const wrongCourse='synthetic-mismatched-course-alternative';
    db.courseOfferings.push({...db.courseOfferings[0],id:wrongCourse,courseId:'other-course'});
    expect((await put('/plan').send({offeringPriorities:{[courseId]:[wrongCourse]}})).status).toBe(400);
    db.courseOfferings.find(row=>row.id===alternateId)!.active=false;
    expect((await put('/plan').send({offeringPriorities:{[courseId]:[alternateId]}})).status).toBe(400);
    expect(db.studentPlans).toHaveLength(0);
  });

  it('keeps already saved inactive and missing alternatives on guarded reorder, but never restores a removed reference',async()=>{
    const missing='synthetic-former-alternative',third='synthetic-current-third';
    db.courseOfferings.push({...db.courseOfferings[0],id:missing,groupCode:'44'},{...db.courseOfferings[0],id:third,groupCode:'45'});
    const saved=await put('/plan').send({selectedOfferingIds:[offeringId],offeringPriorities:{[courseId]:[offeringId,alternateId,missing,third]}});
    expect(saved.status).toBe(200);
    db.courseOfferings.find(row=>row.id===alternateId)!.active=false;
    db.data.courseOfferings=db.courseOfferings.filter(row=>row.id!==missing);
    const initial=(await get('/plan')).body;
    const reordered=[offeringId,third,alternateId,missing];
    const payload={offeringPriorities:{[courseId]:reordered}};
    expect((await put('/plan').send(payload)).status).toBe(400);
    const updated=await put('/plan').set(headers(initial.planVersion,op(41))).send(payload);
    expect(updated.status).toBe(200);
    expect(updated.body.data.selectedOfferingIds).toEqual([offeringId]);
    expect(updated.body.data.offeringPriorities[courseId]).toEqual(reordered);
    expect((await get('/plan/receipts/'+op(41))).body.data.status).toBe('observed');
    const before=structuredClone(db.data.studentPlans);
    expect((await put('/plan').set(headers(updated.body.planVersion,op(42))).send({offeringPriorities:{[courseId]:[offeringId,missing,alternateId,third]}})).status).toBe(400);
    expect((await put('/plan').set(headers(initial.planVersion,op(43))).send(payload)).status).toBe(412);
    expect(db.data.studentPlans).toEqual(before);
    const cleaned=await put('/plan').set(headers(updated.body.planVersion,op(44))).send({offeringPriorities:{[courseId]:[offeringId,third,missing]}});
    expect(cleaned.status).toBe(200);
    expect((await put('/plan').set(headers(cleaned.body.planVersion,op(45))).send(payload)).status).toBe(400);
    expect((await get('/plan')).body.data.offeringPriorities[courseId]).toEqual([offeringId,third,missing]);
  });

  it('never borrows historical references from another student or permits known foreign identities',async()=>{
    const saved=await put('/plan').send({offeringPriorities:{[courseId]:[offeringId,alternateId]}});
    expect(saved.status).toBe(200);
    db.courseOfferings.find(row=>row.id===alternateId)!.active=false;
    const peer=(await get('/plan',otherToken)).body;
    const denied=await put('/plan',otherToken).set(headers(peer.planVersion,op(46))).send({offeringPriorities:{[courseId]:[alternateId]}});
    expect(denied.status).toBe(400);
    expect((await get('/plan',otherToken)).body.data.offeringPriorities).toEqual({});
    // Simulate corrupt legacy data without granting a cross-scope exception.
    db.studentPlans[0].offeringPriorities![courseId].push(foreignId);
    const own=(await get('/plan')).body;
    const prior=structuredClone(db.data.studentPlans);
    expect((await put('/plan').set(headers(own.planVersion,op(47))).send({offeringPriorities:{[courseId]:[offeringId,alternateId,foreignId]}})).status).toBe(400);
    expect(db.data.studentPlans).toEqual(prior);
    expect((await put('/plan').set(headers(own.planVersion,op(48))).send({offeringPriorities:{[courseId]:[offeringId,alternateId]}})).status).toBe(200);
  });

  it('does not make a historical alternative selectable and restores plan and receipt on failed guarded cleanup',async()=>{
    const saved=await put('/plan').send({selectedOfferingIds:[offeringId],offeringPriorities:{[courseId]:[offeringId,alternateId]}});
    expect(saved.status).toBe(200);
    db.courseOfferings.find(row=>row.id===alternateId)!.active=false;
    const initial=(await get('/plan')).body;
    expect((await put('/plan').set(headers(initial.planVersion,op(49))).send({selectedOfferingIds:[alternateId],offeringPriorities:{[courseId]:[offeringId,alternateId]}})).status).toBe(400);
    const before=structuredClone(db.data.studentPlans);
    const receipts=structuredClone(db.data.studentPlanReceipts);
    const fail=failedSave();
    const result=await put('/plan').set(headers(initial.planVersion,op(50))).send({offeringPriorities:{[courseId]:[offeringId]}});
    fail.mockRestore();
    expect(result.status).toBe(503);noLeak(result);
    expect(db.data.studentPlans).toEqual(before);expect(db.data.studentPlanReceipts).toEqual(receipts);
    expect((await get('/plan/receipts/'+op(50))).body.data.status).toBe('missing');
    expect((await get('/plan')).body.planVersion).toBe(initial.planVersion);
  });

  it('preserves valid scoped section alternatives and both priority formats',async()=>{
    const selected=await put('/plan').send({
      selectedOfferingIds:[offeringId],
      offeringPriorities:{[courseId]:[alternateId,offeringId]},
      coursePriorities:[courseId],
    });
    expect(selected.status).toBe(200);
    expect(selected.body.data.offeringPriorities[courseId]).toEqual([alternateId,offeringId]);
    expect(selected.body.data.coursePriorities).toEqual([courseId]);
    const legacy=await put('/plan').send({coursePriorities:{[courseId]:0}});
    expect(legacy.status).toBe(200);
    expect(legacy.body.data.coursePriorities).toEqual({[courseId]:0});
  });

  it('rejects unrelated course priorities and duplicated fallback IDs before any disk write',async()=>{
    const spy=vi.spyOn(db,'save');
    expect((await put('/plan').send({coursePriorities:['course-from-other-curriculum']})).status).toBe(400);
    expect((await put('/plan').send({coursePriorities:{'foreign-course':0}})).status).toBe(400);
    expect((await put('/plan').send({offeringPriorities:{[courseId]:[offeringId,offeringId]}})).status).toBe(400);
    expect((await put('/plan').send({coursePriorities:[courseId,courseId]})).status).toBe(400);
    expect((await put('/plan').send({selectedOfferingIds:[offeringId,offeringId]})).status).toBe(400);
    expect(db.studentPlans).toHaveLength(0);
    expect(spy).not.toHaveBeenCalled();
  });

});
