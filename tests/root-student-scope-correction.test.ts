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

describe('Read-only course equivalence screening',()=>{
  function fixture(){
    const profile=db.studentProfiles.find(row=>row.userId===userId)!;
    const source=db.curricula.find(row=>row.id===profile.curriculumId)!;
    const target=db.curricula.find(row=>row.id===targetId)!;
    const course=(id:string)=>({id,code:id,name:'Identical synthetic name',units:3,practicalUnits:0,category:'تخصصی' as const,active:true});
    const old=course('synthetic-equivalence-old'),next=course('synthetic-equivalence-new'),other=course('synthetic-equivalence-other');
    db.courses.push(old,next,other);
    for(const [chart,courseId] of [[source.id,old.id],[target.id,next.id],[target.id,other.id]]){
      db.curriculumCourses.push({id:'eq-'+chart+courseId,curriculumId:chart,courseId,classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
    }
    db.studentPassedCourses.push({id:'eq-own',userId,courseId:old.id,grade:15,status:'PASSED',passedAt:'2026-01-01'},
      {id:'eq-repeat',userId,courseId:old.id,grade:16,status:'PASSED',passedAt:'2026-01-02'},
      {id:'eq-foreign',userId:'other-student',courseId:old.id,grade:19,status:'PASSED',passedAt:'2026-01-01'});
    const propose=(proposals:object[],auth=rootAuth)=>request(app).post('/api/admin/students/'+userId+'/equivalence-preview')
      .set('Authorization',auth).send({targetCurriculumId:target.id,proposals});
    const mapping={sourceAttemptId:'eq-own',targetCourseId:next.id};
    const record=(expectedPlan:string,proposals:object[]=[mapping],auth=rootAuth,disposition='REFER_FOR_ACADEMIC_REVIEW')=>
      request(app).post('/api/admin/students/'+userId+'/equivalence-review').set('Authorization',auth)
        .send({targetCurriculumId:target.id,proposals,expectedPlan,disposition});
    const context=(targetCurriculumId?:string,auth=rootAuth)=>request(app).get('/api/admin/students/'+userId+'/equivalence-context')
      .set('Authorization',auth).query(targetCurriculumId===undefined?{}:{targetCurriculumId});
    return {profile,source,target,old,next,other,propose,mapping,record,context};
  }
  it('returns only private owned attempts and selected destination common courses without writes',async()=>{
    const f=fixture(),before=structuredClone(db.data);
    const initial=await f.context();
    expect(initial.status).toBe(200);
    expect(initial.headers['cache-control']).toBe('private, no-store');
    expect(initial.body.data.source.id).toBe(f.source.id);
    expect(initial.body.data.attempts.map((row:any)=>row.id)).toEqual(['eq-own','eq-repeat']);
    expect(initial.body.data.targets.some((row:any)=>row.id===f.target.id)).toBe(true);
    expect(initial.body.data.targetCourses).toEqual([]);
    const selected=await f.context(f.target.id);
    expect(selected.body.data.target.id).toBe(f.target.id);
    expect(selected.body.data.targetCourses.map((row:any)=>row.id)).toEqual([f.next.id,f.other.id]);
    expect(selected.body.data.attempts[0]).toMatchObject({sourceCommon:true,grade:15,course:{id:f.old.id}});
    expect(db.data).toEqual(before);
  });
  it('denies non-root context access and rejects stale or ambiguous chart destinations',async()=>{
    const f=fixture();
    for(const auth of [delegateAuth,studentAuth])expect((await f.context(f.target.id,auth)).status).toBe(403);
    expect((await f.context('missing')).status).toBe(409);
    expect((await f.context(f.source.id)).status).toBe(409);
    db.curricula.push({...f.target,id:'eq-context-ambiguous'});
    expect((await f.context(f.target.id)).status).toBe(409);
    delete f.profile.curriculumId;
    expect((await f.context()).status).toBe(409);
  });
  it('returns only validated review history for this student and never raw audit details or preview digests',async()=>{
    const f=fixture(),p=await f.propose([f.mapping]);
    expect((await f.record(p.body.data.plan)).status).toBe(200);
    db.auditLogs.push({...db.auditLogs.at(-1)!,id:'synthetic-foreign-review',entityId:'another-student'},
      {...db.auditLogs.at(-1)!,id:'synthetic-malformed-review',details:'private raw audit content'});
    const before=structuredClone(db.data),result=await f.context(f.target.id);
    expect(result.status).toBe(200);
    expect(result.body.data.history).toHaveLength(1);
    expect(result.body.data.history[0]).toMatchObject({disposition:'REFER_FOR_ACADEMIC_REVIEW',proposals:[f.mapping],creditsGranted:0});
    expect(result.body.data.history[0].plan).toBeUndefined();
    expect(JSON.stringify(result.body)).not.toContain(p.body.data.plan);
    expect(result.body.data.invalidHistoryCount).toBe(1);
    expect(JSON.stringify(result.body)).not.toContain('private raw audit content');
    expect(JSON.stringify(result.body)).not.toContain('synthetic-foreign-review');
    expect(db.data).toEqual(before);
  });
  it('screens explicit proposals without awarding credits or modifying history',async()=>{
    const f=fixture(),before=structuredClone(db.data);
    const none=await f.propose([]);
    expect(none.body.data.rows).toEqual([]);
    const p=await f.propose([f.mapping]);
    expect(p.status).toBe(200);
    expect(p.headers['cache-control']).toBe('private, no-store');
    expect(p.body.data).toMatchObject({reviewableCount:1,creditsGranted:0,requiresHumanApproval:true,unmappedAttemptIds:['eq-repeat']});
    expect(p.body.data.rows[0]).toMatchObject({status:'REVIEWABLE',issues:[],sourceUnits:3,targetUnits:3});
    expect(db.data).toEqual(before);
  });
  it('never counts multiple attempts at one source or repeated target proposals twice',async()=>{
    const f=fixture();
    const p=await f.propose([f.mapping,{sourceAttemptId:'eq-repeat',targetCourseId:f.other.id}]);
    expect(p.body.data.reviewableCount).toBe(0);
    expect(p.body.data.rows.every((row:any)=>row.issues.includes('DUPLICATE_SOURCE'))).toBe(true);
    const repeated=await f.propose([f.mapping,{sourceAttemptId:'eq-repeat',targetCourseId:f.next.id}]);
    expect(repeated.body.data.rows.every((row:any)=>row.issues.includes('DUPLICATE_TARGET'))).toBe(true);
  });
  it('does not disclose another student attempt and denies non-root requests',async()=>{
    const f=fixture();
    const p=await f.propose([{...f.mapping,sourceAttemptId:'eq-foreign'}]);
    expect(p.body.data.rows[0]).toMatchObject({sourceCourseId:null,sourceUnits:null,status:'NEEDS_REVIEW'});
    expect(p.body.data.rows[0].issues).toContain('SOURCE_ATTEMPT_UNAVAILABLE');
    expect((await f.propose([f.mapping],studentAuth)).status).toBe(403);
    expect((await f.propose([f.mapping],delegateAuth)).status).toBe(403);
  });
  it('flags failed, missing and contradictory grades as incomplete evidence',async()=>{
    const f=fixture();
    const row=db.studentPassedCourses.find(row=>row.id==='eq-own')!;
    for(const [status,grade] of [['FAILED',18],['PASSED',9],['PASSED',undefined],['ABSENT',15]] as const){
      row.status=status;row.grade=grade;
      const p=await f.propose([f.mapping]);
      expect(p.body.data.rows[0].issues).toContain('PASS_EVIDENCE_INCOMPLETE');
      expect(p.body.data.reviewableCount).toBe(0);
    }
  });
  it('flags changed academic fields and refuses track-only or foreign course mappings',async()=>{
    const f=fixture();
    f.next.practicalUnits=1;
    expect((await f.propose([f.mapping])).body.data.rows[0].issues).toContain('ACADEMIC_FIELDS_DIFFER');
    const targetLink=db.curriculumCourses.find(row=>row.curriculumId===f.target.id&&row.courseId===f.next.id)!;
    targetLink.trackId='synthetic-track-only';
    expect((await f.propose([f.mapping])).body.data.rows[0].issues).toContain('TARGET_NOT_COMMON');
    const sourceLink=db.curriculumCourses.find(row=>row.curriculumId===f.source.id&&row.courseId===f.old.id)!;
    sourceLink.trackId='synthetic-track-only';
    expect((await f.propose([f.mapping])).body.data.rows[0].issues).toContain('SOURCE_NOT_COMMON');
  });
  it('records a reviewed referral once without awarding credit or changing student records',async()=>{
    const f=fixture(),before=structuredClone(db.data);
    const p=await f.propose([f.mapping]);
    expect(p.body.data.plan).toMatch(/^[a-f0-9]{64}$/);
    const result=await f.record(p.body.data.plan);
    expect(result.status).toBe(200);
    expect(result.body.data).toMatchObject({creditsGranted:0,requiresHumanApproval:true,disposition:'REFER_FOR_ACADEMIC_REVIEW'});
    const audit=db.auditLogs.at(-1)!;
    expect(audit).toMatchObject({action:'COURSE_EQUIVALENCE_REVIEW_RECORDED',entityId:userId});
    expect(JSON.parse(audit.details!)).toMatchObject({sourceCurriculumId:f.source.id,targetCurriculumId:f.target.id,proposals:[f.mapping],creditsGranted:0});
    expect({...db.data,auditLogs:before.auditLogs}).toEqual(before);
    expect((await f.record(p.body.data.plan)).status).toBe(409);
    expect(db.auditLogs).toHaveLength(before.auditLogs.length+1);
  });
  it('requires a current preview and verified root, and cannot record blocked or empty proposals',async()=>{
    const f=fixture();
    const p=await f.propose([f.mapping]);
    const before=db.auditLogs.length;
    expect((await f.record(p.body.data.plan,[f.mapping],delegateAuth)).status).toBe(403);
    db.studentPassedCourses.find(row=>row.id==='eq-own')!.grade=16;
    expect((await f.record(p.body.data.plan)).status).toBe(409);
    const empty=await f.propose([]);
    expect((await f.record(empty.body.data.plan,[])).status).toBe(409);
    f.next.practicalUnits=1;
    const mismatch=await f.propose([f.mapping]);
    expect((await f.record(mismatch.body.data.plan)).status).toBe(409);
    expect(db.auditLogs).toHaveLength(before);
  });
  it('preserves data if the review audit cannot be committed',async()=>{
    const f=fixture(),p=await f.propose([f.mapping]),before=structuredClone(db.data);
    vi.spyOn(db,'commitAcademicAudit').mockImplementationOnce(()=>{throw Error('private storage path');});
    const result=await f.record(p.body.data.plan);
    expect(result.status).toBe(503);
    expect(JSON.stringify(result.body)).not.toContain('private storage path');
    expect(db.data).toEqual(before);
  });
  it('requires an exact stored source and unique active target; accepts historical source versions',async()=>{
    const f=fixture();
    f.source.status='archived';
    expect((await f.propose([f.mapping])).status).toBe(200);
    delete f.profile.curriculumId;
    expect((await f.propose([f.mapping])).status).toBe(409);
    f.profile.curriculumId=f.source.id;
    db.curricula.push({...f.target,id:'eq-ambiguous'});
    expect((await f.propose([f.mapping])).status).toBe(409);
  });
});
