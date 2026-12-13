import {afterEach,beforeAll,describe,it,expect,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import {db} from '../server/db/database';
import {authRouter} from '../server/routes/auth';
import {otpRouter} from '../server/routes/otp';
import {adminManagementRouter} from '../server/routes/admin-management';
import {authenticate,generateToken,requireStudent} from '../server/middleware/auth';
import {registerSchema} from '../server/schemas/auth';
import {isPublicDemoEnabled} from '../src/config/demo-availability';
import type {User} from '../src/types';
const app=express();app.use(express.json());app.use('/api/auth/otp',otpRouter);app.use('/api/auth',authRouter);app.use('/api/admin-management',adminManagementRouter);
app.get('/student',authenticate,requireStudent,(_req,res)=>res.json({success:true}));
const password='synthetic-staff-password-2026',mobile='09900009724',rootMobile='09900009725';
const root:User={id:'usr-super',mobile:rootMobile,name:'Synthetic root',roles:['super-admin','admin','student'],createdAt:new Date(0).toISOString()};
const ordinary:User={id:'synthetic-ordinary',mobile:'09900009726',name:'Synthetic student',roles:['student'],createdAt:new Date(0).toISOString()};
beforeAll(async()=>{await db.init(true);});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllEnvs();});
async function captcha(action:'register'|'login'){
 const r=await request(app).get('/api/auth/otp/captcha/generate').query({action});
 const row=db.captchaChallenges.find(c=>c.id===r.body.data.id)!;
 return 'local:'+row.id+':'+row.value;
}
async function login(){return request(app).post('/api/auth/login').send({mobile,password,captchaToken:await captcha('login')});}
describe('real accounts and Root-only staff review',()=>{
 it('defaults to student, rejects requested root and only enables live demo explicitly',()=>{
  const base={mobile,password,name:'Synthetic applicant'};
  expect(registerSchema.parse(base).accountKind).toBe('student');
  expect(registerSchema.safeParse({...base,accountKind:'super-admin'}).success).toBe(false);
  expect(isPublicDemoEnabled(undefined,undefined,false)).toBe(false);
  expect(isPublicDemoEnabled('true',undefined,false)).toBe(true);
  expect(isPublicDemoEnabled(undefined,'true',false)).toBe(true);
  expect(isPublicDemoEnabled(undefined,'false',true)).toBe(false);
 });
 it('creates no student profile or token, rejects unauthorized decisions, rolls back disk failure and approves with explicit access',async()=>{
  const original=db.data;db.data={...original,users:[root,ordinary],studentProfiles:[],auditLogs:[],captchaChallenges:[],otpChallenges:[]};
  vi.stubEnv('ROOT_OWNER_MOBILE',rootMobile);vi.stubEnv('NODE_ENV','test');vi.stubEnv('TURNSTILE_ENABLED','false');vi.stubEnv('DARSCHYN_REGISTRATION_OTP_REQUIRED','false');
  const save=vi.spyOn(db,'save').mockImplementation(()=>{});
  try{
   const result=await request(app).post('/api/auth/register').send({mobile,password,name:'Synthetic applicant',accountKind:'faculty',roles:['super-admin'],permissions:['backup.manage'],captchaToken:await captcha('register')});
   expect(result.status).toBe(201);expect(result.body.data).toEqual({pendingApproval:true});
   const user=db.users.find(u=>u.mobile===mobile)!;
   expect(user.roles).toEqual([]);expect(user.staffAccessRequest?.status).toBe('pending');expect(db.studentProfiles).toHaveLength(0);
   expect(()=>generateToken(user)).toThrow();
   expect((await login()).status).toBe(403);
   const challenge={id:'synthetic-approval-otp',mobile,purpose:'login' as const,hashedOtp:bcrypt.hashSync('381625',10),createdAt:Date.now(),expiresAt:Date.now()+60000,attempts:0};
   db.otpChallenges.push(challenge);
   const verified=await request(app).post('/api/auth/otp/verify').send({challengeId:challenge.id,mobile,code:'381625',purpose:'login'});
   expect(verified.status).toBe(403);expect(verified.body.data?.token).toBeUndefined();
   expect(db.otpChallenges.find(c=>c.id===challenge.id)?.consumedAt).toBeDefined();
   const endpoint='/api/admin-management/'+user.id+'/access-request',decision={decision:'approve',access:'panel'};
   expect((await request(app).put(endpoint).set('Authorization','Bearer '+generateToken(ordinary)).send(decision)).status).toBe(403);
   const auth='Bearer '+generateToken(root);
   expect((await request(app).put(endpoint).set('Authorization',auth).send({...decision,roles:['super-admin']})).status).toBe(400);
   const auditCount=db.auditLogs.length;save.mockImplementationOnce(()=>{throw Error('synthetic disk failure');});
   expect((await request(app).put(endpoint).set('Authorization',auth).send(decision)).status).toBe(503);
   expect(user.staffAccessRequest?.status).toBe('pending');expect(user.roles).toEqual([]);expect(db.auditLogs).toHaveLength(auditCount);
   expect((await request(app).put(endpoint).set('Authorization',auth).send(decision)).status).toBe(200);
   expect(user.roles).toEqual(['admin']);expect(user.permissions).toEqual(['admin.panel.access']);expect(user.sessionVersion).toBe(1);
   expect((await request(app).put(endpoint).set('Authorization',auth).send(decision)).status).toBe(409);
   const signed=await login();expect(signed.status).toBe(200);
   expect((await request(app).get('/student').set('Authorization','Bearer '+signed.body.data.token)).status).toBe(403);
  }finally{db.data=original;}
 });
 it('approves explicitly scoped demand access without opening the general administration panel',async()=>{
  const original=db.data;
  const user:User={id:'synthetic-scoped-staff',mobile,name:'Synthetic scoped applicant',password:bcrypt.hashSync(password,10),roles:[],staffAccessRequest:{kind:'department-head',status:'pending',requestedAt:new Date(0).toISOString()},createdAt:new Date(0).toISOString()};
  const major=original.majors.find(m=>m.active&&original.degreeLevels.some(d=>d.id===m.degreeLevelId&&d.active))!;
  const campus=original.campuses.find(c=>c.active)!;
  expect(major).toBeDefined();expect(campus).toBeDefined();
  const scope={campusId:campus.id,degreeLevelId:major.degreeLevelId,majorId:major.id};
  db.data={...original,users:[root,user],auditLogs:[],captchaChallenges:[],otpChallenges:[]};
  vi.stubEnv('ROOT_OWNER_MOBILE',rootMobile);vi.stubEnv('NODE_ENV','test');vi.stubEnv('TURNSTILE_ENABLED','false');
  vi.spyOn(db,'save').mockImplementation(()=>{});
  try{
   const r=await request(app).put('/api/admin-management/'+user.id+'/access-request').set('Authorization','Bearer '+generateToken(root)).send({decision:'approve',access:'demand',scope});
   expect(r.status).toBe(200);expect(user.roles).toEqual(['admin']);expect(user.permissions).toEqual(['demand.manage']);expect(user.demandScopes).toEqual([scope]);
   const logged=await login();expect(logged.status).toBe(200);expect(logged.body.data.user.demandScopes).toEqual([scope]);
  }finally{db.data=original;}
 });
 it('rejects a pending request and denies previously signed tokens after the status changes',async()=>{
  const original=db.data;
  const user:User={id:'synthetic-staff-reject',mobile,name:'Synthetic rejected',password:bcrypt.hashSync(password,10),roles:[],createdAt:new Date(0).toISOString()};
  db.data={...original,users:[root,user],auditLogs:[],captchaChallenges:[]};
  vi.stubEnv('ROOT_OWNER_MOBILE',rootMobile);vi.stubEnv('TURNSTILE_ENABLED','false');
  vi.spyOn(db,'save').mockImplementation(()=>{});
  try{
   const old=generateToken(user);user.staffAccessRequest={kind:'other',status:'pending',requestedAt:new Date(0).toISOString()};
   expect((await request(app).get('/api/auth/me').set('Authorization','Bearer '+old)).status).toBe(403);
   const auth='Bearer '+generateToken(root),url='/api/admin-management/'+user.id+'/access-request';
   expect((await request(app).put(url).set('Authorization',auth).send({decision:'approve',access:'demand',scope:{campusId:'invalid',degreeLevelId:'invalid',majorId:'invalid'}})).status).toBe(400);
   expect((await request(app).put(url).set('Authorization',auth).send({decision:'reject'})).status).toBe(200);
   expect(user.staffAccessRequest.status).toBe('rejected');expect(user.permissions).toEqual([]);
   expect((await login()).status).toBe(403);
  }finally{db.data=original;}
 });
});
