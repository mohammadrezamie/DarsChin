import { beforeAll,beforeEach,afterEach,describe,expect,it,vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { db,type DatabaseSchema } from '../server/db/database';
import { curriculumRouter } from '../server/routes/curriculum';
import { generateToken } from '../server/middleware/auth';
import type { User } from '../src/types';

const app=express();app.use(express.json());app.use('/api/curriculum',curriculumRouter);
let original:DatabaseSchema,auth='';
const draftId='synthetic-chart-publishing-1405';
let sourceId='',linkId='';
beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
  original=db.data;
  db.data=structuredClone(original);
  const active=db.curricula.find(c=>c.status==='active');
  if(!active)throw Error('Missing seeded active chart');
  sourceId=active.id;
  const link=db.curriculumCourses.find(cc=>cc.curriculumId===active.id);
  if(!link)throw Error('Missing seeded curriculum course');
  const draft={...active,id:draftId,version:'synthetic-release-v77',status:'draft' as const};
  db.curricula.push(draft);
  linkId='synthetic-link-publish-test';
  const u:User={id:'synthetic-publisher',mobile:'09910006987',name:'مدیر آزمایشی',
    roles:['admin'],permissions:['curriculum.manage','prerequisite.manage'],createdAt:new Date().toISOString()};
  db.users.push(u);
  auth='Bearer '+generateToken(u);
});
afterEach(()=>{vi.restoreAllMocks();db.data=original;});
const put=(data:object)=>request(app).put('/api/curriculum/'+draftId).set('Authorization',auth).send(data);
const attach=()=>{
  const link=db.curriculumCourses.find(cc=>cc.curriculumId===sourceId)!;
  db.curriculumCourses.push({...link,id:linkId,curriculumId:draftId});
};
describe('انتشار معتبر چارت رشته / مقطع / ورودی',()=>{
  it('ایجاد مستقیم چارت فعال بدون پیش‌نویس و بررسی درس‌ها را رد می‌کند',async()=>{
    const draft=db.curricula.find(c=>c.id===draftId)!;
    const response=await request(app).post('/api/curriculum').set('Authorization',auth).send({
      universityId:draft.universityId,campusId:draft.campusId,degreeLevelId:draft.degreeLevelId,
      majorId:draft.majorId,entryYearId:draft.entryYearId,version:'bypass-publication-1',
      name:'چارت بدون مرحله انتشار',status:'active',
    });
    expect(response.status).toBe(400);
    expect(response.body.error).toContain('پیش‌نویس');
    expect(db.curricula.some(c=>c.version==='bypass-publication-1')).toBe(false);
  });
  it('چارت خالی را منتشر نمی‌کند',async()=>{
    const r=await put({status:'active'});
    expect(r.status).toBe(400);
    expect(db.curricula.find(c=>c.id===draftId)?.status).toBe('draft');
  });
  it('حتی با یک درس، دو چارت فعال در یک حوزه ایجاد نمی‌کند',async()=>{
    attach();
    const r=await put({status:'active'});
    expect(r.status).toBe(409);
    expect(db.curricula.find(c=>c.id===draftId)?.status).toBe('draft');
  });
  it('پس از رفع تداخل حوزه، چارت دارای درس را منتشر می‌کند',async()=>{
    attach();
    db.curricula.find(c=>c.id===sourceId)!.status='archived';
    const r=await put({status:'active'});
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('active');
    expect(db.curricula.find(c=>c.id===draftId)?.status).toBe('active');
  });
  it('وضعیت نامعتبر یا شکست ذخیره را بدون فساد اطلاعات رد می‌کند',async()=>{
    expect((await put({status:'invalid'})).status).toBe(400);
    const before=structuredClone(db.curricula.find(c=>c.id===draftId));
    const spy=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic file error')});
    const response=await put({name:'عنوان جدید'});
    spy.mockRestore();
    expect(response.status).toBe(503);
    expect(db.curricula.find(c=>c.id===draftId)).toEqual(before);
    expect(JSON.stringify(response.body)).not.toContain('synthetic file error');
  });
});

describe('Curriculum assignment removal integrity',()=>{
  function fixture(){
    const chart=db.curricula.find(c=>c.id===draftId)!;
    const [a,b]=db.courses.filter(c=>c.active);
    const trackId='assignment-guard-synthetic-track';
    db.tracks.push({id:trackId,majorId:chart.majorId,name:'گرایش آزمایشی',code:'TEST',active:true});
    const add=(id:string,courseId:string,trackId:string|null)=>db.curriculumCourses.push({
      id,curriculumId:draftId,courseId,trackId,classification:trackId?'TRACK_REQUIRED':'MAJOR_REQUIRED',suggestedSemester:2,active:true,
    });
    add('guard-a-common',a.id,null);add('guard-a-track',a.id,trackId);add('guard-b-common',b.id,null);
    const rule=(scope:string|null)=>db.academicRules.push({id:'guard-rule',curriculumId:draftId,trackId:scope,targetCourseId:b.id,
      relationshipType:'PREREQUISITE',expression:{type:'COURSE',courseId:a.id}});
    const del=(query='')=>request(app).delete('/api/curriculum/'+draftId+'/courses/'+a.id+query).set('Authorization',auth);
    return {trackId,rule,del};
  }
  it('rejects shared removal when a shared prerequisite would become invalid even with another track assignment',async()=>{
    const f=fixture();f.rule(null);
    const before=structuredClone({links:db.curriculumCourses,rules:db.academicRules});
    expect((await f.del('?trackId=')).status).toBe(409);
    expect({links:db.curriculumCourses,rules:db.academicRules}).toEqual(before);
  });
  it('removes only the explicit shared assignment if the remaining track assignment preserves the scoped rule',async()=>{
    const f=fixture();f.rule(f.trackId);
    const rules=structuredClone(db.academicRules);
    expect((await f.del()).status).toBe(409);
    expect((await f.del('?trackId=')).status).toBe(200);
    expect(db.curriculumCourses.some(row=>row.id==='guard-a-common')).toBe(false);
    expect(db.curriculumCourses.some(row=>row.id==='guard-a-track')).toBe(true);
    expect((await f.del('?trackId='+f.trackId)).status).toBe(409);
    expect(db.academicRules).toEqual(rules);
  });
  it('rejects repeated scope parameters and restores assignments on write failure',async()=>{
    const f=fixture();
    const before=structuredClone(db.curriculumCourses);
    expect((await f.del('?trackId=x&trackId=y')).status).toBe(400);
    vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic private disk path');});
    const result=await f.del('?trackId=');
    expect(result.status).toBe(503);
    expect(JSON.stringify(result.body)).not.toContain('synthetic private disk path');
    expect(db.curriculumCourses).toEqual(before);
  });
});

describe('Rule creation scope integrity',()=>{
  function fixture(){
    const chart=db.curricula.find(c=>c.id===draftId)!;
    const [a,b]=db.courses.filter(c=>c.active);
    const trackId='synthetic-rule-track', otherTrack='synthetic-other-track';
    for(const id of [trackId,otherTrack])db.tracks.push({id,majorId:chart.majorId,name:id,code:id,active:true});
    db.curriculumCourses.push(
      {id:'rule-source',curriculumId:draftId,courseId:a.id,trackId,classification:'TRACK_REQUIRED',suggestedSemester:1,active:true},
      {id:'rule-target',curriculumId:draftId,courseId:b.id,trackId:null,classification:'MAJOR_REQUIRED',suggestedSemester:2,active:true});
    const post=(scope:string|null)=>request(app).post('/api/curriculum/rules').set('Authorization',auth).send({
      curriculumId:draftId,trackId:scope,targetCourseId:b.id,relationshipType:'COREQUISITE',
      expression:{type:'COURSE',courseId:a.id},
    });
    return {trackId,otherTrack,post};
  }
  it('rejects shared and unrelated-track rules but accepts an exact track using shared courses',async()=>{
    const f=fixture(), before=structuredClone(db.academicRules);
    expect((await f.post(null)).status).toBe(400);
    expect((await f.post(f.otherTrack)).status).toBe(400);
    expect(db.academicRules).toEqual(before);
    const result=await f.post(f.trackId);
    expect(result.status).toBe(200);
    expect(result.body.data.trackId).toBe(f.trackId);
  });
  it('rejects inactive assignments and rolls back a failed write without leaking disk errors',async()=>{
    const f=fixture(), before=structuredClone(db.academicRules);
    const link=db.curriculumCourses.find(row=>row.id==='rule-source')!;
    link.active=false;
    expect((await f.post(f.trackId)).status).toBe(400);
    link.active=true;
    vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic private disk path');});
    const result=await f.post(f.trackId);
    expect(result.status).toBe(503);
    expect(JSON.stringify(result.body)).not.toContain('synthetic private disk path');
    expect(db.academicRules).toEqual(before);
  });
});

describe('Publication revalidates existing scoped rules',()=>{
  function fixture(){
    db.curricula.find(c=>c.id===sourceId)!.status='archived';
    const chart=db.curricula.find(c=>c.id===draftId)!;
    const [a,b]=db.courses.filter(c=>c.active);
    const tracks=['synthetic-publish-track-a','synthetic-publish-track-b'];
    for(const id of tracks)db.tracks.push({id,majorId:chart.majorId,name:id,code:id,active:true});
    const add=(id:string,courseId:string,trackId:string|null)=>db.curriculumCourses.push({
      id,curriculumId:draftId,courseId,trackId,classification:trackId?'TRACK_REQUIRED':'MAJOR_REQUIRED',suggestedSemester:2,active:true,
    });
    const rule=(id:string,source:string,target:string,trackId:string|null)=>db.academicRules.push({
      id,curriculumId:draftId,trackId,targetCourseId:target,relationshipType:'PREREQUISITE',expression:{type:'COURSE',courseId:source},
    });
    return {a,b,tracks,add,rule};
  }
  it('rejects a legacy common rule referencing a track-only course',async()=>{
    const f=fixture();
    f.add('publish-a',f.a.id,f.tracks[0]);f.add('publish-b',f.b.id,null);
    f.rule('invalid-scope',f.a.id,f.b.id,null);
    const before=structuredClone(db.data);
    expect((await put({status:'active'})).status).toBe(400);
    expect(db.data).toEqual(before);
  });
  it('rejects a cycle when common and exact-track rules are combined',async()=>{
    const f=fixture();
    f.add('publish-a',f.a.id,null);f.add('publish-b',f.b.id,null);
    f.rule('common-edge',f.a.id,f.b.id,null);
    f.rule('track-edge',f.b.id,f.a.id,f.tracks[0]);
    expect((await put({status:'active'})).status).toBe(400);
    expect(db.curricula.find(c=>c.id===draftId)?.status).toBe('draft');
  });
  it('permits opposite edges in independent tracks without inventing a cross-track cycle',async()=>{
    const f=fixture();
    f.add('publish-a',f.a.id,null);f.add('publish-b',f.b.id,null);
    f.rule('track-a-edge',f.a.id,f.b.id,f.tracks[0]);
    f.rule('track-b-edge',f.b.id,f.a.id,f.tracks[1]);
    expect((await put({status:'active'})).status).toBe(200);
  });
  it('rejects an inactive track even if all its courses are active',async()=>{
    const f=fixture();
    f.add('publish-a',f.a.id,f.tracks[0]);
    db.tracks.find(track=>track.id===f.tracks[0])!.active=false;
    expect((await put({status:'active'})).status).toBe(400);
  });
});

describe('Published curriculum identity and deletion protection',()=>{
  const remove=()=>request(app).delete('/api/curriculum/'+draftId).set('Authorization',auth);
  function fixture(){
    attach();
    const link=db.curriculumCourses.find(row=>row.id===linkId)!;
    db.academicRules.push({id:'synthetic-deletion-rule',curriculumId:draftId,targetCourseId:link.courseId,
      relationshipType:'COREQUISITE',expression:{type:'COURSE',courseId:link.courseId}});
    return db.curricula.find(c=>c.id===draftId)!;
  }
  it.each(['active','archived'] as const)('preserves %s identity and rejects permanent deletion',async(status)=>{
    const chart=fixture();chart.status=status;
    const before=structuredClone(db.data);
    for(const payload of [{status:'draft'},{version:'other-version'},{majorId:'other-major'},{entryYearId:'other-year'}]){
      expect((await put(payload)).status).toBe(409);
    }
    expect((await remove()).status).toBe(409);
    expect(db.data).toEqual(before);
  });
  it('allows archiving a published chart without deleting its records',async()=>{
    const chart=fixture();chart.status='active';
    // This historical archival case deliberately has no enrolled cohort.
    db.data.studentProfiles=db.studentProfiles.filter(p=>p.curriculumId!==chart.id&&!(p.universityId===chart.universityId&&p.campusId===chart.campusId&&p.degreeLevelId===chart.degreeLevelId&&p.majorId===chart.majorId&&p.entryYearId===chart.entryYearId));
    db.data.demandSurveys=db.demandSurveys.filter(s=>s.curriculumId!==chart.id&&!(s.universityId===chart.universityId&&s.campusId===chart.campusId&&s.degreeLevelId===chart.degreeLevelId&&s.majorId===chart.majorId&&s.entryYearIds.includes(chart.entryYearId)));
    expect((await put({status:'archived'})).status).toBe(200);
    expect(db.curricula.find(c=>c.id===draftId)?.status).toBe('archived');
    expect(db.curriculumCourses.some(c=>c.id===linkId)).toBe(true);
    expect(db.academicRules.some(r=>r.id==='synthetic-deletion-rule')).toBe(true);
    expect((await remove()).status).toBe(409);
  });
  it('restores a draft and its dependent records on a failed delete write',async()=>{
    fixture();
    const before=structuredClone(db.data);
    vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic private disk path');});
    const result=await remove();
    expect(result.status).toBe(503);
    expect(JSON.stringify(result.body)).not.toContain('synthetic private disk path');
    expect(db.data).toEqual(before);
  });
  it('deletes only the selected unused draft and its dependent records',async()=>{
    fixture();
    const other=structuredClone(db.curricula.find(c=>c.id===sourceId));
    expect((await remove()).status).toBe(200);
    expect(db.curricula.some(c=>c.id===draftId)).toBe(false);
    expect(db.curriculumCourses.some(c=>c.curriculumId===draftId)).toBe(false);
    expect(db.academicRules.some(r=>r.curriculumId===draftId)).toBe(false);
    expect(db.curricula.find(c=>c.id===sourceId)).toEqual(other);
  });
});

describe('Guarded curriculum replacement',()=>{
  function fixture(){
    attach();
    const source=db.curricula.find(c=>c.id===sourceId)!;
    const scope={universityId:source.universityId,campusId:source.campusId,
      degreeLevelId:source.degreeLevelId,majorId:source.majorId,entryYearId:source.entryYearId};
    const matches=(p:typeof scope)=>Object.entries(scope).every(([key,value])=>p[key as keyof typeof scope]===value);
    db.data.studentProfiles=db.studentProfiles.filter(p=>!matches(p));
    db.data.demandSurveys=db.demandSurveys.filter(s=>s.curriculumId!==sourceId&&s.curriculumId!==draftId&&
      !(s.universityId===scope.universityId&&s.campusId===scope.campusId&&s.degreeLevelId===scope.degreeLevelId&&
        s.majorId===scope.majorId&&s.entryYearIds.includes(scope.entryYearId)));
    return scope;
  }
  const replace=()=>put({status:'active',replaceActiveId:sourceId});
  it('archives the expected active chart and publishes the draft in one write, retaining source records',async()=>{
    fixture();
    const links=structuredClone(db.curriculumCourses),rules=structuredClone(db.academicRules);
    const save=vi.spyOn(db,'save');
    expect((await replace()).status).toBe(200);
    expect(save).toHaveBeenCalledTimes(1);
    expect(db.curricula.find(c=>c.id===sourceId)?.status).toBe('archived');
    expect(db.curricula.find(c=>c.id===draftId)?.status).toBe('active');
    expect(db.curriculumCourses).toEqual(links);
    expect(db.academicRules).toEqual(rules);
    expect(db.auditLogs.at(-1)).toMatchObject({action:'CURRICULUM_REPLACED',entityId:draftId});
  });
  it('rejects stale source IDs, invalid replacement mode and implicit replacement',async()=>{
    fixture();
    expect((await put({status:'active',replaceActiveId:'stale-source'})).status).toBe(409);
    expect((await put({status:'draft',replaceActiveId:sourceId})).status).toBe(400);
    expect((await put({status:'active',replaceActiveId:sourceId,version:'changed'})).status).toBe(400);
    expect((await put({status:'active'})).status).toBe(409);
    expect(db.curricula.find(c=>c.id===sourceId)?.status).toBe('active');
  });
  it('blocks replacement for a cohort with student records',async()=>{
    const scope=fixture();
    db.studentProfiles.push({...scope,userId:'synthetic-replacement-student',isTrackSelected:false,
      desiredTrackIds:[],updatedAt:new Date().toISOString()});
    const before=structuredClone(db.data);
    expect((await replace()).status).toBe(409);
    expect(db.data).toEqual(before);
  });
  it('requires explicit retention and keeps current and historical pins unchanged after replacement',async()=>{
    const scope=fixture();
    const old=db.curricula.find(c=>c.id===sourceId)!;
    const history={...old,id:'synthetic-older-version',version:'older',status:'archived' as const};
    db.curricula.push(history);
    const profile={...scope,userId:'synthetic-pinned-replacement',curriculumId:sourceId,
      isTrackSelected:false,desiredTrackIds:[],updatedAt:new Date().toISOString()};
    db.studentProfiles.push(profile,{...profile,userId:'synthetic-historical-pin',curriculumId:history.id});
    const before=structuredClone(db.studentProfiles);
    expect((await replace()).status).toBe(409);
    expect((await put({status:'active',replaceActiveId:sourceId,retainExistingPins:true})).status).toBe(200);
    expect(db.studentProfiles).toEqual(before);
    expect(db.curricula.find(c=>c.id===sourceId)?.status).toBe('archived');
    expect(db.curricula.find(c=>c.id===draftId)?.status).toBe('active');
    expect(db.auditLogs.at(-1)).toMatchObject({action:'CURRICULUM_REPLACED'});
  });
  it('rejects missing, draft, foreign and duplicate pins despite explicit retention',async()=>{
    const scope=fixture();
    const profile={...scope,userId:'synthetic-invalid-replacement',curriculumId:sourceId,
      isTrackSelected:false,desiredTrackIds:[],updatedAt:new Date().toISOString()};
    const apply=()=>put({status:'active',replaceActiveId:sourceId,retainExistingPins:true});
    for(const pin of [undefined,'missing-version',draftId]){
      db.data.studentProfiles=[{...profile,curriculumId:pin}];
      expect((await apply()).status).toBe(409);
    }
    db.data.studentProfiles=[{...profile,campusId:'foreign-campus'}];
    expect((await apply()).status).toBe(409);
    db.data.studentProfiles=[profile,{...profile}];
    expect((await apply()).status).toBe(409);
    expect(db.curricula.find(c=>c.id===sourceId)?.status).toBe('active');
  });
  it('blocks standalone archival for occupied cohorts even when all profiles are pinned',async()=>{
    const scope=fixture();
    const archive=()=>request(app).put('/api/curriculum/'+sourceId).set('Authorization',auth).send({status:'archived'});
    const profile={...scope,userId:'synthetic-archive-guard',isTrackSelected:false,desiredTrackIds:[],updatedAt:new Date().toISOString()};
    db.studentProfiles.push(profile);
    expect((await archive()).status).toBe(409);
    Object.assign(profile,{curriculumId:sourceId});
    expect((await archive()).status).toBe(409);
    expect(db.curricula.find(c=>c.id===sourceId)?.status).toBe('active');
  });
  it('rejects retention flags outside the explicit replacement operation',async()=>{
    fixture();
    expect((await put({status:'active',retainExistingPins:true})).status).toBe(400);
    expect((await put({status:'active',replaceActiveId:sourceId,retainExistingPins:'true'})).status).toBe(400);
  });
  it('blocks an open legacy survey scoped to the cohort even without a curriculum ID',async()=>{
    const scope=fixture();
    db.demandSurveys.push({id:'synthetic-replacement-survey',title:'Synthetic',description:'',
      targetTermId:'synthetic-term',universityId:scope.universityId,campusId:scope.campusId,
      degreeLevelId:scope.degreeLevelId,majorId:scope.majorId,entryYearIds:[scope.entryYearId],trackIds:[],
      courseIds:[],recommendedMinimumByCourse:{},status:'OPEN',createdBy:'synthetic-publisher',
      createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
    expect((await replace()).status).toBe(409);
    expect((await put({status:'active',replaceActiveId:sourceId,retainExistingPins:true})).status).toBe(409);
    expect((await request(app).put('/api/curriculum/'+sourceId).set('Authorization',auth).send({status:'archived'})).status).toBe(409);
    expect(db.curricula.find(c=>c.id===sourceId)?.status).toBe('active');
  });
  it('restores both versions and the audit log on a failed write',async()=>{
    fixture();
    const before=structuredClone(db.data);
    vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic replacement failure');});
    const result=await replace();
    expect(result.status).toBe(503);
    expect(JSON.stringify(result.body)).not.toContain('synthetic replacement failure');
    expect(db.data).toEqual(before);
  });
});

describe('Historical archived chart mutation guards',()=>{
  function fixture(){
    attach();
    const link=db.curriculumCourses.find(row=>row.id===linkId)!;
    const other=db.courses.find(course=>course.active&&course.id!==link.courseId)!;
    const ruleId='synthetic-archived-guard-rule';
    db.academicRules.push({id:ruleId,curriculumId:draftId,targetCourseId:link.courseId,
      relationshipType:'COREQUISITE',expression:{type:'COURSE',courseId:other.id}});
    return {link,ruleId,chart:db.curricula.find(row=>row.id===draftId)!};
  }
  it('rejects direct deletion of archived course assignments and rules',async()=>{
    const f=fixture();f.chart.status='archived';
    const before=structuredClone(db.data);
    const course=await request(app).delete('/api/curriculum/'+draftId+'/courses/'+f.link.courseId).set('Authorization',auth);
    const rule=await request(app).delete('/api/curriculum/rules/'+f.ruleId).set('Authorization',auth);
    expect(course.status).toBe(409);expect(rule.status).toBe(409);
    expect(db.data).toEqual(before);
  });
  it('restores a rule when deletion fails to persist',async()=>{
    const f=fixture();
    const before=structuredClone(db.academicRules);
    vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic rule deletion failure');});
    const result=await request(app).delete('/api/curriculum/rules/'+f.ruleId).set('Authorization',auth);
    expect(result.status).toBe(503);
    expect(db.academicRules).toEqual(before);
    expect(JSON.stringify(result.body)).not.toContain('synthetic rule deletion failure');
  });
});

describe('Scoped prerequisite creation',()=>{
  function fixture(){
    const chart=db.curricula.find(c=>c.id===draftId)!;
    const [a,b]=db.courses.filter(c=>c.active);
    const tracks=['synthetic-create-track-a','synthetic-create-track-b'];
    for(const id of tracks)db.tracks.push({id,majorId:chart.majorId,name:id,code:id,active:true});
    for(const course of [a,b])db.curriculumCourses.push({
      id:'create-scope-'+course.id,curriculumId:draftId,courseId:course.id,trackId:null,
      classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true,
    });
    const post=(source:string,target:string,trackId:string|null)=>request(app).post('/api/curriculum/rules')
      .set('Authorization',auth).send({curriculumId:draftId,trackId,targetCourseId:target,
        relationshipType:'PREREQUISITE',expression:{type:'COURSE',courseId:source}});
    return {a,b,tracks,post};
  }
  it('accepts opposite edges across independent tracks and rejects a common edge that makes a real cycle',async()=>{
    const f=fixture();
    expect((await f.post(f.a.id,f.b.id,f.tracks[0])).status).toBe(200);
    expect((await f.post(f.b.id,f.a.id,f.tracks[1])).status).toBe(200);
    const before=structuredClone(db.academicRules);
    expect((await f.post(f.a.id,f.b.id,null)).status).toBe(400);
    expect(db.academicRules).toEqual(before);
  });
  it('rejects a track edge that cycles with an inherited common edge',async()=>{
    const f=fixture();
    expect((await f.post(f.a.id,f.b.id,null)).status).toBe(200);
    expect((await f.post(f.b.id,f.a.id,f.tracks[0])).status).toBe(400);
  });
  it('rejects a partially malformed grouped expression even when one operand is valid',async()=>{
    const f=fixture();
    const result=await request(app).post('/api/curriculum/rules').set('Authorization',auth).send({
      curriculumId:draftId,targetCourseId:f.b.id,relationshipType:'COREQUISITE',
      expression:{type:'GROUP',operator:'AND',operands:[{type:'COURSE',courseId:f.a.id},{type:'COURSE'}]},
    });
    expect(result.status).toBe(400);
  });
});

describe('Reviewed legacy curriculum pinning',()=>{
  function fixture(){
    const chart=db.curricula.find(c=>c.id===sourceId)!;
    const profile={userId:'synthetic-legacy-pin-student',universityId:chart.universityId,campusId:chart.campusId,
      degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,entryYearId:chart.entryYearId,
      isTrackSelected:false,desiredTrackIds:[],updatedAt:new Date().toISOString()};
    db.data.studentProfiles=[profile,{...profile,userId:'synthetic-pinned-student',curriculumId:chart.id},
      {...profile,userId:'synthetic-unrelated-student',entryYearId:'other-entry'}];
    const endpoint='/api/curriculum/'+chart.id+'/pin-legacy-profiles';
    const call=(body:object,token=auth)=>request(app).post(endpoint).set('Authorization',token).send(body);
    return {chart,call};
  }
  it('previews without writes and pins only matching legacy profiles with a reviewed plan',async()=>{
    const f=fixture(),before=structuredClone(db.data);
    const preview=await f.call({mode:'preview'});
    expect(preview.status).toBe(200);
    expect(preview.headers['cache-control']).toBe('private, no-store');
    expect(preview.body.data).toMatchObject({pending:1,alreadyPinned:1,invalidPins:0});
    expect(JSON.stringify(preview.body)).not.toContain('synthetic-legacy-pin-student');
    expect(db.data).toEqual(before);
    const result=await f.call({mode:'apply',expectedPlan:preview.body.data.plan});
    expect(result.status).toBe(200);
    expect(result.body.data.pinned).toBe(1);
    expect(db.studentProfiles[0]).toEqual({...before.studentProfiles[0],curriculumId:f.chart.id});
    expect(db.studentProfiles.slice(1)).toEqual(before.studentProfiles.slice(1));
    expect(db.curricula).toEqual(before.curricula);
    expect(db.auditLogs.at(-1)).toMatchObject({action:'CURRICULUM_LEGACY_PROFILES_PINNED',entityId:f.chart.id});
    const second=await f.call({mode:'preview'});
    expect(second.body.data.pending).toBe(0);
    expect((await f.call({mode:'apply',expectedPlan:second.body.data.plan})).body.data.pinned).toBe(0);
  });
  it('rejects a stale plan and ambiguous active version',async()=>{
    const f=fixture();
    const preview=await f.call({mode:'preview'});
    db.studentProfiles.push({...db.studentProfiles[0],userId:'new-profile'});
    expect((await f.call({mode:'apply',expectedPlan:preview.body.data.plan})).status).toBe(409);
    db.curricula.push({...f.chart,id:'ambiguous-active',version:'ambiguous'});
    expect((await f.call({mode:'preview'})).status).toBe(409);
  });
  it('rejects invalid existing pins and duplicate profile records',async()=>{
    const f=fixture();
    db.studentProfiles[1].curriculumId='missing-version';
    db.studentProfiles.push({...db.studentProfiles[0]});
    const preview=await f.call({mode:'preview'});
    expect(preview.body.data).toMatchObject({invalidPins:1,duplicateProfiles:2});
    const before=structuredClone(db.data);
    expect((await f.call({mode:'apply',expectedPlan:preview.body.data.plan})).status).toBe(409);
    expect(db.data).toEqual(before);
  });
  it('rejects unauthorized access and preserves state on pre-commit failure',async()=>{
    const f=fixture();
    const student:User={id:'synthetic-pin-denied',mobile:'09910006988',name:'Synthetic student',roles:['student'],
      permissions:['curriculum.manage'],createdAt:new Date().toISOString()};
    db.users.push(student);
    expect((await f.call({mode:'preview'},'Bearer '+generateToken(student))).status).toBe(403);
    const preview=await f.call({mode:'preview'});
    const before=structuredClone(db.data);
    vi.spyOn(db,'commitCurriculumProfilePins').mockImplementationOnce(()=>{throw Error('synthetic disk failure');});
    const response=await f.call({mode:'apply',expectedPlan:preview.body.data.plan});
    expect(response.status).toBe(503);
    expect(JSON.stringify(response.body)).not.toContain('synthetic disk failure');
    expect(db.data).toEqual(before);
  });
});

describe('Draft-only curriculum content mutation',()=>{
  it.each(['active','archived'] as const)('rejects all four direct content mutations for %s charts',async status=>{
    attach();
    const chart=db.curricula.find(c=>c.id===draftId)!;
    chart.status=status;
    const course=db.curriculumCourses.find(row=>row.id===linkId)!.courseId;
    const other=db.courses.find(row=>row.active&&row.id!==course)!.id;
    const ruleId='synthetic-published-content-rule';
    db.academicRules.push({id:ruleId,curriculumId:draftId,targetCourseId:course,
      relationshipType:'COREQUISITE',expression:{type:'COURSE',courseId:other}});
    const before=structuredClone(db.data);
    const endpoint='/api/curriculum/'+draftId+'/courses';
    expect((await request(app).post(endpoint).set('Authorization',auth).send({courseId:other})).status).toBe(409);
    expect((await request(app).delete(endpoint+'/'+course).set('Authorization',auth)).status).toBe(409);
    expect((await request(app).post('/api/curriculum/rules').set('Authorization',auth).send({
      curriculumId:draftId,targetCourseId:course,relationshipType:'COREQUISITE',expression:{type:'COURSE',courseId:other},
    })).status).toBe(409);
    expect((await request(app).delete('/api/curriculum/rules/'+ruleId).set('Authorization',auth)).status).toBe(409);
    expect(db.data).toEqual(before);
  });
  it('retains the draft workflow and rolls back a failed assignment save',async()=>{
    const courseId=db.courses.find(row=>row.active)!.id;
    const endpoint='/api/curriculum/'+draftId+'/courses';
    const before=structuredClone(db.data);
    vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic private disk failure');});
    const failed=await request(app).post(endpoint).set('Authorization',auth).send({courseId});
    expect(failed.status).toBe(503);
    expect(db.data).toEqual(before);
    expect((await request(app).post(endpoint).set('Authorization',auth).send({courseId})).status).toBe(200);
    expect((await request(app).delete(endpoint+'/'+courseId).set('Authorization',auth)).status).toBe(200);
  });
});

describe('Curriculum visible replacement and historical references',()=>{
 const endpoint='/api/curriculum/'+draftId;
 const late=()=>vi.spyOn(db,'save').mockImplementationOnce(onReplaced=>{onReplaced?.();throw Error('synthetic private disk failure');});
 it('rolls back a newly created chart before replacement and retains a visible uncertain creation',async()=>{
  const draft=db.curricula.find(c=>c.id===draftId)!;
  const body={universityId:draft.universityId,campusId:draft.campusId,degreeLevelId:draft.degreeLevelId,majorId:draft.majorId,entryYearId:draft.entryYearId,version:'synthetic-durable-v1',name:'Synthetic durable draft',status:'draft'};
  const create=()=>request(app).post('/api/curriculum').set('Authorization',auth).send(body);
  const before=structuredClone(db.curricula);
  vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic private disk failure');});
  expect((await create()).status).toBe(503);expect(db.curricula).toEqual(before);
  late();const response=await create();expect(response.status).toBe(503);expect(JSON.stringify(response.body)).not.toContain('synthetic private disk failure');
  expect(db.curricula.filter(c=>c.version===body.version)).toHaveLength(1);
  expect((await create()).status).toBe(409);
 });
 it('does not restore a visibly removed assignment or duplicate a visible attachment',async()=>{
  const courseId=db.courses.find(c=>c.active)!.id;
  const add=()=>request(app).post(endpoint+'/courses').set('Authorization',auth).send({courseId});
  const remove=()=>request(app).delete(endpoint+'/courses/'+courseId).set('Authorization',auth);
  late();expect((await add()).status).toBe(503);
  expect(db.curriculumCourses.filter(c=>c.curriculumId===draftId&&c.courseId===courseId)).toHaveLength(1);
  expect((await add()).status).toBe(400);
  late();expect((await remove()).status).toBe(503);
  expect(db.curriculumCourses.some(c=>c.curriculumId===draftId&&c.courseId===courseId)).toBe(false);
  expect((await remove()).status).toBe(404);
 });
 it('rejects malformed track values before assigning a common course',async()=>{
  const courseId=db.courses.find(c=>c.active)!.id,before=structuredClone(db.curriculumCourses);
  for(const trackId of [false,0,[],{}]){
   expect((await request(app).post(endpoint+'/courses').set('Authorization',auth).send({courseId,trackId})).status).toBe(400);
   expect(db.curriculumCourses).toEqual(before);
  }
 });
 it('protects a chart referenced by a legacy pinned profile even if the draft is inconsistent',async()=>{
  const chart=db.curricula.find(c=>c.id===draftId)!;
  db.studentProfiles.push({userId:'synthetic-draft-pin',universityId:chart.universityId,campusId:chart.campusId,degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,entryYearId:chart.entryYearId,curriculumId:chart.id,isTrackSelected:false,desiredTrackIds:[],updatedAt:new Date().toISOString()});
  const before=structuredClone(db.data);
  expect((await request(app).delete(endpoint).set('Authorization',auth)).status).toBe(409);expect(db.data).toEqual(before);
 });
});
