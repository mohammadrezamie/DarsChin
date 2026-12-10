import {beforeAll,beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import {db,type DatabaseSchema} from '../server/db/database';
import {demandRouter} from '../server/routes/demand';
import {generateToken} from '../server/middleware/auth';
import type {User,DemandResponse} from '../src/types';

const app=express();app.use(express.json());app.use('/api/demand',demandRouter);
const scope={universityId:'synthetic-u',campusId:'synthetic-campus',degreeLevelId:'synthetic-degree',majorId:'synthetic-major',targetTermId:'synthetic-term'};
const cohorts=[1,2].map(n=>({entryYearId:'year-'+n,curriculumId:'chart-'+n,courseIds:['course-'+n],trackIds:[],recommendedMinimumByCourse:{}}));
const plan={...scope,title:'Synthetic cohort plan',cohorts};
const survey={...scope,title:'Synthetic single survey',description:'',curriculumId:'chart-1',entryYearIds:['year-1'],trackIds:[],courseIds:['course-1'],recommendedMinimumByCourse:{},questions:[]};
const privateName='PRIVATE_SYNTHETIC_PARTICIPANT';
const marker='SYNTHETIC_PRIVATE_DISK_ERROR';
let previous:DatabaseSchema,token:string,deniedToken:string;
const auth=(id:string,permissions:User['permissions']):User=>({id,mobile:id==='manager'?'09900008721':'09900008722',name:'Synthetic manager',roles:['admin'],permissions,demandScopes:[{campusId:scope.campusId,degreeLevelId:scope.degreeLevelId,majorId:scope.majorId}],createdAt:'2026-01-01T00:00:00Z'});
beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
  previous=db.data;
  const manager=auth('manager',['demand.manage','demand.export']),denied=auth('denied',['demand.manage']);
  db.data={...previous,users:[manager,denied],studentProfiles:[],studentPlans:[],studentPlanReceipts:[],studentPassedCourses:[],
    universities:[{id:scope.universityId,active:true}] as DatabaseSchema['universities'],
    campuses:[{id:scope.campusId,universityId:scope.universityId,active:true}] as DatabaseSchema['campuses'],
    degreeLevels:[{id:scope.degreeLevelId,name:'Synthetic degree',active:true}] as DatabaseSchema['degreeLevels'],
    majors:[{id:scope.majorId,degreeLevelId:scope.degreeLevelId,name:'Synthetic major',active:true}] as DatabaseSchema['majors'],
    entryYears:cohorts.map((c,i)=>({id:c.entryYearId,year:1400+i,active:true})) as DatabaseSchema['entryYears'],
    academicTerms:[{id:scope.targetTermId,active:true,isCurrent:true}] as DatabaseSchema['academicTerms'],
    curricula:cohorts.map(c=>({...scope,id:c.curriculumId,entryYearId:c.entryYearId,status:'active',name:'Synthetic chart',version:'1',createdAt:'2026-01-01T00:00:00Z'})) as DatabaseSchema['curricula'],
    courses:cohorts.map((c,i)=>({id:c.courseIds[0],name:'Synthetic course '+i,code:'SYN'+i,active:true,units:3})) as DatabaseSchema['courses'],
    curriculumCourses:cohorts.map(c=>({id:'link-'+c.curriculumId,curriculumId:c.curriculumId,courseId:c.courseIds[0],active:true})) as DatabaseSchema['curriculumCourses'],
    academicRules:[],tracks:[],demandSurveys:[],demandResponses:[],auditLogs:[]};
  delete db.data.demandMultiCohortDrafts;
  token='Bearer '+generateToken(manager);deniedToken='Bearer '+generateToken(denied);
});
afterEach(()=>{vi.restoreAllMocks();db.data=previous;});
const post=(path:string,body:object,authorization=token)=>request(app).post('/api/demand'+path).set('Authorization',authorization).send(body);
const put=(path:string,body:object)=>request(app).put('/api/demand'+path).set('Authorization',token).send(body);
const get=(path:string,authorization=token)=>request(app).get('/api/demand'+path).set('Authorization',authorization);
const normalized=(value:unknown)=>JSON.parse(JSON.stringify(value));
function assertUnconfirmed(res:{status:number;body:any}){
  expect(res.status).toBe(503);expect(res.body.success).toBe(false);
  expect(res.body.data).toBeUndefined();expect(JSON.stringify(res.body)).not.toMatch(/PRIVATE_SYNTHETIC_PARTICIPANT|SYNTHETIC_PRIVATE_DISK_ERROR/);
}
async function late(action:()=>PromiseLike<any>){
  const rename=vi.spyOn(fs,'renameSync'),realSync=fs.fsyncSync;
  const fail=vi.spyOn(fs,'fsyncSync').mockImplementation(fd=>{
    if(fs.fstatSync(fd).isDirectory())throw Error(marker);
    return realSync(fd);
  });
  let res;
  try{res=await action();}finally{fail.mockRestore();}
  assertUnconfirmed(res);expect(res.body.error).toContain('قابل تأیید نیست');
  expect(rename).toHaveBeenCalledTimes(1);const file=rename.mock.calls[0][1];rename.mockRestore();
  const disk=JSON.parse(fs.readFileSync(file,'utf8'));
  expect(disk).toEqual(normalized(db.data));
  db.save();
  expect(JSON.parse(fs.readFileSync(file,'utf8'))).toEqual(disk);
  return res;
}
async function draft(){
  const result=await post('/multi-cohort-drafts',plan);expect(result.status).toBe(201);return result.body.data;
}
async function group(){
  const d=await draft();
  const result=await post('/multi-cohort-drafts/'+d.id+'/create-group',{expectedRevision:1});
  expect(result.status).toBe(201);return result.body.data;
}
async function single(){
  const result=await post('/surveys',survey);expect(result.status).toBe(201);return result.body.data;
}
describe('real manager demand routes and atomic audit',()=>{
  it('rejects pre-replacement draft creation without adding optional collection or audit',async()=>{
    const old=db.data;
    const fail=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error(marker);});
    assertUnconfirmed(await post('/multi-cohort-drafts',plan));fail.mockRestore();
    expect(db.data).toBe(old);expect(Object.hasOwn(db.data,'demandMultiCohortDrafts')).toBe(false);
    expect(db.auditLogs).toEqual([]);
  });
  it.skipIf(process.platform==='win32')('retains the visible draft and revision after late flush, refuses stale revision',async()=>{
    await late(()=>post('/multi-cohort-drafts',plan));
    const d=db.data.demandMultiCohortDrafts![0];expect(d.revision).toBe(1);
    expect(db.auditLogs).toHaveLength(1);
    await late(()=>put('/multi-cohort-drafts/'+d.id,{...plan,title:'Synthetic revised plan',expectedRevision:1}));
    const changed=db.data.demandMultiCohortDrafts![0];expect(changed.revision).toBe(2);
    expect(changed.title).toBe('Synthetic revised plan');
    expect((await put('/multi-cohort-drafts/'+d.id,{...plan,expectedRevision:1})).status).toBe(409);
    expect(db.auditLogs).toHaveLength(2);
  });
  it.skipIf(process.platform==='win32')('creates all group forms, draft link and audit together; cannot repeat creation',async()=>{
    const d=await draft(),before=db.data;
    const fail=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error(marker);});
    assertUnconfirmed(await post('/multi-cohort-drafts/'+d.id+'/create-group',{expectedRevision:1}));fail.mockRestore();
    expect(db.data).toBe(before);expect(db.demandSurveys).toEqual([]);expect(db.auditLogs).toHaveLength(1);
    await late(()=>post('/multi-cohort-drafts/'+d.id+'/create-group',{expectedRevision:1}));
    const created=db.data.demandMultiCohortDrafts![0];
    expect(created.revision).toBe(2);expect(db.demandSurveys).toHaveLength(2);
    expect(db.demandSurveys.every(s=>s.multiCohortGroupId===created.createdSurveyGroupId&&s.status==='DRAFT')).toBe(true);
    expect((await get('/multi-cohort-groups/'+created.createdSurveyGroupId)).body.data.surveys).toHaveLength(2);
    expect((await post('/multi-cohort-drafts/'+d.id+'/create-group',{expectedRevision:1})).status).toBe(409);
    expect(db.auditLogs.map(a=>a.action)).toEqual(['DEMAND_MULTI_COHORT_PLAN_CREATED','DEMAND_MULTI_COHORT_GROUP_CREATED']);
  });
  it.skipIf(process.platform==='win32')('publishes and closes every cohort atomically, rejects invalid chart and preserves unrelated survey',async()=>{
    const g=await group(),other=await single();
    const path='/multi-cohort-groups/'+g.id+'/status';
    db.data.curricula[1].status='archived';
    const old=db.data;
    expect((await put(path,{status:'OPEN'})).status).toBe(409);
    expect(db.data).toBe(old);db.data.curricula[1].status='active';
    const fail=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error(marker);});
    assertUnconfirmed(await put(path,{status:'OPEN'}));fail.mockRestore();
    expect(db.data).toBe(old);expect(db.demandSurveys.every(s=>s.status==='DRAFT')).toBe(true);
    await late(()=>put(path,{status:'OPEN'}));
    expect((await get('/multi-cohort-groups/'+g.id)).body.data.status).toBe('OPEN');
    expect(db.demandSurveys.filter(s=>s.multiCohortGroupId===g.id).every(s=>s.status==='OPEN')).toBe(true);
    expect(db.demandSurveys.find(s=>s.id===other.id)?.status).toBe('DRAFT');
    expect((await put(path,{status:'CLOSED'})).status).toBe(200);
    expect((await get('/multi-cohort-groups/'+g.id)).body.data.status).toBe('CLOSED');
    expect(db.auditLogs.map(a=>a.action).slice(-2)).toEqual(['DEMAND_MULTI_COHORT_GROUP_OPEN','DEMAND_MULTI_COHORT_GROUP_CLOSED']);
  });
  it.skipIf(process.platform==='win32')('keeps single form creation, optional draft edits and status consistent after late flush',async()=>{
    await late(()=>post('/surveys',survey));const id=db.demandSurveys[0].id;
    const old=db.data,edit={title:'Synthetic edited survey',description:'Edited',questions:[],startsAt:'2027-01-01T00:00:00Z'};
    const fail=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error(marker);});
    assertUnconfirmed(await put('/surveys/'+id+'/draft',edit));fail.mockRestore();
    expect(db.data).toBe(old);expect(db.demandSurveys[0].startsAt).toBeUndefined();
    await late(()=>put('/surveys/'+id+'/draft',edit));
    expect(db.demandSurveys[0].startsAt).toBe(edit.startsAt);
    await late(()=>put('/surveys/'+id+'/status',{status:'OPEN'}));
    expect(db.demandSurveys[0].status).toBe('OPEN');
    expect((await put('/surveys/'+id+'/draft',edit)).status).toBe(409);
    expect(db.auditLogs.map(a=>a.action)).toEqual(['DEMAND_SURVEY_CREATED','DEMAND_SURVEY_DRAFT_EDITED','DEMAND_SURVEY_OPEN']);
  });
  it('refuses private reports without export grant or confirmed audit, across every access route',async()=>{
    const g=await group(),id=g.surveys[0].id;
    db.data.demandResponses=[{
      id:'synthetic-response',surveyId:id,userId:'synthetic-student',studentNumber:'123456789',courseIds:['course-1'],anticipatedGraduation:'NO',
      snapshot:{studentName:privateName,campusId:scope.campusId,majorId:scope.majorId,entryYearId:'year-1',curriculumId:'chart-1',isTrackSelected:false},
      submittedAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',
    } as DemandResponse];
    const path='/surveys/'+id;
    const paths=[()=>get(path+'/answers.csv?format=json'),()=>get(path+'/participants'),
      ()=>post(path+'/participants',{}),()=>post(path+'/participants/export',{}),
      ()=>post('/multi-cohort-groups/'+g.id+'/participants',{}),()=>post('/multi-cohort-groups/'+g.id+'/participants/export',{}),
      ()=>get(path+'/export.csv?format=json')];
    const old=db.data;
    expect((await get(path+'/participants',deniedToken)).status).toBe(403);
    expect(db.data).toBe(old);
    for(const action of paths){
      const fail=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error(marker);});
      const res=await action();expect(fail).toHaveBeenCalledTimes(1);fail.mockRestore();
      assertUnconfirmed(res);expect(db.data).toBe(old);
    }
    const successful=await get(path+'/participants');expect(successful.status).toBe(200);
    expect(JSON.stringify(successful.body)).toContain(privateName);
    expect(db.auditLogs).toHaveLength(old.auditLogs.length+1);
  });
  it.skipIf(process.platform==='win32')('retains attempted private audit after real late flush but withholds all private rows',async()=>{
    const s=await single();
    db.data.demandResponses=[{
      id:'synthetic-private-response',surveyId:s.id,userId:'synthetic-student',studentNumber:'123456789',courseIds:['course-1'],anticipatedGraduation:'NO',
      snapshot:{studentName:privateName,campusId:scope.campusId,majorId:scope.majorId,entryYearId:'year-1',curriculumId:'chart-1',isTrackSelected:false},
      submittedAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',
    } as DemandResponse];
    const old=db.data.auditLogs.length;
    const res=await late(()=>get('/surveys/'+s.id+'/participants'));
    expect(res.headers['cache-control']).toContain('no-store');
    expect(db.auditLogs).toHaveLength(old+1);
    expect(db.auditLogs.at(-1)?.action).toBe('DEMAND_PERSONAL_REPORT_VIEWED');
    expect(JSON.stringify((await get('/surveys/'+s.id+'/participants')).body)).toContain(privateName);
    expect(db.auditLogs).toHaveLength(old+2);
  });
});
