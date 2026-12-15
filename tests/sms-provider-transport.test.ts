import {afterEach,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import crypto from 'node:crypto';
import {NiazpardazSmsClient} from 'niazpardazsms';
import {db,type DatabaseSchema} from '../server/db/database';
import {lookupBatchDelivery,sendApprovedBatch,recordSmsDelivery,reconcileIndividualDelivery,smsProviderAccountRevision} from '../server/sms/service';
import {MAX_SMS_RESPONSE_BYTES,SMS_PROVIDER_TIMEOUT_MS,postSmsProvider} from '../server/sms/provider-response';
const mobile='09900000001',peer='09900000002',key='synthetic-provider-contract';
const hash=(value:string)=>crypto.createHash('sha256').update(value).digest('hex');
const envelope=(numbers:unknown[],deliveryStatus:unknown[])=>({success:true,result:{resultCode:0,numbers,deliveryStatus}});
const json=(value:unknown)=>new Response(JSON.stringify(value),{status:200,headers:{'content-type':'application/json'}});
let original:DatabaseSchema;
beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
 original=db.data;db.data={...original,smsHistory:[],smsSettings:{mode:'niazpardaz',senderLine:'50001234',otpTemplate:'کد ورود: {code}',otpApproved:true}};
 vi.stubEnv('NIAZPARDAZ_API_KEY',key);vi.spyOn(db,'save').mockImplementation(()=>{});
});
afterEach(()=>{db.data=original;vi.restoreAllMocks();vi.unstubAllEnvs();vi.unstubAllGlobals();vi.useRealTimers();});
describe('bounded Niazpardaz report transport',()=>{
 it('matches the installed SDK wire contract without using its unbounded body reader',async()=>{
  const reply=envelope([mobile,peer],[2,1]);
  const mock=vi.fn().mockImplementation(async()=>json(reply));vi.stubGlobal('fetch',mock);
  const old=await new NiazpardazSmsClient(key,{timeout:12000}).getBatchDelivery(42,1,100);
  expect(old.resultCode).toBe(0);
  expect(await lookupBatchDelivery('42')).toEqual(new Map([[hash(mobile),2],[hash(peer),1]]));
  expect(mock).toHaveBeenCalledTimes(2);
  const [sdkUrl,sdkInit]=mock.mock.calls[0], [url,init]=mock.mock.calls[1];
  expect(url).toBe('https://login.niazpardaz.ir/api/v2/RestWebApi/GetBatchDelivery');
  expect(url).toBe(sdkUrl);expect(init.method).toBe(sdkInit.method);
  expect(JSON.parse(init.body)).toEqual({batchSmsId:42,index:1,count:100});
  expect(JSON.parse(init.body)).toEqual(JSON.parse(sdkInit.body));
  expect(init.headers['X-API-Key']).toBe(sdkInit.headers['X-API-Key']);
  expect(init).toMatchObject({redirect:'error',credentials:'omit',cache:'no-store'});
 });
 it('rejects invalid IDs, log mode and missing credentials before network access',async()=>{
  const mock=vi.fn();vi.stubGlobal('fetch',mock);
  for(const id of ['0','01','-1','1e3','1234567890123456'])await expect(lookupBatchDelivery(id)).rejects.toThrow('SMS_REPORT_NOT_READY');
  db.data.smsSettings!.mode='log';await expect(lookupBatchDelivery('42')).rejects.toThrow('SMS_REPORT_NOT_READY');
  db.data.smsSettings!.mode='niazpardaz';db.data.smsSettings!.encryptedApiKey='';
  await expect(lookupBatchDelivery('42')).rejects.toThrow('SMS_REPORT_NOT_READY');
  expect(mock).not.toHaveBeenCalled();
 });
 it('rejects unsuccessful or malformed envelopes and excessive or mismatched arrays',async()=>{
  const cases=[null,[],{success:'true',result:{resultCode:0,numbers:[],deliveryStatus:[]}}, {success:false,result:{resultCode:0,numbers:[],deliveryStatus:[]}},
   {success:true,result:{resultCode:-3,numbers:[],deliveryStatus:[]}},envelope([mobile],[]),envelope(Array(101).fill(mobile),Array(101).fill(1))];
  for(const item of cases){
   const mock=vi.fn().mockResolvedValue(json(item));vi.stubGlobal('fetch',mock);
   await expect(lookupBatchDelivery('42')).rejects.toThrow('SMS_REPORT_UNAVAILABLE');expect(mock).toHaveBeenCalledTimes(1);
  }
 });
 it('drops ambiguous normalized recipients even when one duplicate status is malformed',async()=>{
  const mock=vi.fn().mockResolvedValue(json(envelope([mobile,'+98'+mobile.slice(1),[peer],peer,'09900000003','09900000004'],[1,'invalid',9,2,1.5,0])));
  vi.stubGlobal('fetch',mock);
  expect(await lookupBatchDelivery('42')).toEqual(new Map([[hash(peer),2],[hash('09900000004'),0]]));
 });
 it('bounds response size, rejects malformed UTF-8/JSON and sanitizes transport errors',async()=>{
  for(const response of [
   new Response('x'.repeat(MAX_SMS_RESPONSE_BYTES+1)),
   new Response('{}',{headers:{'content-length':String(MAX_SMS_RESPONSE_BYTES+1)}}),
   new Response(new Uint8Array([0xc3,0x28])),
   new Response('{broken'),
   new Response('private-provider-error',{status:503}),
  ]){
   const mock=vi.fn().mockResolvedValue(response);vi.stubGlobal('fetch',mock);
   await expect(lookupBatchDelivery('42')).rejects.toThrow(/^SMS_PROVIDER_UNAVAILABLE$/);
   expect(mock).toHaveBeenCalledTimes(1);
  }
  vi.stubGlobal('fetch',vi.fn().mockRejectedValue(Error('synthetic-secret-provider-detail')));
  await expect(lookupBatchDelivery('42')).rejects.toThrow(/^SMS_PROVIDER_UNAVAILABLE$/);
 });
 it('keeps the abort deadline active during body reading, for both send and report',async()=>{
  vi.useFakeTimers();
  for(const endpoint of ['SendBatchSms','GetBatchDelivery'] as const){
   let activeSignal:AbortSignal|undefined;
   const mock=vi.fn(async(_url:string,init:RequestInit)=>{
    activeSignal=init.signal!;
    return new Response(new ReadableStream({start(controller){
     activeSignal!.addEventListener('abort',()=>controller.error(Error('synthetic delayed body')),{once:true});
    }}));
   });
   vi.stubGlobal('fetch',mock);
   const request=postSmsProvider(endpoint,key,{});
   const observed=expect(request).rejects.toThrow(/^SMS_PROVIDER_UNAVAILABLE$/);
   await vi.advanceTimersByTimeAsync(SMS_PROVIDER_TIMEOUT_MS-1);
   expect(activeSignal?.aborted).toBe(false);
   await vi.advanceTimersByTimeAsync(1);
   await observed;expect(activeSignal?.aborted).toBe(true);expect(mock).toHaveBeenCalledTimes(1);
  }
 });
 it('keeps uncertain send semantics and refuses invalid endpoint values before fetch',async()=>{
  const mock=vi.fn().mockRejectedValue(Error('synthetic transport issue'));vi.stubGlobal('fetch',mock);
  await expect(sendApprovedBatch([mobile],'اطلاعیه آزمایشی')).resolves.toEqual({status:'UNCERTAIN'});
  expect(mock).toHaveBeenCalledTimes(1);
  await expect(postSmsProvider('https://example.invalid' as 'SendBatchSms',key,{})).rejects.toThrow('SMS_REQUEST_INVALID');
  expect(mock).toHaveBeenCalledTimes(1);
 });
 it('does not persist a late report when its history batch or recipient identity changes',async()=>{
  for(const [index,field] of ['providerBatchId','recipientHash'].entries()){
   const batch=String(97001+index);
   const row=recordSmsDelivery({recipient:mobile,purpose:'login',provider:'niazpardaz',status:'ACCEPTED',providerBatchId:batch,providerAccountRevision:smsProviderAccountRevision()});
   const lookup=vi.fn(async()=>{
    if(field==='providerBatchId')row.providerBatchId='98000';else row.recipientHash=hash(peer);
    return new Map([[hash(mobile),1],[hash(peer),2]]);
   });
   expect(await reconcileIndividualDelivery(row.id,lookup)).toMatchObject({ok:false,status:409});
   expect(row.deliveryStatus).toBeUndefined();expect(row.deliveryCheckedAt).toBeUndefined();
  }
 });
});
