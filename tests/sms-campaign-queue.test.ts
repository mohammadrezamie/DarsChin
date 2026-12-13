import {beforeAll,beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {db,type DatabaseSchema} from '../server/db/database';
import {announcementAudience,announcementRevision,announcementFingerprint,enqueueAnnouncement,dispatchAnnouncementBatch,cancelCampaign,publicCampaigns} from '../server/sms/queue';
import {otpPattern,smsReadiness,sendApprovedBatch} from '../server/sms/service';
import type {User} from '../src/types';
let original:DatabaseSchema;
const daytime=Date.parse('2026-12-13T08:00:00Z');
const user=(n:number):User=>({id:'synthetic-user-'+String(n).padStart(4,'0'),mobile:'099000'+String(n).padStart(5,'0'),name:'Synthetic user',roles:['student'],mobileVerifiedAt:new Date(0).toISOString(),createdAt:new Date(0).toISOString()});
const enqueue=()=>enqueueAnnouncement('students',announcementFingerprint(announcementAudience('students'),announcementRevision()),'usr-super');
beforeAll(async()=>{await db.init(true)});
beforeEach(()=>{
 original=db.data;db.data={...original,users:Array.from({length:101},(_,i)=>user(i+1)),auditLogs:[],smsCampaigns:[],smsSettings:{mode:'niazpardaz',senderLine:'50001234',otpTemplate:'کد ورود شما: {code}',otpApproved:true,announcementTemplate:'اطلاعیه آزمایشی دانشگاه',announcementApproved:true}};
 vi.stubEnv('NIAZPARDAZ_API_KEY','synthetic-key-for-queue');vi.spyOn(db,'save').mockImplementation(()=>{});
});
afterEach(()=>{db.data=original;vi.restoreAllMocks();vi.unstubAllEnvs();});
describe('durable SMS campaigns',()=>{
 it('queues over 100 verified recipients, reserves before transport, and cancels pending only',async()=>{
  const result=enqueue();expect(result.ok).toBe(true);if(!result.ok)throw Error('enqueue');
  expect(result.campaign.recipients).toHaveLength(101);expect(JSON.stringify(result.campaign)).not.toContain(db.users[0].mobile);
  expect(enqueue().ok).toBe(false);
  const transport=vi.fn<typeof sendApprovedBatch>().mockImplementation(async numbers=>{
    expect(result.campaign.recipients.filter(r=>r.status==='DISPATCHING')).toHaveLength(40);
    expect(numbers).toHaveLength(40);return {status:'ACCEPTED',providerResultCode:0,providerBatchId:'42'};
  });
  await dispatchAnnouncementBatch(daytime,transport);expect(transport).toHaveBeenCalledTimes(1);
  expect(publicCampaigns()[0].counts).toEqual({ACCEPTED:40,PENDING:61});
  expect(cancelCampaign(result.campaign.id,'usr-super').ok).toBe(true);
  await dispatchAnnouncementBatch(daytime,transport);expect(transport).toHaveBeenCalledTimes(1);
  expect(publicCampaigns()[0].counts.CANCELLED).toBe(61);
 });
 it('pauses changed configuration and skips changed recipients',async()=>{
  const result=enqueue();if(!result.ok)throw Error('enqueue');
  const transport=vi.fn<typeof sendApprovedBatch>().mockResolvedValue({status:'FAILED',providerResultCode:18});
  db.data.smsSettings!.announcementTemplate='تغییر متن اطلاعیه';
  await dispatchAnnouncementBatch(daytime,transport);expect(transport).not.toHaveBeenCalled();
  expect(publicCampaigns()[0].configurationChanged).toBe(true);
  db.data.smsSettings!.announcementTemplate='اطلاعیه آزمایشی دانشگاه';db.users[0].mobile='09900099999';
  await dispatchAnnouncementBatch(daytime,transport);expect(transport).toHaveBeenCalledTimes(1);
  expect(result.campaign.recipients[0].status).toBe('SKIPPED');
  expect(publicCampaigns()[0].counts.FAILED).toBe(40);
 });
 it('does not contact provider after failed reservation or retry unknown outcomes',async()=>{
  const result=enqueue();if(!result.ok)throw Error('enqueue');
  const transport=vi.fn<typeof sendApprovedBatch>().mockResolvedValue({status:'UNCERTAIN'});
  vi.mocked(db.save).mockImplementationOnce(()=>{throw Error('synthetic disk failure')});
  await expect(dispatchAnnouncementBatch(daytime,transport)).rejects.toThrow();
  expect(transport).not.toHaveBeenCalled();expect(publicCampaigns()[0].counts.PENDING).toBe(101);
  await dispatchAnnouncementBatch(daytime,transport);
  expect(publicCampaigns()[0].counts.UNCERTAIN).toBe(40);
  result.campaign.recipients[40].status='DISPATCHING';result.campaign.recipients[40].attemptedAt=daytime;
  await dispatchAnnouncementBatch(Date.parse('2026-12-13T23:00:00Z'),transport);
  expect(result.campaign.recipients[40].status).toBe('UNCERTAIN');expect(transport).toHaveBeenCalledTimes(1);
 });
 it('keeps dedicated unapproved recovery template closed without disabling approved login',()=>{
  db.data.smsSettings!.purposeTemplates={password_recovery:{text:'کد بازیابی شما: {code}',approved:false}};
  expect(otpPattern('login').approved).toBe(true);expect(otpPattern('password_recovery').approved).toBe(false);
  expect(smsReadiness().purposes).toMatchObject({login:true,registration:true,password_recovery:false});
 });
});
