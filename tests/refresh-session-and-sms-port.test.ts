import {afterEach,beforeAll,describe,expect,it,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
import bcrypt from 'bcryptjs';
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
