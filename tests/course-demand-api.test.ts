import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { db } from '../server/db/database';
import { demandRouter } from '../server/routes/demand';
import { generateToken } from '../server/middleware/auth';
import type { User, StudentAcademicProfile } from '../src/types';

const app=express();app.use(express.json());app.use('/api/demand',demandRouter);
const userIds=['test-demand-manager','test-demand-student','test-demand-outsider'];
let auth:{manager:string;student:string;outsider:string};
let curriculumId='',termId='',courseId='';
const createdSurveyIds:string[]=[];
const campusKey='test-demand-campus';

beforeAll(async()=>{
  await db.init(true);
  const curriculum=db.curricula.find(c=>db.curriculumCourses.some(cc=>cc.curriculumId===c.id && cc.active!==false &&
    db.courses.some(course=>course.id===cc.courseId&&course.active)));
  if(!curriculum||!db.academicTerms.length)throw Error('Synthetic curriculum/course fixtures required');
  curriculumId=curriculum.id;termId=db.academicTerms[0].id;
  courseId=db.curriculumCourses.find(cc=>cc.curriculumId===curriculum.id&&db.courses.some(c=>c.id===cc.courseId&&c.active))!.courseId;
  db.data.universities=db.universities.filter(x=>x.id!=='test-demand-univ');
  db.universities.push({id:'test-demand-univ',name:'آزمایشی',code:'DM',active:true});
  db.data.campuses=db.campuses.filter(x=>x.id!==campusKey);
  db.campuses.push({id:campusKey,universityId:'test-demand-univ',type:'INDEPENDENT_UNIT',name:'واحد آزمایشی',code:'DM',active:true});
  db.data.curricula=db.curricula.filter(x=>x.id!=='test-demand-curriculum');
  db.curricula.push({...curriculum,id:'test-demand-curriculum',universityId:'test-demand-univ',campusId:campusKey});
  db.data.curriculumCourses=db.curriculumCourses.filter(x=>x.curriculumId!=='test-demand-curriculum');
  db.curriculumCourses.push({
    id:'test-demand-cc',curriculumId:'test-demand-curriculum',courseId,
    classification:'MAJOR_REQUIRED',suggestedSemester:3,active:true,
  });
  const admin:User={id:userIds[0],name:'مدیر آزمایش',mobile:'09120000101',roles:['admin'],
    permissions:['demand.manage','demand.export'],
    demandScopes:[{campusId:campusKey,degreeLevelId:curriculum.degreeLevelId,majorId:curriculum.majorId}],
    createdAt:new Date().toISOString()};
  const student:User={id:userIds[1],name:'دانشجوی آزمایش',mobile:'09120000102',
    roles:['student'],createdAt:new Date().toISOString()};
  const outsider:User={id:userIds[2],name:'مدیر غیرمرتبط',mobile:'09120000103',
    roles:['admin'],permissions:['admin.panel.access'],createdAt:new Date().toISOString()};
  db.data.users=db.users.filter(u=>!userIds.includes(u.id));
  db.users.push(admin,student,outsider);
  const profile:StudentAcademicProfile={
    userId:student.id,universityId:'test-demand-univ',campusId:campusKey,
    degreeLevelId:curriculum.degreeLevelId,majorId:curriculum.majorId,
    entryYearId:curriculum.entryYearId,isTrackSelected:false,desiredTrackIds:[],
    updatedAt:new Date().toISOString(),
  };
  db.data.studentProfiles=db.studentProfiles.filter(x=>x.userId!==student.id);
  db.studentProfiles.push(profile);
  auth={manager:'Bearer '+generateToken(admin),student:'Bearer '+generateToken(student),
    outsider:'Bearer '+generateToken(outsider)};
});
afterAll(()=>{
  const ids=new Set(createdSurveyIds);
  db.data.demandSurveys=db.demandSurveys.filter(s=>!ids.has(s.id));
  db.data.demandResponses=db.demandResponses.filter(r=>!ids.has(r.surveyId));
  db.data.users=db.users.filter(u=>!userIds.includes(u.id));
  db.data.studentProfiles=db.studentProfiles.filter(p=>p.userId!==userIds[1]);
  db.data.universities=db.universities.filter(x=>x.id!=='test-demand-univ');
  db.data.campuses=db.campuses.filter(x=>x.id!==campusKey);
  db.data.curricula=db.curricula.filter(x=>x.id!=='test-demand-curriculum');
  db.data.curriculumCourses=db.curriculumCourses.filter(x=>x.id!=='test-demand-cc');
  db.data.auditLogs=db.auditLogs.filter(x=>!ids.has(x.entityId));
  db.save();
});

describe('department course-demand workflow',()=>{
  let id='';
  it('creates a draft only with scoped demand.manage permission and valid chart courses',async()=>{
    const curr=db.curricula.find(c=>c.id==='test-demand-curriculum')!;
    const payload={
      title:'نیازسنجی نمونه برق',description:'مخصوص تست',targetTermId:termId,
      universityId:'test-demand-univ',campusId:campusKey,degreeLevelId:curr.degreeLevelId,
      majorId:curr.majorId,curriculumId:curr.id,entryYearIds:[curr.entryYearId],
      trackIds:[],courseIds:[courseId],recommendedMinimumByCourse:{[courseId]:2},
    };
    const outsider=await request(app).post('/api/demand/surveys').set('Authorization',auth.outsider).send(payload);
    expect(outsider.status).toBe(403);
    const badCourse=await request(app).post('/api/demand/surveys').set('Authorization',auth.manager)
      .send({...payload,courseIds:['not-in-chart']});
    expect(badCourse.status).toBe(400);
    const created=await request(app).post('/api/demand/surveys').set('Authorization',auth.manager).send(payload);
    expect(created.status).toBe(201);id=created.body.data.id;createdSurveyIds.push(id);
    expect(created.body.data.status).toBe('DRAFT');
  });
  it('does not silently select one catalog row when the same requested chart identity is ambiguous',async()=>{
    const chart=db.curricula.find(c=>c.id==='test-demand-curriculum')!;
    const duplicate={...chart,version:'duplicate-fixture',campusId:'unrelated-test-campus'};
    db.curricula.push(duplicate);
    const title='Ambiguous chart fixture';
    try{
      const result=await request(app).post('/api/demand/surveys').set('Authorization',auth.manager).send({
        title,targetTermId:termId,universityId:chart.universityId,campusId:chart.campusId,
        degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,curriculumId:chart.id,
        entryYearIds:[chart.entryYearId],courseIds:[courseId],trackIds:[],
      });
      if(result.status===201)createdSurveyIds.push(result.body.data.id);
      expect(result.status).toBe(400);
      expect(db.demandSurveys.some(row=>row.title===title)).toBe(false);
    }finally{db.data.curricula=db.curricula.filter(row=>row!==duplicate);}
  });
  it('preserves a draft when a course edit no longer resolves a unique chart',async()=>{
    const draft=db.demandSurveys.find(row=>row.id===id)!;
    const chart=db.curricula.find(c=>c.id===draft.curriculumId)!;
    const duplicate={...chart,version:'duplicate-edit-fixture',campusId:'unrelated-test-campus'};
    db.curricula.push(duplicate);
    const previous=structuredClone(draft);
    const before=db.auditLogs.length;
    try{
      const changed=await request(app).put('/api/demand/surveys/'+id+'/draft').set('Authorization',auth.manager)
        .send({title:'Unauthorized ambiguous edit',description:draft.description,questions:[],
          courseIds:[courseId],recommendedMinimumByCourse:{[courseId]:2}});
      expect(changed.status).toBe(409);
      expect(db.demandSurveys.find(row=>row.id===id)).toEqual(previous);
      expect(db.auditLogs).toHaveLength(before);
    }finally{
      Object.assign(draft,previous);
      db.data.curricula=db.curricula.filter(row=>row!==duplicate);
    }
  });
  it('rejects a scoped draft or publication when a track identity is ambiguous across majors',async()=>{
    const chart=db.curricula.find(c=>c.id==='test-demand-curriculum')!;
    const track={id:'test-demand-track-identity',majorId:chart.majorId,name:'Test track',code:'TT',active:true};
    const duplicate={...track,majorId:'other-major',active:false};
    const payload={title:'Unique track fixture',targetTermId:termId,universityId:chart.universityId,
      campusId:chart.campusId,degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,
      curriculumId:chart.id,entryYearIds:[chart.entryYearId],trackIds:[track.id],courseIds:[courseId]};
    db.tracks.push(track);
    const create=()=>request(app).post('/api/demand/surveys').set('Authorization',auth.manager).send(payload);
    try{
      const draft=await create();
      expect(draft.status).toBe(201);
      const draftId=draft.body.data.id;
      createdSurveyIds.push(draftId);
      db.tracks.push(duplicate);
      const count=[db.demandSurveys.length,db.auditLogs.length];
      const invalid=await create();
      if(invalid.status===201)createdSurveyIds.push(invalid.body.data.id);
      expect(invalid.status).toBe(400);
      const opened=await request(app).put(`/api/demand/surveys/${draftId}/status`)
        .set('Authorization',auth.manager).send({status:'OPEN'});
      expect(opened.status).toBe(409);
      expect(db.demandSurveys.find(row=>row.id===draftId)?.status).toBe('DRAFT');
      expect([db.demandSurveys.length,db.auditLogs.length]).toEqual(count);
    }finally{db.data.tracks=db.tracks.filter(row=>row!==track&&row!==duplicate);}
  });
  it('refuses ambiguous target terms without changing existing survey or audit history',async()=>{
    const draft=db.demandSurveys.find(row=>row.id===id)!;
    const term=db.academicTerms.find(row=>row.id===termId)!;
    const duplicate={...term,name:'Other catalog term',year:term.year+1,active:false};
    const repaired={...term,id:'test-demand-repaired-term'};
    const payload={title:'Ambiguous term fixture',targetTermId:termId,universityId:draft.universityId,
      campusId:draft.campusId,degreeLevelId:draft.degreeLevelId,majorId:draft.majorId,
      curriculumId:draft.curriculumId,entryYearIds:draft.entryYearIds,courseIds:[courseId]};
    const create=()=>request(app).post('/api/demand/surveys').set('Authorization',auth.manager).send(payload);
    const edit=(draftId:string,targetTermId:string)=>request(app).put(`/api/demand/surveys/${draftId}/draft`)
      .set('Authorization',auth.manager).send({title:'Synthetic term edit',description:'',questions:[],targetTermId});
    const status=(draftId:string,status:string)=>request(app).put(`/api/demand/surveys/${draftId}/status`)
      .set('Authorization',auth.manager).send({status});
    const created=await create();
    expect(created.status).toBe(201);
    const draftId=created.body.data.id;
    createdSurveyIds.push(draftId);
    db.academicTerms.push(duplicate,repaired);
    const before=[db.demandSurveys.length,db.auditLogs.length];
    const original=structuredClone(db.demandSurveys.find(row=>row.id===draftId));
    try{
      const invalid=await create();
      if(invalid.status===201)createdSurveyIds.push(invalid.body.data.id);
      expect(invalid.status).toBe(400);
      expect((await edit(draftId,termId)).status).toBe(400);
      expect((await status(draftId,'OPEN')).status).toBe(409);
      expect(db.demandSurveys.find(row=>row.id===draftId)).toEqual(original);
      expect([db.demandSurveys.length,db.auditLogs.length]).toEqual(before);
      const fixed=await edit(draftId,repaired.id);
      expect(fixed.status).toBe(200);
      expect(fixed.body.data.targetTermId).toBe(repaired.id);
      expect((await status(draftId,'OPEN')).status).toBe(200);
      db.academicTerms.push({...repaired});
      expect((await status(draftId,'CLOSED')).status).toBe(200);
      expect((await status(draftId,'OPEN')).status).toBe(409);
      expect((await status(draftId,'ARCHIVED')).status).toBe(200);
    }finally{
      db.data.academicTerms=db.academicTerms.filter(row=>row!==duplicate&&row.id!==repaired.id);
    }
  });
  it('validates independent multi-cohort choices atomically without persisting or publishing',async()=>{
    const draft=db.demandSurveys.find(row=>row.id===id)!;
    const chart=db.curricula.find(c=>c.id===draft.curriculumId)!;
    const year=db.entryYears.find(row=>row.active&&row.id!==chart.entryYearId)!;
    const second={...chart,id:'test-multi-preflight-chart',entryYearId:year.id};
    const assigned={...db.curriculumCourses.find(row=>row.curriculumId===chart.id&&row.courseId===courseId)!,id:'test-multi-preflight-assignment',curriculumId:second.id};
    db.curricula.push(second);db.curriculumCourses.push(assigned);
    const plan={universityId:chart.universityId,campusId:chart.campusId,degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,targetTermId:termId,
      cohorts:[{entryYearId:chart.entryYearId,curriculumId:chart.id,trackIds:[],courseIds:[courseId],recommendedMinimumByCourse:{[courseId]:2}},
      {entryYearId:year.id,curriculumId:second.id,trackIds:[],courseIds:[courseId],recommendedMinimumByCourse:{[courseId]:5}}]};
    const before=[db.demandSurveys.length,db.demandResponses.length,db.auditLogs.length];
    const run=(token:string,body:object)=>request(app).post('/api/demand/multi-cohort-preflight').set('Authorization',token).send(body);
    try{
      const result=await run(auth.manager,plan);expect(result.status).toBe(200);expect(result.body.data.uniqueCourseCount).toBe(1);
      expect(result.body.data.cohorts).toHaveLength(2);
      expect((await run(auth.student,plan)).status).toBe(403);
      expect((await run(auth.outsider,plan)).status).toBe(403);
      expect((await run(auth.manager,{...plan,cohorts:[plan.cohorts[0],{...plan.cohorts[1],courseIds:['outside-chart'] }]})).status).toBe(409);
      expect((await run(auth.manager,{...plan,cohorts:[plan.cohorts[0],plan.cohorts[0]]})).status).toBe(409);
      expect((await run(auth.manager,{...plan,targetTermId:'missing-term'})).status).toBe(409);
      expect([db.demandSurveys.length,db.demandResponses.length,db.auditLogs.length]).toEqual(before);
      const previous=db.data.demandMultiCohortDrafts;
      const draftPath='/api/demand/multi-cohort-drafts';
      const save=(token:string)=>request(app).post(draftPath).set('Authorization',token).send({...plan,title:'Synthetic saved multi-cohort plan'});
      const query={universityId:plan.universityId,campusId:plan.campusId,degreeLevelId:plan.degreeLevelId,majorId:plan.majorId,targetTermId:plan.targetTermId};
      const list=(token:string)=>request(app).get(draftPath).query(query).set('Authorization',token);
      try{
        expect((await save(auth.student)).status).toBe(403);
        expect((await list(auth.outsider)).status).toBe(403);
        const saved=await save(auth.manager);expect(saved.status).toBe(201);
        expect(saved.body.data.cohorts).toEqual(plan.cohorts);
        expect((await list(auth.manager)).body.data).toContainEqual(saved.body.data);
        expect((await list(auth.student)).status).toBe(403);
        expect(db.demandSurveys.some(s=>s.id===saved.body.data.id)).toBe(false);
        const savedRows=structuredClone(db.data.demandMultiCohortDrafts);
        const savedAuditCount=db.auditLogs.length;
        const write=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw new Error('test-only write failure');});
        try{expect((await save(auth.manager)).status).toBe(503);expect(db.data.demandMultiCohortDrafts).toEqual(savedRows);expect(db.auditLogs).toHaveLength(savedAuditCount);}
        finally{write.mockRestore();}
        const editPath=draftPath+'/'+saved.body.data.id;
        const revised={...plan,title:'Synthetic revised plan',expectedRevision:1};
        const edit=(token:string,body:object)=>request(app).put(editPath).set('Authorization',token).send(body);
        expect((await edit(auth.student,revised)).status).toBe(403);
        expect((await edit(auth.outsider,revised)).status).toBe(403);
        expect((await edit(auth.manager,{...revised,targetTermId:'other-term'})).status).toBe(403);
        const update=await edit(auth.manager,revised);
        expect(update.status).toBe(200);
        expect(update.body.data).toMatchObject({id:saved.body.data.id,title:revised.title,revision:2,createdAt:saved.body.data.createdAt});
        expect((await edit(auth.manager,revised)).status).toBe(409);
        const editedRows=structuredClone(db.data.demandMultiCohortDrafts),editedAudits=db.auditLogs.length;
        const failedUpdate=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw new Error('test-only update failure');});
        try{expect((await edit(auth.manager,{...revised,expectedRevision:2})).status).toBe(503);expect(db.data.demandMultiCohortDrafts).toEqual(editedRows);expect(db.auditLogs).toHaveLength(editedAudits);}
        finally{failedUpdate.mockRestore();}
        expect((await list(auth.manager)).body.data).toContainEqual(update.body.data);

        const createGroupPath=draftPath+'/'+saved.body.data.id+'/create-group';
        const createGroup=(token:string,expectedRevision:number)=>request(app).post(createGroupPath).set('Authorization',token).send({expectedRevision});
        const surveyCountBeforeGroup=db.demandSurveys.length;
        const planBeforeGroup=structuredClone(db.data.demandMultiCohortDrafts!.find(d=>d.id===saved.body.data.id));
        const auditBeforeGroup=db.auditLogs.length;
        const failedCreate=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw new Error('test-only group write failure');});
        try{expect((await createGroup(auth.manager,2)).status).toBe(503);expect(db.demandSurveys).toHaveLength(surveyCountBeforeGroup);expect(db.data.demandMultiCohortDrafts!.find(d=>d.id===saved.body.data.id)).toEqual(planBeforeGroup);expect(db.auditLogs).toHaveLength(auditBeforeGroup);}
        finally{failedCreate.mockRestore();}
        expect((await createGroup(auth.student,2)).status).toBe(404);
        const createdGroup=await createGroup(auth.manager,2);
        expect(createdGroup.status).toBe(201);
        const groupId=createdGroup.body.data.id as string;createdSurveyIds.push(groupId);
        const children=createdGroup.body.data.surveys as {id:string;status:string;entryYearId:string}[];
        expect(children).toHaveLength(2);children.forEach(child=>createdSurveyIds.push(child.id));
        expect(children.every(child=>child.status==='DRAFT')).toBe(true);
        expect((await request(app).put('/api/demand/surveys/'+children[0].id+'/status').set('Authorization',auth.manager).send({status:'OPEN'})).status).toBe(409);
        expect((await request(app).put('/api/demand/surveys/'+children[0].id+'/draft').set('Authorization',auth.manager).send({title:'Independent bypass',description:'',questions:[]})).status).toBe(409);
        expect(db.demandSurveys.filter(s=>s.multiCohortGroupId===groupId).every(s=>s.status==='DRAFT')).toBe(true);
        expect(db.demandSurveys.filter(s=>s.multiCohortGroupId===groupId)).toHaveLength(2);
        expect((await request(app).get('/api/demand/multi-cohort-groups/'+groupId).set('Authorization',auth.student)).status).toBe(403);
        const groupGet=await request(app).get('/api/demand/multi-cohort-groups/'+groupId).set('Authorization',auth.manager);
        expect(groupGet.status).toBe(200);expect(groupGet.body.data.status).toBe('DRAFT');
        const secondStatus=second.status;second.status='draft';
        try{
          const rejected=await request(app).put('/api/demand/multi-cohort-groups/'+groupId+'/status').set('Authorization',auth.manager).send({status:'OPEN'});
          expect(rejected.status).toBe(409);
          expect(db.demandSurveys.filter(s=>s.multiCohortGroupId===groupId).every(s=>s.status==='DRAFT')).toBe(true);
        }finally{second.status=secondStatus;}
        const opened=await request(app).put('/api/demand/multi-cohort-groups/'+groupId+'/status').set('Authorization',auth.manager).send({status:'OPEN'});
        expect(opened.status).toBe(200);expect(opened.body.data.status).toBe('OPEN');
        const studentRows=(await request(app).get('/api/demand/surveys?view=student').set('Authorization',auth.student)).body.data as any[];
        const groupStudentRows=studentRows.filter(s=>s.title.startsWith(revised.title));
        expect(groupStudentRows).toHaveLength(1);
        expect(groupStudentRows[0].entryYearIds).toEqual([chart.entryYearId]);
        expect(groupStudentRows[0]).not.toHaveProperty('multiCohortGroupId');
        const response=await request(app).put('/api/demand/surveys/'+groupStudentRows[0].id+'/response').set('Authorization',auth.student)
          .send({studentNumber:'1403123456',anticipatedGraduation:'UNKNOWN',courseIds:[courseId]});
        expect(response.status).toBe(200);
        expect(response.body.data.snapshot.curriculumId).toBe(chart.id);
        const groupRoster=await request(app).post('/api/demand/multi-cohort-groups/'+groupId+'/participants').set('Authorization',auth.manager).send({page:1});
        expect(groupRoster.status).toBe(200);expect(groupRoster.body.data.groupId).toBe(groupId);
        expect(groupRoster.body.data.total).toBe(1);expect(groupRoster.body.data.rows[0].studentNumber).toBe('1403123456');
        expect(groupRoster.body.data.cohortIds.map((x:any)=>x.id)).toEqual(expect.arrayContaining([chart.entryYearId,year.id]));
        expect(groupRoster.body.data.rows[0].courses.map((c:any)=>c.id)).toEqual([courseId]);
        const emptyCohort=await request(app).post('/api/demand/multi-cohort-groups/'+groupId+'/participants').set('Authorization',auth.manager).send({page:1,cohort:year.id});
        expect(emptyCohort.status).toBe(200);expect(emptyCohort.body.data.total).toBe(0);
        expect((await request(app).post('/api/demand/multi-cohort-groups/'+groupId+'/participants').set('Authorization',auth.student).send({page:1})).status).toBe(403);
        const groupExport=await request(app).post('/api/demand/multi-cohort-groups/'+groupId+'/participants/export').set('Authorization',auth.manager).send({page:1});
        expect(groupExport.status).toBe(200);expect(groupExport.body.data.rows).toHaveLength(1);
        const rosterPath='/api/demand/multi-cohort-groups/'+groupId+'/participants';
        const withCourses=await request(app).post(rosterPath).set('Authorization',auth.manager).send({responseState:'with-courses'});
        expect(withCourses.status).toBe(200);expect(withCourses.body.data.total).toBe(1);
        const noCourses=await request(app).post(rosterPath).set('Authorization',auth.manager).send({responseState:'without-courses'});
        expect(noCourses.status).toBe(200);expect(noCourses.body.data.total).toBe(0);
        const emptySubmission=await request(app).put('/api/demand/surveys/'+groupStudentRows[0].id+'/response').set('Authorization',auth.student)
          .send({studentNumber:'1403123456',anticipatedGraduation:'UNKNOWN',courseIds:[]});
        expect(emptySubmission.status).toBe(200);
        const emptyExport=await request(app).post(rosterPath+'/export').set('Authorization',auth.manager).send({responseState:'without-courses'});
        expect(emptyExport.status).toBe(200);expect(emptyExport.body.data.total).toBe(1);
        expect(emptyExport.body.data.rows[0].courses).toEqual([]);
        expect((await request(app).post(rosterPath).set('Authorization',auth.manager).send({responseState:'not-submitted'})).status).toBe(400);
        expect((await request(app).post(rosterPath+'/export').set('Authorization',auth.student).send({responseState:'without-courses'})).status).toBe(403);
        // Existing bearer tokens must not retain revoked permissions or academic scope.
        const groupManager=db.users.find(u=>u.id===userIds[0])!;
        const groupPermissions=groupManager.permissions,groupScopes=groupManager.demandScopes;
        const groupAuditCount=db.auditLogs.length;
        const privateRequests=[
          {path:rosterPath,body:{page:1,includeAnswers:true}},
          {path:rosterPath+'/export',body:{responseState:'without-courses'}},
        ];
        const denyGroup=async()=>{
          for(const probe of privateRequests){
            const denied=await request(app).post(probe.path).set('Authorization',auth.manager).send(probe.body);
            expect(denied.status).toBe(403);
            expect(denied.body.data).toBeUndefined();
            expect(denied.text).not.toContain('1403123456');
          }
          expect(db.auditLogs).toHaveLength(groupAuditCount);
        };
        try{
          groupManager.permissions=['demand.manage'];
          await denyGroup();
          groupManager.permissions=['demand.export'];
          await denyGroup();
          groupManager.permissions=groupPermissions;
          const originalScope=groupScopes![0];
          for(const dimension of ['campusId','degreeLevelId','majorId'] as const){
            groupManager.demandScopes=[{...originalScope,[dimension]:'unrelated-test-scope'}];
            await denyGroup();
          }
        }finally{groupManager.permissions=groupPermissions;groupManager.demandScopes=groupScopes;}
        for(const probe of privateRequests){
          const saveFailure=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw new Error('test-only group audit failure');});
          try{
            const unavailable=await request(app).post(probe.path).set('Authorization',auth.manager).send(probe.body);
            expect(unavailable.status).toBe(503);
            expect(unavailable.body.data).toBeUndefined();
            expect(unavailable.text).not.toContain('1403123456');
            expect(db.auditLogs).toHaveLength(groupAuditCount);
          }finally{saveFailure.mockRestore();}
        }
        const forged=await request(app).post('/api/demand/multi-cohort-groups/nonexistent-test-group/participants')
          .set('Authorization',auth.manager).send({includeAnswers:true});
        expect(forged.status).toBe(404);expect(forged.body.data).toBeUndefined();
        expect(db.auditLogs).toHaveLength(groupAuditCount);
        const restoredGroupAccess=await request(app).post(rosterPath+'/export').set('Authorization',auth.manager).send({responseState:'without-courses'});
        expect(restoredGroupAccess.status).toBe(200);
        expect(restoredGroupAccess.body.data.rows).toHaveLength(1);
        expect(restoredGroupAccess.headers['cache-control']).toBe('private, no-store');
        expect(db.auditLogs).toHaveLength(groupAuditCount+1);


        expect((await createGroup(auth.manager,3)).status).toBe(409);
        const closed=await request(app).put('/api/demand/multi-cohort-groups/'+groupId+'/status').set('Authorization',auth.manager).send({status:'CLOSED'});
        expect(closed.status).toBe(200);expect(closed.body.data.status).toBe('CLOSED');
      }finally{db.data.demandMultiCohortDrafts=previous;db.auditLogs.splice(before[2]);}
    }finally{db.data.curricula=db.curricula.filter(row=>row!==second);db.data.curriculumCourses=db.curriculumCourses.filter(row=>row!==assigned);}
  });
  it('previews each authorized active cohort without publishing or returning student records',async()=>{
    const draft=db.demandSurveys.find(row=>row.id===id)!;
    const chart=db.curricula.find(c=>c.id===draft.curriculumId)!;
    const year=db.entryYears.find(row=>row.active&&row.id!==chart.entryYearId)!;
    const second={...chart,id:'test-demand-second-preview-chart',entryYearId:year.id};
    const {id:catalogId,code,name}=db.courses.find(row=>row.id===courseId)!;
    db.curricula.push(second);
    const before=[db.demandSurveys.length,db.demandResponses.length,db.auditLogs.length];
    const query={universityId:chart.universityId,campusId:chart.campusId,degreeLevelId:chart.degreeLevelId,majorId:chart.majorId};
    try{
      const get=(token:string)=>request(app).get('/api/demand/audience-preview').query(query).set('Authorization',token);
      const response=await get(auth.manager);
      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('private, no-store');
      expect(response.body.data).toEqual({cohorts:expect.arrayContaining([
        expect.objectContaining({entryYearId:chart.entryYearId,chartId:chart.id,status:'ready',courseCount:1,courses:[{id:catalogId,code,name,trackIds:[]}]}),
        expect.objectContaining({entryYearId:year.id,chartId:second.id,status:'no-courses',courseCount:0,courses:[]}),
      ])});
      expect(response.text).not.toContain('studentNumber');
      expect((await get(auth.student)).status).toBe(403);
      expect((await get(auth.outsider)).status).toBe(403);
      expect([db.demandSurveys.length,db.demandResponses.length,db.auditLogs.length]).toEqual(before);
    }finally{db.data.curricula=db.curricula.filter(row=>row!==second);}
  });
  it('compares demand-window instants rather than fractional ISO spelling', async () => {
    const chart = db.curricula.find(c => c.id === 'test-demand-curriculum')!;
    const start = '2030-10-01T10:00:00Z';
    const end = '2030-10-01T10:00:00.500Z';
    const draft = {title:'Demand window fixture', description:'', questions:[]};
    const payload={...draft, targetTermId:termId, universityId:chart.universityId,
      campusId:chart.campusId, degreeLevelId:chart.degreeLevelId, majorId:chart.majorId,
      curriculumId:chart.id, entryYearIds:[chart.entryYearId], courseIds:[courseId]};
    const create=(startsAt:string,endsAt:string)=>request(app).post('/api/demand/surveys')
      .set('Authorization',auth.manager).send({...payload,startsAt,endsAt});
    for(const bounds of [[start,end,201],[end,start,400],[start,'2030-10-01T10:00:00.000Z',400]] as const) {
      const result = await create(bounds[0],bounds[1]);
      if(result.status===201)createdSurveyIds.push(result.body.data.id);
      expect(result.status).toBe(bounds[2]);
    }
    const created=await create('2030-10-01T09:00:00Z',end);
    expect(created.status).toBe(201);
    const draftId=created.body.data.id;
    createdSurveyIds.push(draftId);
    const patch=(patch:Record<string,string|null>)=>request(app).put(`/api/demand/surveys/${draftId}/draft`)
      .set('Authorization',auth.manager).send({...draft,...patch});
    const edited=await patch({startsAt:start});
    expect(edited.status).toBe(200);
    expect(edited.body.data).toMatchObject({startsAt:start,endsAt:end});
    expect((await patch({endsAt:'2030-10-01T10:00:00.000Z'})).status).toBe(400);
    expect(db.demandSurveys.find(s=>s.id===draftId)).toMatchObject({startsAt:start,endsAt:end});
    const cleared=await patch({startsAt:null});
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.startsAt).toBeUndefined();
    expect(cleared.body.data.endsAt).toBe(end);
  });
  it('rejects a cohort identifier that belongs to a different entry-year chart', async () => {
    const chart = db.curricula.find(c => c.id === 'test-demand-curriculum')!;
    const anotherYear = db.entryYears.find(y => y.id !== chart.entryYearId);
    if (!anotherYear) throw new Error('Secondary entry-year test fixture required');
    const requestBody = {
      title: 'نیازسنجی ورودی اشتباه', description: 'تست تفکیک قطعی ورودی',
      targetTermId: termId, universityId: 'test-demand-univ', campusId: campusKey,
      degreeLevelId: chart.degreeLevelId, majorId: chart.majorId,
      curriculumId: chart.id, entryYearIds: [anotherYear.id], trackIds: [],
      courseIds: [courseId], recommendedMinimumByCourse: { [courseId]: 2 },
    };
    const wrongYear = await request(app).post('/api/demand/surveys')
      .set('Authorization', auth.manager).send(requestBody);
    expect(wrongYear.status).toBe(400);
    const mixedYears = await request(app).post('/api/demand/surveys')
      .set('Authorization', auth.manager)
      .send({ ...requestBody, entryYearIds: [chart.entryYearId, anotherYear.id] });
    expect(mixedYears.status).toBe(400);
    expect(db.demandSurveys.filter(s => s.title === requestBody.title)).toHaveLength(0);
  });
  it('keeps drafts private and only accepts responses after manager opens survey',async()=>{
    const studentList=await request(app).get('/api/demand/surveys').set('Authorization',auth.student);
    expect(studentList.body.data.some((s:{id:string})=>s.id===id)).toBe(false);
    const forbidden=await request(app).put(`/api/demand/surveys/${id}/response`).set('Authorization',auth.student)
      .send({studentNumber:'1403123456',anticipatedGraduation:'YES',courseIds:[courseId]});
    expect(forbidden.status).toBe(409);
    const opened=await request(app).put(`/api/demand/surveys/${id}/status`).set('Authorization',auth.manager).send({status:'OPEN'});
    expect(opened.status).toBe(200);
    const list=await request(app).get('/api/demand/surveys').set('Authorization',auth.student);
    expect(list.body.data.find((s:{id:string})=>s.id===id)?.canRespond).toBe(true);
  });
  it('projects only student form fields while retaining full scoped management rows',async()=>{
    const list=async(token:string,suffix='')=>{
      const response=await request(app).get('/api/demand/surveys'+suffix).set('Authorization',token);
      expect(response.status).toBe(200);
      return response.body.data.find((row:{id:string})=>row.id===id);
    };
    const student=await list(auth.student);
    expect(student).toMatchObject({id,curriculumId:'test-demand-curriculum',courseIds:[courseId],canRespond:true});
    expect(student).not.toHaveProperty('createdBy');
    expect(student).not.toHaveProperty('recommendedMinimumByCourse');
    expect(student).not.toHaveProperty('createdAt');
    expect(student).not.toHaveProperty('updatedAt');
    const manager=await list(auth.manager);
    expect(manager).toMatchObject({createdBy:userIds[0],recommendedMinimumByCourse:{[courseId]:2}});
    expect(manager).toHaveProperty('createdAt');
    expect(manager).toHaveProperty('updatedAt');
    expect(await list(auth.manager,'?view=student')).toBeUndefined();
    expect(await list(auth.outsider)).toBeUndefined();
    const user=db.users.find(item=>item.id===userIds[1])!;
    const original={...user};
    try {
      Object.assign(user,{roles:['student','admin'],permissions:['demand.manage'],
        demandScopes:[{campusId:campusKey,degreeLevelId:manager.degreeLevelId,majorId:manager.majorId}]});
      expect(await list(auth.student)).toMatchObject({createdBy:userIds[0],canRespond:true});
      expect(await list(auth.student,'?view=student')).toEqual(student);
    } finally {user.roles=original.roles;user.permissions=original.permissions;user.demandScopes=original.demandScopes;}
  });
  it('does not expose an otherwise valid survey to students from a different entrance year', async () => {
    const profile = db.studentProfiles.find(p => p.userId === userIds[1])!;
    const originalYear = profile.entryYearId;
    const otherYear = db.entryYears.find(y => y.id !== originalYear);
    if (!otherYear) throw new Error('Secondary entry-year fixture required');
    try {
      profile.entryYearId = otherYear.id;
      const hidden = await request(app).get('/api/demand/surveys').set('Authorization', auth.student);
      expect(hidden.status).toBe(200);
      expect(hidden.body.data.some((s:{ id:string }) => s.id === id)).toBe(false);
      const crossCohort = await request(app).put(`/api/demand/surveys/${id}/response`)
        .set('Authorization', auth.student)
        .send({ studentNumber: '1402123456', anticipatedGraduation: 'UNKNOWN', courseIds:[courseId] });
      expect(crossCohort.status).toBe(404);
    } finally { profile.entryYearId = originalYear; }
  });
  it('replaces one response on repeat, rejects arbitrary course ID and keeps identity server-side',async()=>{
    const endpoint=`/api/demand/surveys/${id}/response`;
    const bad=await request(app).put(endpoint).set('Authorization',auth.student)
      .send({studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:['not-in-survey']});
    expect(bad.status).toBe(400);
    const first=await request(app).put(endpoint).set('Authorization',auth.student)
      .send({studentNumber:'1403123456',anticipatedGraduation:'YES',courseIds:[courseId]});
    expect(first.status).toBe(200);
    expect(first.body.data.snapshot.curriculumId).toBe('test-demand-curriculum');
    const second=await request(app).put(endpoint).set('Authorization',auth.student)
      .send({studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:[],userId:'forged-other'});
    expect(second.status).toBe(400);
    const validEdit=await request(app).put(endpoint).set('Authorization',auth.student)
      .send({studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:[courseId]});
    expect(validEdit.status).toBe(200);
    expect(validEdit.body.data.id).toBe(first.body.data.id);
    expect(db.demandResponses.filter(r=>r.surveyId===id&&r.userId===userIds[1])).toHaveLength(1);
    expect(db.studentProfiles.find(p=>p.userId===userIds[1])?.studentNumber).toBe('1403123456');
  });
  it('returns an owned former-cohort response as read-only even while the survey is open',async()=>{
    const profile=db.studentProfiles.find(p=>p.userId===userIds[1])!;
    const originalYear=profile.entryYearId;
    const another=db.entryYears.find(y=>y.id!==originalYear)!;
    try{
      profile.entryYearId=another.id;
      const list=await request(app).get('/api/demand/surveys').set('Authorization',auth.student);
      const historical=list.body.data.find((s:{id:string})=>s.id===id);
      expect(historical).toMatchObject({status:'OPEN',courseIds:[courseId],canRespond:false});
      expect(historical).not.toHaveProperty('createdBy');
      expect(historical).not.toHaveProperty('recommendedMinimumByCourse');
      const history=await request(app).get('/api/demand/surveys/'+id+'/response').set('Authorization',auth.student);
      expect(history.status).toBe(200);
      expect(history.body.data.userId).toBe(userIds[1]);
      const rejected=await request(app).put('/api/demand/surveys/'+id+'/response').set('Authorization',auth.student)
        .send({studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:[]});
      expect(rejected.status).toBe(404);
    }finally{profile.entryYearId=originalYear;}
  });
  it('makes an already-open chart-bound survey read-only if its binding becomes ambiguous',async()=>{
    const survey=db.demandSurveys.find(row=>row.id===id)!;
    const chart=db.curricula.find(row=>row.id===survey.curriculumId)!;
    const duplicate={...chart,campusId:'elsewhere-test-campus'};
    const year=db.entryYears.find(row=>row.id===chart.entryYearId)!;
    const duplicateYear={...year};
    const originalYears=survey.entryYearIds;
    const expected=structuredClone(db.demandResponses.find(row=>row.surveyId===id&&row.userId===userIds[1]));
    expect(expected).toBeDefined();
    const verifyReadOnly=async()=>{
      const list=await request(app).get('/api/demand/surveys').set('Authorization',auth.student);
      expect(list.body.data.find((row:{id:string})=>row.id===id)).toMatchObject({canRespond:false});
      const saved=await request(app).get('/api/demand/surveys/'+id+'/response').set('Authorization',auth.student);
      expect(saved.body.data).toEqual(expected);
      const rejected=await request(app).put('/api/demand/surveys/'+id+'/response').set('Authorization',auth.student)
        .send({studentNumber:'1403123456',anticipatedGraduation:'YES',courseIds:[]});
      expect(rejected.status).toBe(404);
      expect(db.demandResponses.find(row=>row.surveyId===id&&row.userId===userIds[1])).toEqual(expected);
    };
    try{
      db.curricula.push(duplicate);
      await verifyReadOnly();
      db.data.curricula=db.curricula.filter(row=>row!==duplicate);
      db.entryYears.push(duplicateYear);
      await verifyReadOnly();
      db.data.entryYears=db.entryYears.filter(row=>row!==duplicateYear);
      survey.entryYearIds=[...originalYears,'unbound-cohort'];
      await verifyReadOnly();
    }finally{
      db.data.curricula=db.curricula.filter(row=>row!==duplicate);
      db.data.entryYears=db.entryYears.filter(row=>row!==duplicateYear);
      survey.entryYearIds=originalYears;
      Object.assign(db.demandResponses.find(row=>row.surveyId===id&&row.userId===userIds[1])!,expected);
    }
  });
  it('restricts reports and identity-export even for unrelated administrators',async()=>{
    const denied=await request(app).get(`/api/demand/surveys/${id}/report`).set('Authorization',auth.student);
    expect(denied.status).toBe(403);
    const deniedAdmin=await request(app).get(`/api/demand/surveys/${id}/export.csv?format=json`).set('Authorization',auth.outsider);
    expect(deniedAdmin.status).toBe(403);
    const report=await request(app).get(`/api/demand/surveys/${id}/report`).set('Authorization',auth.manager);
    expect(report.body.data.participantCount).toBe(1);
    expect(report.body.data.byCourse[0].count).toBe(1);
    expect(report.body.data.dependency).toMatchObject({status:'ready',curriculumId:'test-demand-curriculum',trackId:null,
      rows:[{courseId,directDependents:0,downstreamCount:0,longestChain:0,downstreamIds:[]}]});
    expect((await request(app).get(`/api/demand/surveys/${id}/report`).set('Authorization',auth.outsider)).status).toBe(403);
    const csv=await request(app).get(`/api/demand/surveys/${id}/export.csv?format=json`).set('Authorization',auth.manager);
    expect(csv.status).toBe(200);
    expect(csv.body.data.csv).toContain('1403123456');
    expect(db.auditLogs.some(x=>x.entityId===id&&x.action==='DEMAND_PERSONAL_REPORT_EXPORTED')).toBe(true);
  });
  it('keeps a student with no course selection in the authorized manager export',async()=>{
    const endpoint=`/api/demand/surveys/${id}/response`;
    const submitted=await request(app).put(endpoint).set('Authorization',auth.student)
      .send({studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:[]});
    expect(submitted.status).toBe(200);
    const aggregate=await request(app).get(`/api/demand/surveys/${id}/report`).set('Authorization',auth.manager);
    expect(aggregate.status).toBe(200);
    expect(aggregate.body.data.participantCount).toBe(1);
    expect(aggregate.body.data.byCourse[0].count).toBe(0);
    const exported=await request(app).get(`/api/demand/surveys/${id}/export.csv?format=json`)
      .set('Authorization',auth.manager);
    expect(exported.status).toBe(200);
    expect(exported.body.data.csv).toContain('"بدون درس درخواستی",""');
    expect(exported.body.data.csv).toContain('1403123456');
    const restored=await request(app).put(endpoint).set('Authorization',auth.student)
      .send({studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:[courseId]});
    expect(restored.status).toBe(200);
  });
  it('serves a separately authorized and audited list using submission cohort and declared track',async()=>{
    const personal='/api/demand/surveys/'+id+'/participants';
    const manager=db.users.find(u=>u.id===userIds[0])!;
    const originalPermissions=manager.permissions;
    const saved=db.demandResponses.find(r=>r.surveyId===id&&r.userId===userIds[1])!;
    const year=saved.snapshot.entryYearId;
    const originalSnapshot=saved.snapshot;
    const originalAnswers=saved.answers;
    const survey=db.demandSurveys.find(x=>x.id===id)!;
    const originalYears=survey.entryYearIds;
    survey.entryYearIds=[year,'older-test-cohort'];
    const staged={...saved,id:'private-second-fixture',userId:'other-internal-fixture',studentNumber:'1402120000',
      courseIds:[],snapshot:{...saved.snapshot,studentName:'پاسخ آزمایشی دوم',entryYearId:'older-test-cohort',
        isTrackSelected:true,selectedTrackId:'declared-fixture'}};
    const inconsistent={...staged,id:'inconsistent-fixture',userId:'inconsistent-account',studentNumber:'1402120001',
      snapshot:{...staged.snapshot,campusId:'different-campus'}};
    db.demandResponses.push(staged,inconsistent);
    saved.snapshot={...saved.snapshot,isTrackSelected:false,selectedTrackId:'preference-not-declaration'};
    saved.answers={privateText:'never-return-this'};
    const count=()=>db.auditLogs.filter(x=>x.entityId===id&&x.action==='DEMAND_PERSONAL_REPORT_VIEWED').length;
    try{
      const before=count();
      expect((await request(app).get(personal).set('Authorization',auth.student)).status).toBe(403);
      expect((await request(app).get(personal).set('Authorization',auth.outsider)).status).toBe(403);
      manager.permissions=['demand.manage'];
      expect((await request(app).get(personal).set('Authorization',auth.manager)).status).toBe(403);
      expect(count()).toBe(before);
      manager.permissions=originalPermissions;
      const first=await request(app).get(personal).query({cohort:year,trackState:'undeclared'}).set('Authorization',auth.manager);
      expect(first.status).toBe(200);
      expect(first.headers['cache-control']).toBe('private, no-store');
      expect(first.body.data.total).toBe(1);
      expect(first.body.data.rows).toEqual([expect.objectContaining({studentName:saved.snapshot.studentName,
        studentNumber:saved.studentNumber,cohortId:year,declaredTrackId:null,courses:[expect.objectContaining({code:expect.any(String),name:expect.any(String)})]})]);
      expect(first.text).not.toContain('never-return-this');
      expect(first.text).not.toContain(userIds[1]);
      expect(first.text).not.toContain('preference-not-declaration');
      expect(count()).toBe(before+1);
      const filtered=await request(app).post(personal).set('Authorization',auth.manager).send({query:'۱۴۰۳۱۲۳۴۵۶',course:courseId});
      expect(filtered.status).toBe(200);expect(filtered.body.data.total).toBe(1);
      expect(filtered.body.data.groups[0].count).toBe(1);
      const exported=await request(app).post(personal+'/export').set('Authorization',auth.manager).send({course:courseId});
      expect(exported.status).toBe(200);expect(exported.body.data.rows).toHaveLength(1);
      expect((await request(app).post(personal+'/export').set('Authorization',auth.student).send({})).status).toBe(403);
      expect((await request(app).post(personal).set('Authorization',auth.manager).send({page:0})).status).toBe(400);
      const second=await request(app).get(personal).query({cohort:'older-test-cohort',track:'declared-fixture'}).set('Authorization',auth.manager);
      expect(second.status).toBe(200);
      expect(second.body.data.rows).toEqual([expect.objectContaining({studentNumber:'1402120000',declaredTrackId:'declared-fixture',courses:[]})]);
      const bad=await request(app).get(personal).query({page:'0'}).set('Authorization',auth.manager);
      expect(bad.status).toBe(400);
      expect(count()).toBe(before+3);
      const save=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw new Error('test-only write failure');});
      try{
        const unavailable=await request(app).get(personal).set('Authorization',auth.manager);
        expect(unavailable.status).toBe(503);
        expect(unavailable.body.data).toBeUndefined();
        expect(unavailable.text).not.toContain(saved.studentNumber);
        expect(count()).toBe(before+3);
      }finally{save.mockRestore();}

    }finally{
      manager.permissions=originalPermissions;
      saved.snapshot=originalSnapshot;
      saved.answers=originalAnswers;
      survey.entryYearIds=originalYears;
      db.data.demandResponses=db.demandResponses.filter(r=>r!==staged&&r!==inconsistent);
    }
  });
  it('aggregates only authorized published same-term surveys without exposing or double-counting accounts',async()=>{
    const anchor=db.demandSurveys.find(s=>s.id===id)!;
    const saved=db.demandResponses.find(r=>r.surveyId===id)!;
    const second={...anchor,id:'aggregate-second-fixture',status:'CLOSED' as const};
    const foreign={...second,id:'aggregate-foreign-fixture',campusId:'outside-scope'};
    const otherTerm={...second,id:'aggregate-other-term',targetTermId:'other-term'};
    const repeated={...saved,id:'aggregate-repeat',surveyId:second.id};
    db.demandSurveys.push(second,foreign,otherTerm);db.demandResponses.push(repeated);
    const endpoint='/api/demand/surveys/'+id+'/aggregate';
    try{
      const payload={surveyIds:[id,second.id]};
      const run=(token:string,body:object)=>request(app).post(endpoint).set('Authorization',token).send(body);
      const manager=db.users.find(u=>u.id===userIds[0])!,permissions=manager.permissions;
      manager.permissions=['demand.manage'];
      try{
        const result=await run(auth.manager,payload);
        expect(result.status).toBe(200);expect(result.headers['cache-control']).toBe('private, no-store');
        expect(result.body.data.participantCount).toBe(1);expect(result.body.data.submittedResponseCount).toBe(2);
        expect(result.text).not.toContain(saved.studentNumber);expect(result.text).not.toContain(saved.userId);
        for(const denied of [{surveyIds:[id,foreign.id]},{surveyIds:[id,otherTerm.id]},{surveyIds:[id,id]},{surveyIds:[id,'missing']}])expect((await run(auth.manager,denied)).status).toBe(403);
        expect((await run(auth.student,payload)).status).toBe(403);
        expect((await run(auth.outsider,payload)).status).toBe(403);
        const duplicateTerm={...db.academicTerms.find(t=>t.id===anchor.targetTermId)!};
        db.academicTerms.push(duplicateTerm);
        try{expect((await run(auth.manager,payload)).status).toBe(409);}
        finally{db.data.academicTerms=db.academicTerms.filter(t=>t!==duplicateTerm);}
      }finally{manager.permissions=permissions;}
    }finally{
      db.data.demandSurveys=db.demandSurveys.filter(s=>s!==second&&s!==foreign&&s!==otherTerm);
      db.data.demandResponses=db.demandResponses.filter(r=>r!==repeated);
    }
  });
  it('rejects editing once the manager closes the survey, without losing history',async()=>{
    const closed=await request(app).put(`/api/demand/surveys/${id}/status`).set('Authorization',auth.manager).send({status:'CLOSED'});
    expect(closed.status).toBe(200);
    const edit=await request(app).put(`/api/demand/surveys/${id}/response`).set('Authorization',auth.student)
      .send({studentNumber:'1403123456',anticipatedGraduation:'YES',courseIds:[courseId]});
    expect(edit.status).toBe(409);
    expect(db.demandResponses.find(r=>r.surveyId===id)?.anticipatedGraduation).toBe('NO');
    const history=await request(app).get('/api/demand/surveys').set('Authorization',auth.student);
    expect(history.status).toBe(200);
    expect(history.body.data.some((item:{id:string})=>item.id===id)).toBe(true);
    const own=await request(app).get(`/api/demand/surveys/${id}/response`)
      .set('Authorization',auth.student);
    expect(own.status).toBe(200);
    expect(own.body.data?.anticipatedGraduation).toBe('NO');
  });
});

it('keeps an owned legacy all-cohort response in its original cohort after a profile transfer',async()=>{
  const existing=db.demandSurveys.find(row=>createdSurveyIds.includes(row.id))!;
  const profile=db.studentProfiles.find(row=>row.userId===userIds[1])!;
  const originalYear=profile.entryYearId;
  const originalNumber=profile.studentNumber;
  const alternate=db.entryYears.find(row=>row.id!==originalYear&&row.active)!;
  const surveyId='synthetic-legacy-all-cohort-history';
  db.demandSurveys.push({...existing,id:surveyId,curriculumId:undefined,entryYearIds:[],trackIds:[],
    courseIds:[courseId],questions:[],status:'OPEN',startsAt:undefined,endsAt:undefined});
  const route='/api/demand/surveys/'+surveyId+'/response';
  const save=(courseIds:string[],studentNumber:string)=>request(app).put(route).set('Authorization',auth.student)
    .send({studentNumber,anticipatedGraduation:'NO',courseIds});
  try{
    const first=await save([courseId],'1403123001');
    expect(first.status).toBe(200);
    expect(first.body.data.snapshot).not.toHaveProperty('curriculumId');
    profile.entryYearId=alternate.id;
    const listed=await request(app).get('/api/demand/surveys').set('Authorization',auth.student);
    expect(listed.body.data.find((row:{id:string})=>row.id===surveyId)).toMatchObject({canRespond:false});
    expect((await save([],'1403123002')).status).toBe(409);
    const history=await request(app).get(route).set('Authorization',auth.student);
    expect(history.body.data).toEqual(first.body.data);
    expect(profile.studentNumber).toBe('1403123001');
    profile.entryYearId=originalYear;
    expect((await save([],'1403123001')).status).toBe(200);
    expect(db.demandResponses.filter(row=>row.surveyId===surveyId)).toHaveLength(1);
  }finally{
    profile.entryYearId=originalYear;profile.studentNumber=originalNumber;
    db.data.demandSurveys=db.demandSurveys.filter(row=>row.id!==surveyId);
    db.data.demandResponses=db.demandResponses.filter(row=>row.surveyId!==surveyId);
    db.save();
  }
});

describe('Demand isolation by exact curriculum version',()=>{
  const newChartId='synthetic-demand-revision-chart';
  const surveyIds=['synthetic-demand-version-old','synthetic-demand-version-new'];
  it('lists and accepts only surveys for the resolved version, preserving own history after a version change',async()=>{
    const old=db.curricula.find(c=>c.id==='test-demand-curriculum')!;
    const student=db.studentProfiles.find(p=>p.userId===userIds[1])!;
    const savedPin=student.curriculumId;
    const savedStatus=old.status;
    const savedNumber=student.studentNumber;
    const savedResponseCount=db.demandResponses.length;
    const timestamp=new Date().toISOString();
    const newer={...old,id:newChartId,version:'synthetic-v2',status:'active' as const};
    old.status='archived';
    db.curricula.push(newer);
    for(const [index,chart] of [old,newer].entries()){
      db.demandSurveys.push({
        id:surveyIds[index],title:'Synthetic version survey '+index,description:'',
        targetTermId:termId,universityId:chart.universityId,campusId:chart.campusId,
        degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,curriculumId:chart.id,
        entryYearIds:[chart.entryYearId],trackIds:[],courseIds:[courseId],
        recommendedMinimumByCourse:{},status:'OPEN',createdBy:userIds[0],createdAt:timestamp,updatedAt:timestamp,
      });
    }
    const list=()=>request(app).get('/api/demand/surveys').set('Authorization',auth.student);
    const submit=(id:string)=>request(app).put('/api/demand/surveys/'+id+'/response').set('Authorization',auth.student)
      .send({studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:[courseId]});
    const detail=(id:string,token=auth.student)=>request(app).get('/api/demand/surveys/'+id+'/response').set('Authorization',token);
    try{
      student.curriculumId=old.id;
      let ids=(await list()).body.data.map((s:{id:string})=>s.id);
      expect(ids).toContain(surveyIds[0]);expect(ids).not.toContain(surveyIds[1]);
      expect((await submit(surveyIds[1])).status).toBe(404);
      expect((await detail(surveyIds[1])).status).toBe(404);
      expect((await submit(surveyIds[0])).status).toBe(200);
      student.curriculumId=newChartId;
      ids=(await list()).body.data.map((s:{id:string})=>s.id);
      expect(ids).toContain(surveyIds[0]);expect(ids).toContain(surveyIds[1]);
      expect((await detail(surveyIds[0])).body.data.userId).toBe(student.userId);
      expect((await detail(surveyIds[0],auth.outsider)).status).toBe(404);
      expect((await submit(surveyIds[0])).status).toBe(404);
      expect((await submit(surveyIds[1])).status).toBe(200);
      expect(db.demandResponses).toHaveLength(savedResponseCount+2);
    }finally{
      student.curriculumId=savedPin;student.studentNumber=savedNumber;old.status=savedStatus;
      db.data.curricula=db.curricula.filter(c=>c.id!==newChartId);
      db.data.demandSurveys=db.demandSurveys.filter(s=>!surveyIds.includes(s.id));
      db.data.demandResponses=db.demandResponses.filter(r=>!surveyIds.includes(r.surveyId));
      db.save();
    }
  });
  it('fails closed for missing pins and resolves legacy profiles only to a unique active chart',async()=>{
    const old=db.curricula.find(c=>c.id==='test-demand-curriculum')!;
    const student=db.studentProfiles.find(p=>p.userId===userIds[1])!;
    const savedPin=student.curriculumId;
    const timestamp=new Date().toISOString();
    const id='synthetic-legacy-version-survey';
    db.demandSurveys.push({
      id,title:'Synthetic version resolution',description:'',targetTermId:termId,
      universityId:old.universityId,campusId:old.campusId,degreeLevelId:old.degreeLevelId,
      majorId:old.majorId,curriculumId:old.id,entryYearIds:[old.entryYearId],trackIds:[],
      courseIds:[courseId],recommendedMinimumByCourse:{},status:'OPEN',createdBy:userIds[0],createdAt:timestamp,updatedAt:timestamp,
    });
    const detail=()=>request(app).get('/api/demand/surveys/'+id+'/response').set('Authorization',auth.student);
    try{
      student.curriculumId='missing-version';expect((await detail()).status).toBe(404);
      delete student.curriculumId;expect((await detail()).status).toBe(200);
      db.curricula.push({...old,id:newChartId,version:'duplicate-active',status:'active'});
      expect((await detail()).status).toBe(404);
    }finally{
      student.curriculumId=savedPin;
      db.data.curricula=db.curricula.filter(c=>c.id!==newChartId);
      db.data.demandSurveys=db.demandSurveys.filter(s=>s.id!==id);
    }
  });
});
