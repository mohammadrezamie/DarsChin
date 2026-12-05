import {beforeAll,beforeEach,afterEach,describe,expect,it,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
import {db,type DatabaseSchema} from '../server/db/database';
import {curriculumRouter} from '../server/routes/curriculum';
import {generateToken} from '../server/middleware/auth';
import type {AcademicRule,Curriculum,CurriculumCourse,EntryYear,User} from '../src/types';

const app=express();app.use(express.json());app.use('/api/curriculum',curriculumRouter);
let backup:DatabaseSchema,adminToken='',studentToken='';
const sourceId='test-clone-source-chart',newYear='test-clone-year-1405',targetName='چارت مستقل ورودی آزمایشی';
let c1='',c2='';
beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
  backup=db.data;
  db.data=structuredClone(backup);
  const campus=db.campuses.find(c=>c.active)!;
  const major=db.majors.find(m=>m.active&&db.degreeLevels.some(d=>d.id===m.degreeLevelId&&d.active))!;
  const sourceYear=db.entryYears.find(e=>e.active)!;
  const courses=db.courses.filter(c=>c.active);
  if(!campus||!major||!sourceYear||courses.length<2)throw Error('Synthetic seed missing academic fixtures');
  c1=courses[0].id;c2=courses[1].id;
  if(!db.universities.some(u=>u.id===campus.universityId))
    db.universities.push({id:campus.universityId,name:'دانشگاه آزمایش مستقل',code:'TEST-CLONE',active:true});
  const chart:Curriculum={id:sourceId,universityId:campus.universityId,campusId:campus.id,
    degreeLevelId:major.degreeLevelId,majorId:major.id,entryYearId:sourceYear.id,
    version:'source-1',name:'چارت مرجع ایزوله',status:'active',createdAt:new Date().toISOString()};
  const year:EntryYear={id:newYear,year:1405,active:true};
  db.entryYears.push(year);db.curricula.push(chart);
  const cc=(courseId:string,semester:number):CurriculumCourse=>({
    id:'fixture-cc-'+courseId,curriculumId:sourceId,courseId,
    trackId:null,classification:'MAJOR_REQUIRED',suggestedSemester:semester,active:true,
  });
  db.curriculumCourses.push(cc(c1,1),cc(c2,2));
  const rule:AcademicRule={id:'fixture-clone-prereq',curriculumId:sourceId,targetCourseId:c2,
    relationshipType:'PREREQUISITE',entryYearId:sourceYear.id,majorId:major.id,
    expression:{type:'COURSE',courseId:c1}};
  db.academicRules.push(rule);
  const now=new Date().toISOString();
  const admin:User={id:'test-clone-admin',mobile:'09950004011',name:'مدیر آزمایشی',
    roles:['admin'],permissions:['curriculum.manage'],createdAt:now};
  const student:User={id:'test-clone-student',mobile:'09950004012',name:'دانشجوی آزمایشی',
    roles:['student'],createdAt:now};
  db.users.push(admin,student);
  adminToken='Bearer '+generateToken(admin);studentToken='Bearer '+generateToken(student);
});
afterEach(()=>{vi.restoreAllMocks();db.data=backup;});
const clone=(body:object,token=adminToken)=>request(app).post('/api/curriculum/'+sourceId+'/clone')
  .set('Authorization',token).send(body);
const valid=()=>({entryYearId:newYear,name:targetName,version:'cohort-1405-v1',copyRules:true});
describe('کپی عملیاتی چارت مستقل برای ورودی تازه',()=>{
  it('درس‌ها و زنجیرهٔ پیش‌نیاز را با شناسه‌های تازه و سال ورود مقصد کپی می‌کند',async()=>{
    const answer=await clone(valid());
    expect(answer.status).toBe(201);
    const result=answer.body.data;
    expect(result.curriculum.status).toBe('draft');
    expect(result.curriculum.entryYearId).toBe(newYear);
    expect(result.copiedCourses).toBe(2);
    expect(result.copiedRules).toBe(1);
    const copied=db.curriculumCourses.filter(c=>c.curriculumId===result.curriculum.id);
    expect(copied.map(c=>c.courseId)).toEqual([c1,c2]);
    expect(copied.map(c=>c.suggestedSemester)).toEqual([1,2]);
    expect(copied.every(c=>!c.id.startsWith('fixture-cc'))).toBe(true);
    const rules=db.academicRules.filter(r=>r.curriculumId===result.curriculum.id);
    expect(rules).toHaveLength(1);
    expect(rules[0].entryYearId).toBe(newYear);
    expect(rules[0].expression).toEqual({type:'COURSE',courseId:c1});
    expect(db.academicRules.find(r=>r.id==='fixture-clone-prereq')?.entryYearId).not.toBe(newYear);
    expect(db.demandSurveys.some(s=>s.curriculumId===result.curriculum.id)).toBe(false);
    expect(db.demandResponses.some(r=>r.surveyId===result.curriculum.id)).toBe(false);
  });
  it('کپی فقط دروس را برای چارت نیازمند تدوین مجدد پیش‌نیاز پشتیبانی می‌کند',async()=>{
    const answer=await clone({...valid(),version:'courses-only-1405',copyRules:false});
    expect(answer.status).toBe(201);
    expect(answer.body.data.copiedRules).toBe(0);
    expect(db.academicRules.some(r=>r.curriculumId===answer.body.data.curriculum.id)).toBe(false);
  });
  it('اجازه ورود مقصدِ همان ورودی، نسخه تکراری یا شناسه نامعتبر را نمی‌دهد',async()=>{
    const original=db.curricula.find(c=>c.id===sourceId)!;
    expect((await clone({...valid(),entryYearId:original.entryYearId})).status).toBe(400);
    expect((await clone({...valid(),entryYearId:'bad-year'})).status).toBe(400);
    expect((await clone({...valid(),version:'   '})).status).toBe(400);
    expect((await clone({...valid(),status:'active'})).status).toBe(400);
    const first=await clone(valid());expect(first.status).toBe(201);
    expect((await clone(valid())).status).toBe(409);
    expect(db.curricula.filter(c=>c.entryYearId===newYear&&c.version==='cohort-1405-v1')).toHaveLength(1);
  });
  it('دانشجو نمی‌تواند چارت را کپی کند',async()=>{
    expect((await clone(valid(),studentToken)).status).toBe(403);
  });
  it('قانون ناسازگار با مبدأ را کپی نمی‌کند',async()=>{
    db.academicRules.find(r=>r.id==='fixture-clone-prereq')!.entryYearId=newYear;
    expect((await clone(valid())).status).toBe(409);
    expect((await clone({...valid(),copyRules:false})).status).toBe(201);
  });
  it('در خطای ذخیره، چارت، درس‌ها، قوانین و لاگ جدید باقی نمی‌مانند',async()=>{
    const count={
      charts:db.curricula.length,courses:db.curriculumCourses.length,
      rules:db.academicRules.length,audit:db.auditLogs.length,
    };
    vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic-disk-failure');});
    const answer=await clone(valid());
    expect(answer.status).toBe(503);
    expect(db.curricula).toHaveLength(count.charts);
    expect(db.curriculumCourses).toHaveLength(count.courses);
    expect(db.academicRules).toHaveLength(count.rules);
    expect(db.auditLogs).toHaveLength(count.audit);
    expect(JSON.stringify(answer.body)).not.toContain('synthetic-disk-failure');
  });
});

describe('Explicit same-cohort revision drafts',()=>{
  const revision=()=>({...valid(),entryYearId:db.curricula.find(c=>c.id===sourceId)!.entryYearId,
    version:'source-2',revision:true});
  it('creates an independent same-cohort draft while preserving active chart, links, rules and student data',async()=>{
    const source=structuredClone(db.curricula.find(c=>c.id===sourceId)!);
    const links=structuredClone(db.curriculumCourses.filter(c=>c.curriculumId===sourceId));
    const rules=structuredClone(db.academicRules.filter(c=>c.curriculumId===sourceId));
    const profiles=structuredClone(db.studentProfiles),surveys=structuredClone(db.demandSurveys);
    const answer=await clone(revision());
    expect(answer.status).toBe(201);
    const result=answer.body.data;
    expect(result.curriculum).toMatchObject({status:'draft',entryYearId:source.entryYearId,version:'source-2'});
    expect(result.curriculum.id).not.toBe(sourceId);
    expect(result.copiedCourses).toBe(2);
    expect(result.copiedRules).toBe(1);
    expect(db.curricula.find(c=>c.id===sourceId)).toEqual(source);
    expect(db.curriculumCourses.filter(c=>c.curriculumId===sourceId)).toEqual(links);
    expect(db.academicRules.filter(c=>c.curriculumId===sourceId)).toEqual(rules);
    expect(db.studentProfiles).toEqual(profiles);
    expect(db.demandSurveys).toEqual(surveys);
    expect(db.academicRules.find(c=>c.curriculumId===result.curriculum.id)?.entryYearId).toBe(source.entryYearId);
  });
  it('rejects reused version, different cohort, invalid flag and non-active source',async()=>{
    expect((await clone({...revision(),version:' source-1 '})).status).toBe(409);
    expect((await clone({...revision(),entryYearId:newYear})).status).toBe(400);
    expect((await clone({...revision(),revision:'true'})).status).toBe(400);
    db.curricula.find(c=>c.id===sourceId)!.status='archived';
    expect((await clone(revision())).status).toBe(400);
  });
  it('rejects duplicate revision and unauthorized student access',async()=>{
    expect((await clone(revision(),studentToken)).status).toBe(403);
    expect((await clone(revision())).status).toBe(201);
    expect((await clone(revision())).status).toBe(409);
  });
  it('rolls back revision creation on failed persistence',async()=>{
    const before=structuredClone(db.data);
    vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic-revision-disk-failure');});
    const result=await clone(revision());
    expect(result.status).toBe(503);
    expect(JSON.stringify(result.body)).not.toContain('synthetic-revision-disk-failure');
    expect(db.data).toEqual(before);
  });
});

describe('Scoped graph validation during curriculum cloning',()=>{
  function scoped(){
    const chart=db.curricula.find(c=>c.id===sourceId)!;
    const tracks=['synthetic-clone-track-a','synthetic-clone-track-b'];
    for(const id of tracks)db.tracks.push({id,majorId:chart.majorId,name:id,code:id,active:true});
    const first=db.academicRules.find(r=>r.id==='fixture-clone-prereq')!;
    first.trackId=tracks[0];
    db.academicRules.push({...first,id:'synthetic-opposite-track-rule',trackId:tracks[1],
      targetCourseId:c1,expression:{type:'COURSE',courseId:c2}});
    return {tracks,first};
  }
  it('copies independent track graphs without treating opposite edges as a cycle',async()=>{
    scoped();
    const response=await clone(valid());
    expect(response.status).toBe(201);
    expect(response.body.data.copiedRules).toBe(2);
  });
  it('rejects a cycle in a track after shared prerequisites are inherited',async()=>{
    const f=scoped();f.first.trackId=null;
    expect((await clone(valid())).status).toBe(409);
  });
  it('rejects a legacy common rule referencing a track-only course',async()=>{
    const f=scoped();f.first.trackId=null;
    db.curriculumCourses.find(c=>c.curriculumId===sourceId&&c.courseId===c1)!.trackId=f.tracks[0];
    expect((await clone(valid())).status).toBe(409);
    expect((await clone({...valid(),copyRules:false})).status).toBe(201);
  });
});
