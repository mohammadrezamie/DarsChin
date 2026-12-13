import crypto from 'node:crypto';
import {db} from '../db/database';
import {persistSmsMutation,smsMutationVisible} from './persistence';
import {normalizeIranianMobile} from '../auth/normalize-mobile';
import {smsConfiguration,smsReadiness,smsApiKey,sendApprovedBatch,lookupBatchDelivery,smsReportContext} from './service';
import {admitDeliveryReport,validReportBatch,validDeliveryStatus,withinReportWindow,reportRecentlyChecked} from './report-policy';
type Audience='students'|'staff'|'all';
type Recipient={userId:string;mobileHash:string;status:'PENDING'|'DISPATCHING'|'ACCEPTED'|'FAILED'|'UNCERTAIN'|'SKIPPED'|'CANCELLED';attemptedAt?:number;providerResultCode?:number;providerBatchId?:string;deliveryStatus?:number;deliveryCheckedAt?:string};
export type SmsCampaign={id:string;createdBy:string;createdAt:string;audience:Audience;fingerprint:string;revision:string;pausedReason?:'provider-rejected'|'uncertain';recipients:Recipient[]};
const hash=(v:string)=>crypto.createHash('sha256').update(v).digest('hex');
const rows=()=>db.data.smsCampaigns??[];
const DAY=86400000;
function eligible(u:typeof db.users[number],audience:Audience){
 return u.id!=='usr-super'&&!!u.mobileVerifiedAt&&!u.deactivatedAt&&!u.mustChangePassword&&(!u.staffAccessRequest||u.staffAccessRequest.status==='approved')&&(audience==='all'||(audience==='students'?u.roles.includes('student'):u.roles.includes('admin')));
}
export function announcementAudience(audience:Audience):Recipient[]{
 const seen=new Set<string>(),result:Recipient[]=[];
 for(const user of [...db.users].sort((a,b)=>a.id.localeCompare(b.id))){
  const mobile=normalizeIranianMobile(user.mobile);
  if(!eligible(user,audience)||!/^09\d{9}$/.test(mobile)||seen.has(mobile))continue;
  seen.add(mobile);result.push({userId:user.id,mobileHash:hash(mobile),status:'PENDING'});
 }
 return result;
}
// The approval, exact wording, sender and credential identity are bound to a campaign.
// No credential or rendered message is persisted in the queue.
export function announcementRevision(){
 const cfg=smsConfiguration();
 return hash(JSON.stringify([cfg.mode,cfg.senderLine,cfg.announcementTemplate,cfg.announcementApproved,hash(smsApiKey())]));
}
export function announcementFingerprint(recipients:Recipient[],revision:string){
 return hash(JSON.stringify([revision,recipients.map(r=>[r.userId,r.mobileHash])]));
}
type Refusal={ok:false;status:number;error:string};
const refuse=(status:number,error:string):Refusal=>({ok:false,status,error});
export function enqueueAnnouncement(audience:Audience,fingerprint:string,actor:string):Refusal|{ok:true;campaign:SmsCampaign}{
 const recipients=announcementAudience(audience),revision=announcementRevision();
 if(!smsReadiness().announcementReady||recipients.length<1||recipients.length>2000||announcementFingerprint(recipients,revision)!==fingerprint)return refuse(409,'الگو یا گیرندگان تغییر کرده یا آماده نیستند؛ دوباره پیش‌نمایش بگیرید.');
 const existing=rows(),now=Date.now();
 if(existing.some(c=>c.fingerprint===fingerprint&&(c.recipients.some(r=>r.status==='PENDING'||r.status==='DISPATCHING')||now-Date.parse(c.createdAt)<600000)))return refuse(409,'ارسال مشابه در صف است یا اخیراً ثبت شده است.');
 if(existing.reduce((sum,c)=>sum+c.recipients.filter(r=>r.status==='PENDING'||r.status==='DISPATCHING').length,0)+recipients.length>10000)return refuse(409,'ظرفیت صف تکمیل شده است.');
 // Preserve recent and unresolved work, bound terminal history.
 const keep=existing.filter(c=>now-Date.parse(c.createdAt)<7*DAY||c.recipients.some(r=>r.status==='PENDING'||r.status==='DISPATCHING'));
 if(keep.length>=200)return refuse(409,'ظرفیت گزارش‌های ارسال تکمیل شده است.');
 const campaign:SmsCampaign={id:'campaign-'+crypto.randomUUID(),createdBy:actor,createdAt:new Date(now).toISOString(),audience,fingerprint,revision,recipients};
 const previous=db.data.smsCampaigns,count=db.auditLogs.length;
 db.data.smsCampaigns=[...keep,campaign];
 db.auditLogs.push({id:'sms-'+crypto.randomUUID(),adminId:actor,action:'SMS_CAMPAIGN_QUEUED',entityType:'SMS',entityId:campaign.id,details:String(recipients.length),createdAt:campaign.createdAt});
 try{persistSmsMutation(()=>{db.data.smsCampaigns=previous;db.auditLogs.splice(count);});}catch(e){return refuse(503,smsMutationVisible(e)?'ثبت صف هنوز قطعی نیست؛ پیش از ارسال مجدد، فهرست صف‌ها را بررسی کنید.':'صف ذخیره نشد.');}
 return {ok:true,campaign};
}
export function publicCampaigns(){
 const revision=announcementRevision(),context=smsReportContext(),now=Date.now();
 return rows().slice(-100).reverse().map(c=>{
  const counts:Record<string,number>={},eligibleBatches=new Map<string,boolean>();
  for(const r of c.recipients){
   counts[r.status]=(counts[r.status]??0)+1;
   if(r.status==='ACCEPTED'&&validReportBatch(r.providerBatchId))eligibleBatches.set(r.providerBatchId,(eligibleBatches.get(r.providerBatchId)??true)&&withinReportWindow(r.attemptedAt??NaN,now));
  }
  return {id:c.id,createdAt:c.createdAt,audience:c.audience,total:c.recipients.length,counts,pausedReason:c.pausedReason,configurationChanged:c.revision!==revision,reportBatches:context.ready&&c.revision===revision?[...eligibleBatches].filter(([,eligible])=>eligible).map(([batch])=>batch):[],deliveryCounts:c.recipients.reduce((out,r)=>{if(r.deliveryStatus!==undefined)out[String(r.deliveryStatus)]=(out[String(r.deliveryStatus)]??0)+1;return out;},{} as Record<string,number>)};
 });
}
export function cancelCampaign(id:string,actor:string):Refusal|{ok:true}{
 const c=rows().find(x=>x.id===id);if(!c)return refuse(404,'ارسال یافت نشد.');
 const pending=c.recipients.filter(r=>r.status==='PENDING');if(!pending.length)return refuse(409,'ارسال در انتظار وجود ندارد.');
 const count=db.auditLogs.length;for(const r of pending)r.status='CANCELLED';
 db.auditLogs.push({id:'sms-'+crypto.randomUUID(),adminId:actor,action:'SMS_CAMPAIGN_CANCELLED',entityType:'SMS',entityId:c.id,details:String(pending.length),createdAt:new Date().toISOString()});
 try{persistSmsMutation(()=>{for(const r of pending)r.status='PENDING';db.auditLogs.splice(count);});}catch(e){return refuse(503,smsMutationVisible(e)?'وضعیت لغو هنوز قطعی نیست؛ فهرست صف‌ها را بررسی کنید.':'لغو ذخیره نشد.');}
 return {ok:true};
}
let running=false;
export async function dispatchAnnouncementBatch(now=Date.now(),send=sendApprovedBatch){
 if(running)return;running=true;
 try{
  // Any persisted in-flight claim left by a crashed process is ambiguous. Never retry.
  const interrupted=rows().flatMap(c=>c.recipients.filter(r=>r.status==='DISPATCHING'));
  if(interrupted.length){const affected=rows().filter(c=>c.recipients.some(r=>r.status==='DISPATCHING'));const prior=affected.map(c=>c.pausedReason);for(const c of affected)c.pausedReason='uncertain';for(const r of interrupted)r.status='UNCERTAIN';persistSmsMutation(()=>{for(const r of interrupted)r.status='DISPATCHING';affected.forEach((c,i)=>c.pausedReason=prior[i]);});}
  if(!smsReadiness().announcementReady)return;
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tehran',hour:'2-digit',hourCycle:'h23'}).format(new Date(now)));
  if(hour>=22||hour<8)return;
  const attempted=rows().flatMap(c=>c.recipients).filter(r=>r.attemptedAt!==undefined&&now-r.attemptedAt<DAY).length;
  const limit=Math.min(40,1000-attempted);if(limit<=0)return;
  const revision=announcementRevision(),c=rows().find(c=>!c.pausedReason&&c.revision===revision&&c.recipients.some(r=>r.status==='PENDING'));
  if(!c)return;
  const selected:Recipient[]=[],numbers:string[]=[],skipped:Recipient[]=[];
  for(const r of c.recipients){
   if(r.status!=='PENDING')continue;
   const user=db.users.find(u=>u.id===r.userId),mobile=user?normalizeIranianMobile(user.mobile):'';
   if(!user||!eligible(user,c.audience)||hash(mobile)!==r.mobileHash){r.status='SKIPPED';skipped.push(r);continue;}
   r.status='DISPATCHING';r.attemptedAt=now;selected.push(r);numbers.push(mobile);if(selected.length>=limit)break;
  }
  persistSmsMutation(()=>{for(const r of [...selected,...skipped]){r.status='PENDING';delete r.attemptedAt;}});
  if(!selected.length)return;
  // Reserve before network access. Even if persistence of the outcome fails, do not resend.
  let result:Awaited<ReturnType<typeof sendApprovedBatch>>;
  try{result=await send(numbers,smsConfiguration().announcementTemplate||'');}catch{result={status:'UNCERTAIN'};}
  const beforeOutcome=selected.map(r=>({...r})),previousPause=c.pausedReason;
  for(const r of selected){r.status=result.status;r.providerResultCode='providerResultCode' in result?result.providerResultCode:undefined;if('providerBatchId' in result)r.providerBatchId=result.providerBatchId;}
  if(result.status!=='ACCEPTED')c.pausedReason=result.status==='FAILED'?'provider-rejected':'uncertain';
  persistSmsMutation(()=>{selected.forEach((r,i)=>{r.status=beforeOutcome[i].status;r.providerResultCode=beforeOutcome[i].providerResultCode;r.providerBatchId=beforeOutcome[i].providerBatchId;});c.pausedReason=previousPause;});
 }finally{running=false;}
}

/** Explicit Root read-only reconciliation; never calls send. */
export async function reconcileCampaignDelivery(id:string,batch:string,lookup=lookupBatchDelivery):Promise<Refusal|{ok:true;matched:number}>{
 const c=rows().find(x=>x.id===id);
 if(!c||!validReportBatch(batch))return refuse(404,'گزارش یافت نشد.');
 const now=Date.now(),context=smsReportContext();
 const targets=c.recipients.filter(r=>r.status==='ACCEPTED'&&r.providerBatchId===batch);
 if(!targets.length)return refuse(404,'شناسه ارسال متعلق به این صف نیست.');
 if(!context.ready||c.revision!==announcementRevision()||targets.some(r=>!withinReportWindow(r.attemptedAt??NaN,now)))return refuse(409,'گزارش با تنظیمات فعلی یا در بازه مجاز قابل استعلام نیست.');
 if(targets.some(r=>reportRecentlyChecked(r.deliveryCheckedAt,now)))return refuse(409,'استعلام مجدد پس از یک دقیقه ممکن است.');
 const release=admitDeliveryReport(context.revision,batch,now);
 if(!release)return refuse(409,'استعلام دیگری در جریان است یا هنوز مجاز نیست.');
 try{
  const statuses=await lookup(batch);
  const current=smsReportContext();
  if(!rows().includes(c)||!current.ready||current.revision!==context.revision||c.revision!==announcementRevision()||targets.some(r=>!c.recipients.includes(r)||r.status!=='ACCEPTED'||r.providerBatchId!==batch||!withinReportWindow(r.attemptedAt??NaN,Date.now())))return refuse(409,'تنظیمات یا صف تغییر کرده است.');
  const previous=targets.map(r=>({...r}));let matched=0;
  for(const r of targets){const status=statuses.get(r.mobileHash);if(validDeliveryStatus(status)){r.deliveryStatus=status;matched++;}r.deliveryCheckedAt=new Date().toISOString();}
  try{persistSmsMutation(()=>{targets.forEach((r,i)=>{r.deliveryStatus=previous[i].deliveryStatus;r.deliveryCheckedAt=previous[i].deliveryCheckedAt;});});}catch(e){return refuse(503,smsMutationVisible(e)?'ذخیره گزارش هنوز قطعی نیست؛ وضعیت را دوباره بررسی کنید.':'گزارش ذخیره نشد.');}
  return {ok:true,matched};
 }catch{return refuse(503,'گزارش نیازپرداز فعلاً در دسترس نیست.');}finally{release();}
}
