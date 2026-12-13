import {afterEach,beforeAll,describe,expect,it,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {createHash,randomBytes} from 'node:crypto';
import {db} from '../server/db/database';
import {authRouter} from '../server/routes/auth';
import {otpRouter} from '../server/routes/otp';
import {adminManagementRouter} from '../server/routes/admin-management';
import {smsCenterRouter} from '../server/routes/sms-center';
import {generateToken} from '../server/middleware/auth';
import {sealSmsKey,openSmsKey} from '../server/sms/secret';
import {sendApprovedBatch,smsReadiness,validateSmsTemplate,sendOtpSms,publicSmsHistory,reconcileIndividualDelivery} from '../server/sms/service';
import type {User} from '../src/types';
const app=express();app.use(express.json());app.use('/api/auth/otp',otpRouter);app.use('/api/auth',authRouter);app.use('/api/sms-center',smsCenterRouter);app.use('/api/admin-management',adminManagementRouter);
const mobile='09900009771',rootMobile='09900009772',password='synthetic-session-password';
const student:User={id:'synthetic-refresh-student',mobile,name:'Synthetic student',roles:['student'],password:bcrypt.hashSync(password,10),createdAt:new Date(0).toISOString(),mobileVerifiedAt:new Date(0).toISOString()};
const root:User={id:'usr-super',mobile:rootMobile,name:'Synthetic root',roles:['super-admin','admin','student'],createdAt:new Date(0).toISOString()};
const delegate:User={id:'synthetic-delegate',mobile:'09900009773',name:'Synthetic delegate',roles:['admin'],permissions:['sms.manage'],createdAt:new Date(0).toISOString()};
beforeAll(async()=>{await db.init(true);});
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks();vi.unstubAllGlobals();});
function cookie(r:any){const raw=r.headers['set-cookie'];expect(Array.isArray(raw)).toBe(true);return String(raw[0]).split(';')[0];}
describe('persistent revocable sessions and approved SMS',()=>{
 it('durably reserves one invitation per issued credential and permits only explicitly reissued credentials',async()=>{
  const original=db.data,temporary='synthetic-invite-password';
  const staff:User={id:'synthetic-invite-staff',mobile,name:'Synthetic staff',roles:['admin'],staffTitle:'faculty',mustChangePassword:true,staffCredentialIssuedAt:new Date(0).toISOString(),password:bcrypt.hashSync(temporary,10),createdAt:new Date(0).toISOString()};
  db.data={...original,users:[root,delegate,staff],auditLogs:[],smsHistory:[],smsSettings:{mode:'niazpardaz',senderLine:'50001234',otpTemplate:'',inviteTemplate:'نام کاربری {mobile} رمز موقت {password}',inviteApproved:true}};
  vi.stubEnv('ROOT_OWNER_MOBILE',rootMobile);vi.stubEnv('NIAZPARDAZ_API_KEY','synthetic-invite-key');
  const save=vi.spyOn(db,'save').mockImplementation(()=>{});
  const transport=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:{resultCode:0,batchSmsId:42}}),{status:200}));
  vi.stubGlobal('fetch',transport);
  try{
   const auth='Bearer '+generateToken(root),url='/api/sms-center/staff-invite',body={mobile,temporaryPassword:temporary};
   expect((await request(app).post(url).set('Authorization','Bearer '+generateToken(delegate)).send(body)).status).toBe(403);
   save.mockImplementationOnce(()=>{throw Error('synthetic reservation failure')});
   expect((await request(app).post(url).set('Authorization',auth).send(body)).status).toBe(503);
   expect(staff.staffInviteReservedAt).toBeUndefined();expect(transport).not.toHaveBeenCalled();
   expect((await request(app).post(url).set('Authorization',auth).send(body)).status).toBe(200);
   expect(staff.staffInviteReservedAt).toBeDefined();expect(transport).toHaveBeenCalledTimes(1);
   // Even if audit history is pruned, the per-credential reservation survives.
   db.data.auditLogs=[];
   expect((await request(app).post(url).set('Authorization',auth).send(body)).status).toBe(409);
   const reissued=await request(app).post('/api/admin-management/'+staff.id+'/reissue-staff-password').set('Authorization',auth).send({confirm:true});
   expect(reissued.status).toBe(200);expect(staff.staffInviteReservedAt).toBeUndefined();
   expect((await request(app).post(url).set('Authorization',auth).send(body)).status).toBe(400);
   expect((await request(app).post(url).set('Authorization',auth).send({mobile,temporaryPassword:reissued.body.data.temporaryPassword})).status).toBe(200);
   expect(transport).toHaveBeenCalledTimes(2);
   expect(JSON.stringify(db.data.auditLogs)).not.toContain(reissued.body.data.temporaryPassword);
   const next=await request(app).post('/api/admin-management/'+staff.id+'/reissue-staff-password').set('Authorization',auth).send({confirm:true});
   expect(next.status).toBe(200);
   save.mockImplementationOnce(onReplaced=>{onReplaced?.();throw Error('synthetic late reservation failure');});
   const nextBody={mobile,temporaryPassword:next.body.data.temporaryPassword};
   expect((await request(app).post(url).set('Authorization',auth).send(nextBody)).status).toBe(503);
   expect(staff.staffInviteReservedAt).toBeDefined();
   expect((await request(app).post(url).set('Authorization',auth).send(nextBody)).status).toBe(409);
   expect(transport).toHaveBeenCalledTimes(2);
  }finally{db.data=original;}
 });
 it('rotates a hashed session credential and rejects replay and logout',async()=>{
   const original=db.data;db.data={...original,users:[{...student}],refreshSessions:[],auditLogs:[],captchaChallenges:[],otpChallenges:[]};
   vi.stubEnv('TURNSTILE_ENABLED','false');vi.stubEnv('NODE_ENV','test');vi.stubEnv('DARSCHYN_ACCESS_MODE','multiuser');
   vi.spyOn(db,'save').mockImplementation(()=>{});
   try{
    const c=await request(app).get('/api/auth/otp/captcha/generate').query({action:'login'});
    const row=db.captchaChallenges.find(x=>x.id===c.body.data.id)!;
    const login=await request(app).post('/api/auth/login').send({mobile,password,captchaToken:'local:'+row.id+':'+row.value});
    expect(login.status).toBe(200);const first=cookie(login);
    expect(String(login.headers['set-cookie'][0])).toContain('HttpOnly');
    expect(String(login.headers['set-cookie'][0])).toContain('SameSite=Strict');
    expect(db.data.refreshSessions).toHaveLength(1);
    expect(JSON.stringify(db.data.refreshSessions)).not.toContain(first.split('=')[1]);
    vi.mocked(db.save).mockImplementationOnce(()=>{throw Error('synthetic refresh storage failure')});
    const unavailable=await request(app).post('/api/auth/refresh').set('Cookie',first);
    expect(unavailable.status).toBe(503);expect(unavailable.headers['set-cookie']).toBeUndefined();
    expect(db.data.refreshSessions).toHaveLength(1);
    const renewed=await request(app).post('/api/auth/refresh').set('Cookie',first);
    expect(renewed.status).toBe(200);const second=cookie(renewed);expect(second).not.toBe(first);
    expect((await request(app).post('/api/auth/refresh').set('Cookie',first)).status).toBe(401);
    const current=db.data.refreshSessions![0];const previousExpiry=current.expiresAt;
    current.expiresAt=Date.now()-1;
    expect((await request(app).post('/api/auth/refresh').set('Cookie',second)).status).toBe(401);
    current.expiresAt=previousExpiry;
    expect((await request(app).post('/api/auth/logout').set('Authorization','Bearer '+renewed.body.data.token).set('Cookie',second)).status).toBe(200);
    expect((await request(app).post('/api/auth/refresh').set('Cookie',second)).status).toBe(401);
   }finally{db.data=original;}
 });
 it('never restores a rotated refresh credential after a visible replacement with a late flush failure',async()=>{
   const original=db.data;db.data={...original,users:[{...student}],refreshSessions:[],auditLogs:[],captchaChallenges:[],otpChallenges:[]};
   vi.stubEnv('TURNSTILE_ENABLED','false');vi.stubEnv('NODE_ENV','test');vi.stubEnv('DARSCHYN_ACCESS_MODE','multiuser');
   const save=vi.spyOn(db,'save').mockImplementation(()=>{});
   try{
    const c=await request(app).get('/api/auth/otp/captcha/generate').query({action:'login'});
    const row=db.captchaChallenges.find(x=>x.id===c.body.data.id)!;
    const login=await request(app).post('/api/auth/login').send({mobile,password,captchaToken:'local:'+row.id+':'+row.value});
    expect(login.status).toBe(200);const first=cookie(login),oldDigest=db.data.refreshSessions![0].digest;
    save.mockImplementationOnce(callback=>{callback?.();throw Error('synthetic late flush');});
    const uncertain=await request(app).post('/api/auth/refresh').set('Cookie',first);
    expect(uncertain.status).toBe(503);expect(uncertain.headers['set-cookie']).toBeUndefined();expect(uncertain.body.data?.token).toBeUndefined();
    expect(db.data.refreshSessions).toHaveLength(1);
    expect(db.data.refreshSessions![0].digest).not.toBe(oldDigest);
    expect((await request(app).post('/api/auth/refresh').set('Cookie',first)).status).toBe(401);
   }finally{db.data=original;}
 });
 it('keeps API credentials encrypted, write-only and Root-only; sends exact approved text to the provider mock',async()=>{
   const original=db.data;db.data={...original,users:[root,delegate,student],smsSettings:undefined,smsHistory:[],auditLogs:[]};
   vi.stubEnv('ROOT_OWNER_MOBILE',rootMobile);vi.stubEnv('SMS_CONFIG_ENCRYPTION_KEY','synthetic-encryption-test-material');
   vi.stubEnv('NIAZPARDAZ_API_KEY','');vi.stubEnv('NIAZPARDAZ_SMS_API_KEY','');
   vi.spyOn(db,'save').mockImplementation(()=>{});
   const key='synthetic-provider-key';
   try{
    const sealed=sealSmsKey(key);expect(sealed).not.toContain(key);expect(openSmsKey(sealed)).toBe(key);const pieces=sealed.split('.');pieces[2]=(pieces[2][0]==='A'?'B':'A')+pieces[2].slice(1);expect(openSmsKey(pieces.join('.'))).toBe('');
    const config={mode:'niazpardaz',senderLine:'5000249',otpTemplate:'کد ورود: {code}',otpApproved:true,announcementTemplate:'اطلاعیه آزمایشی دانشگاه',announcementApproved:true,inviteTemplate:'نام کاربری {mobile} رمز موقت {password}',inviteApproved:true,apiKey:key};
    const endpoint='/api/sms-center/settings',auth='Bearer '+generateToken(root);
    expect((await request(app).put(endpoint).set('Authorization','Bearer '+generateToken(delegate)).send(config)).status).toBe(403);
    const saved=await request(app).put(endpoint).set('Authorization',auth).send(config);
    expect(saved.status).toBe(200);expect(JSON.stringify(saved.body)).not.toContain(key);expect(JSON.stringify(saved.body)).not.toContain('encryptedApiKey');
    expect(db.data.smsSettings?.encryptedApiKey).not.toBe(key);expect(smsReadiness().announcementReady).toBe(true);
    expect(validateSmsTemplate('کد تأیید: {code} اعتبار ۵ دقیقه')).toBe(false);
    const mock=vi.fn().mockResolvedValue(new Response(JSON.stringify({success:true,result:{resultCode:0,batchSmsId:42}}),{status:200}));
    vi.stubGlobal('fetch',mock);
    expect(await sendApprovedBatch([mobile],config.announcementTemplate)).toMatchObject({status:'ACCEPTED',providerResultCode:0});
    const [url,options]=mock.mock.calls[0];
    expect(url).toBe('https://login.niazpardaz.ir/api/v2/RestWebApi/SendBatchSms');
    expect(options.headers['X-API-Key']).toBe(key);
    expect(JSON.parse(options.body)).toEqual({fromNumber:config.senderLine,messageContent:config.announcementTemplate,toNumbers:mobile,isFlash:false,sendDelay:0});
    mock.mockResolvedValue(new Response(JSON.stringify({success:true,result:{resultCode:0,batchSmsId:43}}),{status:200}));
    await sendOtpSms(mobile,'123456','login');
    expect(db.data.smsHistory?.at(-1)).toMatchObject({purpose:'login',status:'ACCEPTED',providerBatchId:'43'});
    expect(JSON.stringify(db.data.smsHistory)).not.toContain('123456');
    expect(JSON.stringify(db.data.smsHistory)).not.toContain(mobile);
    const history=await request(app).get('/api/sms-center/history').set('Authorization',auth);
    expect(history.status).toBe(200);
    expect(history.body.data[0]).toMatchObject({purpose:'login',status:'ACCEPTED'});
    for(const field of ['recipientHash','providerBatchId','providerAccountRevision'])expect(history.body.data[0]).not.toHaveProperty(field);
    const row=db.data.smsHistory!.at(-1)!;
    expect(history.body.data[0].reportAvailable).toBe(true);
    expect((await request(app).post('/api/sms-center/history/'+row.id+'/delivery').set('Authorization','Bearer '+generateToken(delegate))).status).toBe(403);
    const lookup=vi.fn().mockResolvedValue(new Map([[row.recipientHash,1]]));
    expect(await reconcileIndividualDelivery('missing',lookup)).toMatchObject({ok:false,status:404});expect(lookup).not.toHaveBeenCalled();
    expect(await reconcileIndividualDelivery(row.id,lookup)).toEqual({ok:true,matched:true});
    expect(publicSmsHistory()[0]).toMatchObject({deliveryStatus:1,status:'ACCEPTED'});
    expect(await reconcileIndividualDelivery(row.id,lookup)).toMatchObject({ok:false,status:429});
    db.data.smsSettings!.senderLine='5000999';
    expect(publicSmsHistory()[0].reportAvailable).toBe(false);
    expect(await reconcileIndividualDelivery(row.id,lookup)).toMatchObject({ok:false,status:409});
    db.data.smsSettings!.senderLine=config.senderLine;
    mock.mockResolvedValue(new Response(JSON.stringify({success:true,result:{resultCode:18}}),{status:200}));
    expect(await sendApprovedBatch([mobile],config.announcementTemplate)).toMatchObject({status:'FAILED',providerResultCode:18});
   }finally{db.data=original;}
 });
});


describe('refresh identity binding and explicit logout after bearer expiry',()=>{
 function fixture(){
  const original=db.data,owner={...student,sessionVersion:0},peer={...delegate,sessionVersion:0};
  const raw=randomBytes(32).toString('base64url'),other=randomBytes(32).toString('base64url');
  const row=(userId:string,token:string)=>({digest:createHash('sha256').update(token).digest('hex'),userId,sessionVersion:0,expiresAt:Date.now()+86400000});
  db.data={...original,users:[owner,peer],refreshSessions:[row(owner.id,raw),row(peer.id,other)],auditLogs:[]};
  const token=(id=owner.id,sv=0,secret=process.env.JWT_SECRET!)=>jwt.sign({id,sv},secret,{expiresIn:-1});
  vi.stubEnv('DARSCHYN_ACCESS_MODE','multiuser');
  const save=vi.spyOn(db,'save').mockImplementation(()=>{});
  return {owner,peer,token,own:'vahedchi_refresh='+raw,other:'vahedchi_refresh='+other,save,restore:()=>{db.data=original;}};
 }
 it('binds a supplied signed bearer to the refresh account and session version before any mutation',async()=>{
  const f=fixture();
  try{
   const before=JSON.stringify(db.data.refreshSessions);
   const endpoint='/api/auth/refresh';
   for(const [token,cookieValue] of [[f.token(),f.other],[f.token(f.peer.id),f.own],[f.token(f.owner.id,1),f.own],[f.token(f.owner.id,0,'synthetic-wrong-signature'),f.own],['malformed',f.own],[generateToken(f.peer),f.own]]){
    const denied=await request(app).post(endpoint).set('Authorization','Bearer '+token).set('Cookie',cookieValue);
    expect(denied.status).toBe(401);expect(denied.headers['set-cookie']).toBeUndefined();expect(denied.body.data).toBeUndefined();
   }
   expect(f.save).not.toHaveBeenCalled();expect(JSON.stringify(db.data.refreshSessions)).toBe(before);
   const renewed=await request(app).post(endpoint).set('Authorization','Bearer '+f.token()).set('Cookie',f.own);
   expect(renewed.status).toBe(200);expect(renewed.body.data.user.id).toBe(f.owner.id);
   expect((await request(app).post(endpoint).set('Authorization','Bearer '+f.token()).set('Cookie',f.own)).status).toBe(401);
   const peer=await request(app).post(endpoint).set('Cookie',f.other);
   expect(peer.status).toBe(200);expect(peer.body.data.user.id).toBe(f.peer.id);
  }finally{f.restore();}
 });
 it('accepts a current signed matching bearer while refusing obsolete session versions after rotation',async()=>{
  const f=fixture();
  try{
   f.owner.sessionVersion=2;db.data.refreshSessions![0].sessionVersion=2;
   const invalid=await request(app).post('/api/auth/refresh').set('Authorization','Bearer '+f.token()).set('Cookie',f.own);
   expect(invalid.status).toBe(401);expect(invalid.headers['set-cookie']).toBeUndefined();expect(f.save).not.toHaveBeenCalled();
   const renewed=await request(app).post('/api/auth/refresh').set('Authorization','Bearer '+generateToken(f.owner)).set('Cookie',f.own);
   expect(renewed.status).toBe(200);expect(renewed.body.data.user.id).toBe(f.owner.id);
   expect(db.data.refreshSessions?.find(row=>row.userId===f.owner.id)?.sessionVersion).toBe(2);
  }finally{f.restore();}
 });
 it('revokes an expired signed bearer only with its matching live cookie, without issuing credentials',async()=>{
  const f=fixture();
  try{
   const stale=f.token(),auth='Bearer '+stale;
   expect((await request(app).get('/api/auth/me').set('Authorization',auth).set('Cookie',f.own)).status).toBe(401);
   const live=generateToken(f.owner);
   const out=await request(app).post('/api/auth/logout').set('Authorization',auth).set('Cookie',f.own);
   expect(out.status).toBe(200);expect(out.headers['cache-control']).toContain('no-store');
   expect(out.body.data?.token).toBeUndefined();expect(cookie(out)).toBe('vahedchi_refresh=');
   expect(f.owner.sessionVersion).toBe(1);expect(db.data.refreshSessions?.map(s=>s.userId)).toEqual([f.peer.id]);
   expect((await request(app).post('/api/auth/refresh').set('Cookie',f.own)).status).toBe(401);
   expect((await request(app).get('/api/auth/me').set('Authorization','Bearer '+live)).status).toBe(401);
   expect((await request(app).post('/api/auth/refresh').set('Cookie',f.other)).status).toBe(200);
  }finally{f.restore();}
 });
 it('rejects foreign, missing, duplicate, stale and forged credentials without mutating either account',async()=>{
  const f=fixture();
  try{
   for(const [token,cookieValue] of [[f.token(),f.other],[f.token(),''],[f.token(),f.own+'; '+f.own],[f.token(f.owner.id,1),f.own],[f.token(f.owner.id,0,'synthetic-wrong-signature'),f.own]]){
    const res=await request(app).post('/api/auth/logout').set('Authorization','Bearer '+token).set('Cookie',cookieValue);
    expect(res.status).toBe(401);expect(res.headers['set-cookie']).toBeUndefined();
   }
   expect((await request(app).post('/api/auth/logout').set('Cookie',f.own)).status).toBe(401);
   expect(f.save).not.toHaveBeenCalled();expect(f.owner.sessionVersion).toBe(0);expect(f.peer.sessionVersion).toBe(0);expect(db.data.refreshSessions).toHaveLength(2);
  }finally{f.restore();}
 });
 it('denies expired, revoked or inactive refresh identities and owner-only violations',async()=>{
  const f=fixture();
  try{
   const row=db.data.refreshSessions![0],expiry=row.expiresAt;
   const call=()=>request(app).post('/api/auth/logout').set('Authorization','Bearer '+f.token()).set('Cookie',f.own);
   row.expiresAt=Date.now()-1;expect((await call()).status).toBe(401);row.expiresAt=expiry;
   f.owner.sessionVersion=1;expect((await call()).status).toBe(401);f.owner.sessionVersion=0;
   f.owner.deactivatedAt=new Date().toISOString();expect((await call()).status).toBe(401);delete f.owner.deactivatedAt;
   vi.stubEnv('DARSCHYN_ACCESS_MODE','owner_only');expect((await call()).status).toBe(401);
   expect(f.save).not.toHaveBeenCalled();expect(db.data.auditLogs).toHaveLength(0);
  }finally{f.restore();}
 });
 it('restores refresh rows and session version only before replacement and reports uncertain late saves',async()=>{
  const f=fixture();
  try{
   const call=()=>request(app).post('/api/auth/logout').set('Authorization','Bearer '+f.token()).set('Cookie',f.own);
   f.save.mockImplementationOnce(()=>{throw Error('synthetic private storage failure');});
   const failed=await call();expect(failed.status).toBe(503);expect(failed.headers['set-cookie']).toBeUndefined();
   expect(f.owner.sessionVersion).toBe(0);expect(db.data.refreshSessions).toHaveLength(2);expect(db.auditLogs).toHaveLength(0);
   f.save.mockImplementationOnce(callback=>{callback?.();throw Error('synthetic late flush');});
   const uncertain=await call();expect(uncertain.status).toBe(503);expect(uncertain.headers['set-cookie']).toBeUndefined();
   expect(f.owner.sessionVersion).toBe(1);expect(db.data.refreshSessions?.map(s=>s.userId)).toEqual([f.peer.id]);expect(db.auditLogs).toHaveLength(1);
   expect((await call()).status).toBe(401);
  }finally{f.restore();}
 });
 it('password change removes old refresh rows and preserves another account on success or failure',async()=>{
  const f=fixture();
  try{
   const auth='Bearer '+generateToken(f.owner);
   const call=()=>request(app).post('/api/auth/change-password').set('Authorization',auth).set('Cookie',f.own).send({currentPassword:password,newPassword:'synthetic-changed-password'});
   f.save.mockImplementationOnce(()=>{throw Error('synthetic save failure');});
   expect((await call()).status).toBe(500);expect(db.data.refreshSessions).toHaveLength(2);expect(f.owner.sessionVersion).toBe(0);
   const changed=await call();expect(changed.status).toBe(200);expect(f.owner.sessionVersion).toBe(1);
   expect(db.data.refreshSessions).toHaveLength(2);expect(db.data.refreshSessions?.find(row=>row.userId===f.owner.id)?.sessionVersion).toBe(1);
   expect((await request(app).post('/api/auth/refresh').set('Cookie',f.own)).status).toBe(401);
   expect((await request(app).post('/api/auth/refresh').set('Cookie',f.other)).status).toBe(200);
  }finally{f.restore();}
 });
 it('verified password recovery removes only the affected refresh rows and keeps rollback atomic',async()=>{
  const f=fixture();
  try{
   const originalChallenges=db.data.otpChallenges;
   db.data.otpChallenges=[{id:'synthetic-refresh-recovery',mobile:f.owner.mobile,purpose:'password_recovery',hashedOtp:bcrypt.hashSync('000001',4),createdAt:Date.now()-1000,expiresAt:Date.now()+120000,attempts:0,consumedAt:Date.now()-500}];
   const call=()=>request(app).post('/api/auth/recover-password').send({mobile:f.owner.mobile,newPassword:'synthetic-recovered-password',otpChallengeId:'synthetic-refresh-recovery'});
   f.save.mockImplementationOnce(()=>{throw Error('synthetic recovery save failure');});
   expect((await call()).status).toBe(500);expect(f.owner.sessionVersion).toBe(0);
   expect(db.data.refreshSessions).toHaveLength(2);expect(db.data.otpChallenges[0].recoveredAt).toBeUndefined();
   const saved=await call();expect(saved.status).toBe(200);expect(f.owner.sessionVersion).toBe(1);
   expect(db.data.refreshSessions?.map(row=>row.userId)).toEqual([f.peer.id]);
   expect((await request(app).post('/api/auth/refresh').set('Cookie',f.own)).status).toBe(401);
   expect((await request(app).post('/api/auth/refresh').set('Cookie',f.other)).status).toBe(200);
   db.data.otpChallenges=originalChallenges;
  }finally{f.restore();}
 });
});
