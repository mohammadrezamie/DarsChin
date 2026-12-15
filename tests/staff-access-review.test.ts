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
 it('public staff signup is denied and Root creates a setup-only dedicated account',async()=>{
  const original=db.data;db.data={...original,users:[root,ordinary],studentProfiles:[],auditLogs:[],captchaChallenges:[],otpChallenges:[]};
  vi.stubEnv('ROOT_OWNER_MOBILE',rootMobile);vi.stubEnv('NODE_ENV','test');vi.stubEnv('TURNSTILE_ENABLED','false');vi.stubEnv('DARSCHYN_REGISTRATION_OTP_REQUIRED','false');
  vi.spyOn(db,'save').mockImplementation(()=>{});
  try{
   const signup=await request(app).post('/api/auth/register').send({mobile,password,name:'Synthetic applicant',accountKind:'faculty',captchaToken:await captcha('register')});
   expect(signup.status).toBe(400);expect(db.users).toHaveLength(2);
   const endpoint='/api/admin-management/provision-staff',body={mobile,name:'Synthetic staff',title:'faculty',access:'panel'};
   expect((await request(app).post(endpoint).set('Authorization','Bearer '+generateToken(ordinary)).send(body)).status).toBe(403);
   const created=await request(app).post(endpoint).set('Authorization','Bearer '+generateToken(root)).send(body);
   expect(created.status).toBe(201);
   const user=db.users.find(u=>u.mobile===mobile)!;
   expect(user.roles).toEqual(['admin']);expect(user.mustChangePassword).toBe(true);expect(db.studentProfiles).toHaveLength(0);
   const temp=created.body.data.temporaryPassword;expect(user.password).not.toBe(temp);
   const signed=await request(app).post('/api/auth/login').send({mobile,password:temp,captchaToken:await captcha('login')});
   expect(signed.status).toBe(200);expect(signed.body.data.user.mustChangePassword).toBe(true);
   const token='Bearer '+signed.body.data.token;
   expect((await request(app).get('/student').set('Authorization',token)).status).toBe(403);
   const changed=await request(app).post('/api/auth/change-password').set('Authorization',token).send({currentPassword:temp,newPassword:password});
   expect(changed.status).toBe(200);expect(user.mustChangePassword).toBe(false);expect(user.name).toBe(body.name);expect(user.mobile).toBe(mobile);
   expect((await request(app).get('/api/auth/me').set('Authorization',token)).status).toBe(401);
  }finally{db.data=original;}
 });
 it('reissues only a pending staff setup credential, revokes old access and rolls back failed writes',async()=>{
  const original=db.data,oldPassword='synthetic-initial-staff-password';
  const user:User={id:'synthetic-reissue-staff',mobile,name:'Synthetic staff',roles:['admin'],permissions:['demand.manage'],demandScopes:[{campusId:'test-campus',degreeLevelId:'test-degree',majorId:'test-major'}],staffTitle:'faculty',mustChangePassword:true,staffCredentialIssuedAt:new Date(0).toISOString(),staffInviteReservedAt:new Date(0).toISOString(),password:bcrypt.hashSync(oldPassword,10),createdAt:new Date(0).toISOString()};
  db.data={...original,users:[root,ordinary,user],auditLogs:[],captchaChallenges:[],refreshSessions:[]};
  vi.stubEnv('ROOT_OWNER_MOBILE',rootMobile);vi.stubEnv('NODE_ENV','test');vi.stubEnv('TURNSTILE_ENABLED','false');
  const save=vi.spyOn(db,'save').mockImplementation(()=>{});
  try{
   const url='/api/admin-management/'+user.id+'/reissue-staff-password',auth='Bearer '+generateToken(root),prior={...user};
   const old=generateToken(user);
   expect((await request(app).post(url).set('Authorization','Bearer '+generateToken(ordinary)).send({confirm:true})).status).toBe(403);
   expect((await request(app).post(url).set('Authorization',auth).send({confirm:false})).status).toBe(400);
   expect((await request(app).post('/api/admin-management/'+root.id+'/reissue-staff-password').set('Authorization',auth).send({confirm:true})).status).toBe(403);
   save.mockImplementationOnce(()=>{throw Error('synthetic disk failure')});
   expect((await request(app).post(url).set('Authorization',auth).send({confirm:true})).status).toBe(503);
   expect(user).toEqual(prior);expect(db.auditLogs).toHaveLength(0);
   const result=await request(app).post(url).set('Authorization',auth).send({confirm:true});
   expect(result.status).toBe(200);expect(result.headers['cache-control']).toContain('no-store');
   const temporary=result.body.data.temporaryPassword;
   expect(bcrypt.compareSync(temporary,user.password!)).toBe(true);
   expect(bcrypt.compareSync(oldPassword,user.password!)).toBe(false);
   expect(user.staffInviteReservedAt).toBeUndefined();expect(user.mustChangePassword).toBe(true);
   for(const key of ['name','mobile','roles','permissions','demandScopes','staffTitle'] as const)expect(user[key]).toEqual(prior[key]);
   expect(JSON.stringify(db.auditLogs)).not.toContain(temporary);
   expect((await request(app).get('/api/auth/me').set('Authorization','Bearer '+old)).status).toBe(401);
   user.deactivatedAt=new Date().toISOString();
   expect((await request(app).post(url).set('Authorization',auth).send({confirm:true})).status).toBe(409);
   delete user.deactivatedAt;user.mustChangePassword=false;
   expect((await request(app).post(url).set('Authorization',auth).send({confirm:true})).status).toBe(409);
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
