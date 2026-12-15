import {afterEach,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
import {db,type DatabaseSchema} from '../server/db/database';
import {offeringsRouter} from '../server/routes/offerings';
import {generateToken} from '../server/middleware/auth';
import type {CourseOffering,StudentPlan,User} from '../src/types';
const app=express();app.use(express.json());app.use('/api/offerings',offeringsRouter);
let original:DatabaseSchema,auth:string,offering:CourseOffering,otherCourse:string;
const path='/api/offerings';
beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
 original=db.data;db.data=structuredClone(original);
 const user:User={id:'synthetic-offering-integrity-manager',mobile:'09900000987',name:'Synthetic manager',roles:['admin'],permissions:['offering.manage'],createdAt:new Date().toISOString()};
 db.users.push(user);auth='Bearer '+generateToken(user);
 const courses=db.courses.filter(c=>c.active);otherCourse=courses[1].id;
 offering={id:'synthetic-offering-integrity',termId:db.academicTerms[0].id,campusId:db.campuses[0].id,courseId:courses[0].id,
 groupCode:'98',instructor:'Synthetic teacher',dayOfWeek:'',startTime:'',endTime:'',capacity:30,enrolledCount:0,enrolledCountKnown:false,source:'manual',active:true};
 db.courseOfferings.push(offering);db.data.studentPlans=[];
});
afterEach(()=>{vi.restoreAllMocks();db.data=original;});
const put=(data:object)=>request(app).put(path+'/'+offering.id).set('Authorization',auth).send(data);
const remove=()=>request(app).delete(path+'/'+offering.id).set('Authorization',auth);
const late=()=>vi.spyOn(db,'save').mockImplementationOnce(onReplaced=>{onReplaced?.();throw Error('synthetic private disk detail');});
const early=()=>vi.spyOn(db,'save').mockImplementationOnce(()=>{throw Error('synthetic private disk detail');});
const current=()=>db.courseOfferings.find(row=>row.id===offering.id);
function plan(kind:'selected'|'priority'):StudentPlan{
 return {id:'synthetic-saved-plan',userId:'synthetic-student',termId:offering.termId,selectedOfferingIds:kind==='selected'?[offering.id]:[],
 offeringPriorities:kind==='priority'?{[offering.courseId]:[offering.id]}:{},updatedAt:new Date().toISOString()};
}
describe('offering references and visible replacement',()=>{
 it.each(['selected','priority'] as const)('protects %s references but permits timetable correction and deactivation',async kind=>{
  db.data.studentPlans=[plan(kind)];
  const before=structuredClone(db.data.studentPlans),old=structuredClone(offering);
  const save=vi.spyOn(db,'save');
  for(const payload of [{courseId:otherCourse},{groupCode:'99'}])expect((await put(payload)).status).toBe(409);
  expect((await remove()).status).toBe(409);expect(save).not.toHaveBeenCalled();expect(current()).toEqual(old);
  expect((await put({instructor:'Corrected synthetic teacher',startTime:'08:00',endTime:'09:00'})).status).toBe(200);
  expect((await put({active:false})).status).toBe(200);
  expect(current()).toMatchObject({active:false,instructor:'Corrected synthetic teacher'});
  expect(db.data.studentPlans).toEqual(before);
 });
 it('allows ordinary identity changes and deletion when there is no plan reference',async()=>{
  expect((await put({groupCode:'99',courseId:otherCourse})).status).toBe(200);
  expect((await remove()).status).toBe(200);expect(current()).toBeUndefined();
 });
 it('rejects coercive capacity, enrollment and status values without mutation',async()=>{
  const before=structuredClone(offering);
  for(const payload of [{capacity:true},{enrolledCount:null},{enrolledCount:false},{enrolledCount:''},{active:'false'},{enrolledCountKnown:1}]){
   expect((await put(payload)).status).toBe(400);expect(current()).toEqual(before);
  }
 });
 it('rolls back before replacement but retains visible uncertain creates, edits and deletes',async()=>{
  const {id,...payload}=offering;
  const create=()=>request(app).post(path).set('Authorization',auth).send({...payload,groupCode:'99'});
  const before=db.courseOfferings.length;
  early();expect((await create()).status).toBe(503);expect(db.courseOfferings).toHaveLength(before);
  late();const response=await create();expect(response.status).toBe(503);expect(JSON.stringify(response.body)).not.toContain('synthetic private disk detail');expect(db.courseOfferings).toHaveLength(before+1);
  early();expect((await put({instructor:'Early synthetic edit'})).status).toBe(503);expect(current()?.instructor).toBe(offering.instructor);
  late();expect((await put({instructor:'Late synthetic edit'})).status).toBe(503);expect(current()?.instructor).toBe('Late synthetic edit');
  early();expect((await remove()).status).toBe(503);expect(current()).toBeDefined();
  late();expect((await remove()).status).toBe(503);expect(current()).toBeUndefined();
  expect((await remove()).status).toBe(404);
 });
});
