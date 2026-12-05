import {afterEach,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
import {db,type DatabaseSchema} from '../server/db/database';
import {adminRouter} from '../server/routes/admin';
import {generateToken} from '../server/middleware/auth';
import type {StudentAcademicProfile,User,Curriculum} from '../src/types';

const app=express();app.use(express.json());app.use('/api/admin',adminRouter);
const userId='synthetic-reviewed-scope-student',targetId='synthetic-reviewed-scope-target';
let previous:DatabaseSchema,rootAuth:string,delegateAuth:string,studentAuth:string;
const endpoint='/api/admin/students/'+userId+'/scope-correction';
const body={targetCurriculumId:targetId,reason:'INITIAL_SCOPE_ERROR'};
const call=(payload:object,auth=rootAuth)=>request(app).post(endpoint).set('Authorization',auth).send(payload);
const preview=()=>call({...body,mode:'preview'});
const apply=(expectedPlan:string)=>call({...body,mode:'apply',expectedPlan});
beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
  previous=db.data;db.data=structuredClone(previous);
  const root=db.users.find(row=>row.id==='usr-super')!;
  const source=db.curricula.find(row=>row.status==='active')!;
  const add=(rows:any[],id:string,fields:object)=>{
    const row=rows.find(item=>item.id===id);
    if(row)Object.assign(row,fields,{active:true});else rows.push({id,...fields,active:true});
  };
  const year='synthetic-corrected-year';
  add(db.universities,source.universityId,{});
  add(db.campuses,source.campusId,{universityId:source.universityId});
  add(db.degreeLevels,source.degreeLevelId,{});
  add(db.majors,source.majorId,{degreeLevelId:source.degreeLevelId});
  add(db.entryYears,year,{year:1398});
  const target:Curriculum={...source,id:targetId,entryYearId:year,version:'corrected-v1',status:'active'};
  db.curricula.push(target);
  const student:User={id:userId,mobile:'09900009771',name:'Synthetic student',roles:['student'],createdAt:'2026-01-01'};
  const delegate:User={id:'synthetic-scope-delegate',mobile:'09900009772',name:'Synthetic manager',
    roles:['admin'],permissions:['curriculum.manage','student-management.read'],createdAt:'2026-01-01'};
  db.users.push(student,delegate);
  const profile:StudentAcademicProfile={userId,universityId:source.universityId,campusId:source.campusId,
    degreeLevelId:source.degreeLevelId,majorId:source.majorId,entryYearId:source.entryYearId,curriculumId:source.id,
    isTrackSelected:true,selectedTrackId:'synthetic-old-track',desiredTrackIds:['synthetic-old-track'],
    previousTermGpa:19,isFinalSemesterOverride:true,finalSemesterNotes:'private synthetic note',updatedAt:'2026-01-01'};
  db.studentProfiles.push(profile);
  rootAuth='Bearer '+generateToken(root);delegateAuth='Bearer '+generateToken(delegate);studentAuth='Bearer '+generateToken(student);
});
afterEach(()=>{vi.restoreAllMocks();db.data=previous;db.save();});
describe('Reviewed root-only scope correction',()=>{
  it('previews without writes and commits the exact reviewed correction with a privacy-safe audit',async()=>{
    const before=structuredClone(db.data);
    const p=await preview();
    expect(p.status).toBe(200);expect(p.headers['cache-control']).toBe('private, no-store');
    expect(p.body.data.allowed).toBe(true);
    expect(JSON.stringify(p.body)).not.toContain('private synthetic note');
    expect(db.data).toEqual(before);
    expect((await apply(p.body.data.plan)).status).toBe(200);
    const updated=db.studentProfiles.find(row=>row.userId===userId)!;
    expect(updated).toMatchObject({curriculumId:targetId,entryYearId:'synthetic-corrected-year',isTrackSelected:false,
      selectedTrackId:null,desiredTrackIds:[],previousTermGpa:null});
    expect(updated.isFinalSemesterOverride).toBeUndefined();
    expect(updated.finalSemesterNotes).toBeUndefined();
    expect(db.auditLogs.at(-1)).toMatchObject({action:'STUDENT_SCOPE_CORRECTED',entityId:userId});
    expect(db.auditLogs.at(-1)?.details).not.toContain('private synthetic note');
    expect(db.studentPassedCourses).toEqual(before.studentPassedCourses);
    expect(db.demandResponses).toEqual(before.demandResponses);
    expect(db.data.studentPlans).toEqual(before.studentPlans);
  });
  it('denies delegated administrators and students, and rejects unexpected payload fields',async()=>{
    for(const auth of [delegateAuth,studentAuth])expect((await call({...body,mode:'preview'},auth)).status).toBe(403);
    expect((await call({...body,mode:'preview',isFinalSemesterOverride:true})).status).toBe(400);
  });
  it('blocks existing academic history and a stale plan after intervening changes',async()=>{
    const p=await preview();
    const profile=db.studentProfiles.find(row=>row.userId===userId)!;
    profile.previousTermGpa=18;
    expect((await apply(p.body.data.plan)).status).toBe(409);
    const course=db.courses[0];
    db.studentPassedCourses.push({id:'synthetic-scope-attempt',userId,courseId:course.id,passedAt:'2026-01-01'});
    const blocked=await preview();
    expect(blocked.body.data).toMatchObject({allowed:false,blockers:{courseAttempts:1}});
    expect((await apply(blocked.body.data.plan)).status).toBe(409);
    expect(db.studentProfiles.find(row=>row.userId===userId)?.curriculumId).not.toBe(targetId);
  });
  it('rejects same-scope migration, ambiguous target and pre-commit storage failure',async()=>{
    const profile=db.studentProfiles.find(row=>row.userId===userId)!;
    expect((await call({...body,mode:'preview',targetCurriculumId:profile.curriculumId})).status).toBe(409);
    const target=db.curricula.find(row=>row.id===targetId)!;
    db.curricula.push({...target,id:'synthetic-ambiguous-scope'});
    expect((await preview()).status).toBe(409);
    db.data.curricula=db.curricula.filter(row=>row.id!=='synthetic-ambiguous-scope');
    const p=await preview(),before=structuredClone(db.data);
    vi.spyOn(db,'commitCurriculumProfilePins').mockImplementationOnce(()=>{throw Error('private disk failure');});
    const result=await apply(p.body.data.plan);
    expect(result.status).toBe(503);
    expect(JSON.stringify(result.body)).not.toContain('private disk failure');
    expect(db.data).toEqual(before);
  });
});
