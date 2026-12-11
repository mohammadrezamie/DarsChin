import {beforeAll,beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import {db,type DatabaseSchema} from '../server/db/database';
import {demandRouter} from '../server/routes/demand';
import {generateToken} from '../server/middleware/auth';
import type {DemandSurvey,StudentAcademicProfile,User} from '../src/types';

const app=express();app.use(express.json());app.use('/api/demand',demandRouter);
const actor='synthetic-demand-atomic-a',peer='synthetic-demand-atomic-b',surveyId='synthetic-demand-atomic-survey';
const endpoint='/api/demand/surveys/'+surveyId+'/response';
const marker='SYNTHETIC_PRIVATE_PATH:/private/demand.json';
let previous:DatabaseSchema,token:string,peerToken:string;
const body={studentNumber:'۱۲۳۴۵۶',courseIds:['synthetic-demand-course'],anticipatedGraduation:'NO'};
beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
  previous=db.data;
  const chart=previous.curricula.find(c=>c.status==='active');
  const term=previous.academicTerms.find(t=>t.isCurrent)??previous.academicTerms[0];
  if(!chart||!term)throw Error('Missing synthetic curriculum');
  const user=(id:string,mobile:string):User=>({id,mobile,name:'Synthetic student',roles:['student'],createdAt:new Date().toISOString()});
  const a=user(actor,'09900008711'),b=user(peer,'09900008712');
  const profile:StudentAcademicProfile={userId:actor,curriculumId:chart.id,
    universityId:chart.universityId,campusId:chart.campusId,degreeLevelId:chart.degreeLevelId,
    majorId:chart.majorId,entryYearId:chart.entryYearId,isTrackSelected:false,desiredTrackIds:[],updatedAt:new Date().toISOString()};
  const survey:DemandSurvey={id:surveyId,title:'Synthetic demand',description:'',targetTermId:term.id,
    universityId:chart.universityId,campusId:chart.campusId,degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,
    curriculumId:chart.id,entryYearIds:[chart.entryYearId],trackIds:[],courseIds:body.courseIds,
    recommendedMinimumByCourse:{},status:'OPEN',createdBy:'synthetic-manager',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  db.data={...previous,users:[a,b],studentProfiles:[profile,{...profile,userId:peer,studentNumber:'888888'}],
    curricula:[chart],entryYears:previous.entryYears.map(year=>year.id===chart.entryYearId?{...year,active:true}:year),
    demandSurveys:[survey],demandResponses:[]};
  token='Bearer '+generateToken(a);peerToken='Bearer '+generateToken(b);
});
afterEach(()=>{vi.restoreAllMocks();db.data=previous;});
const put=(auth=token)=>request(app).put(endpoint).set('Authorization',auth);
const get=(auth=token)=>request(app).get(endpoint).set('Authorization',auth);
const noLeak=(res:{body:unknown})=>expect(JSON.stringify(res.body)).not.toContain(marker);
describe('real demand response route and durable persistence',()=>{
  it('does not create phantom response or profile number after a pre-replacement save failure',async()=>{
    const fail=vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error(marker);});
    const result=await put().send(body);fail.mockRestore();
    expect(result.status).toBe(503);noLeak(result);
    expect(db.demandResponses).toEqual([]);
    expect(Object.hasOwn(db.studentProfiles[0],'studentNumber')).toBe(false);
    expect((await get()).body.data).toBeNull();
    expect(db.studentProfiles[1].studentNumber).toBe('888888');
  });
  it.skipIf(process.platform==='win32')('does not roll back visible response/profile after real post-rename directory flush failure',async()=>{
    const first=await put().send(body);expect(first.status).toBe(200);
    const rename=vi.spyOn(fs,'renameSync'),realSync=fs.fsyncSync;
    const fail=vi.spyOn(fs,'fsyncSync').mockImplementation(fd=>{
      if(fs.fstatSync(fd).isDirectory())throw Error(marker);
      return realSync(fd);
    });
    const result=await put().send({...body,studentNumber:'654321',courseIds:[]});
    fail.mockRestore();
    expect(result.status).toBe(503);noLeak(result);
    expect(result.body.error).toContain('قابل تأیید نیست');
    expect(rename).toHaveBeenCalledTimes(1);
    const file=rename.mock.calls[0][1];rename.mockRestore();
    const disk=JSON.parse(fs.readFileSync(file,'utf8'));
    const fresh=await get();
    expect(fresh.body.data).toMatchObject({id:first.body.data.id,studentNumber:'654321',courseIds:[],submittedAt:first.body.data.submittedAt});
    expect(fresh.body.data.writeVersion).not.toBe(first.body.data.writeVersion);
    expect(disk.demandResponses).toEqual(db.demandResponses);
    expect(disk.studentProfiles).toEqual(db.studentProfiles);
    expect(fresh.headers['cache-control']).toContain('no-store');
    expect((await get(peerToken)).body.data).toBeNull();
    expect(db.studentProfiles[1].studentNumber).toBe('888888');
    db.save();
    const after=JSON.parse(fs.readFileSync(file,'utf8'));
    expect(after.demandResponses).toEqual(disk.demandResponses);
    expect(after.studentProfiles).toEqual(disk.studentProfiles);
  });
  it('keeps an existing response readable when a stored response window is invalid',async()=>{
    const first=await put().send(body);expect(first.status).toBe(200);
    db.demandSurveys[0].startsAt='';
    const original=structuredClone(db.demandResponses),save=vi.spyOn(db,'save');
    expect((await put().send({...body,studentNumber:'654321'})).status).toBe(409);
    expect(save).not.toHaveBeenCalled();
    expect((await get()).body.data).toEqual(first.body.data);
    expect(db.demandResponses).toEqual(original);
    expect(db.studentProfiles[0].studentNumber).toBe('123456');
  });
  it('refuses to edit ambiguous legacy responses without modifying either record',async()=>{
    const first=await put().send(body);expect(first.status).toBe(200);
    db.demandResponses.push({...db.demandResponses[0],id:'synthetic-duplicate'});
    const before=structuredClone(db.demandResponses),save=vi.spyOn(db,'save');
    expect((await put().send({...body,studentNumber:'654321'})).status).toBe(409);
    expect(db.demandResponses).toEqual(before);
    expect(db.studentProfiles[0].studentNumber).toBe('123456');
    expect(save).not.toHaveBeenCalled();
  });
});
