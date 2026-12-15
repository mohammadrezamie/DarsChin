import crypto from 'node:crypto';
import {openSmsKey} from './secret';
import {persistSmsMutation,smsMutationVisible} from './persistence';
import { db } from '../db/database';
import { normalizeIranianMobile } from '../auth/normalize-mobile';
import {admitDeliveryReport,validReportBatch,validDeliveryStatus,withinReportWindow,reportRecentlyChecked} from './report-policy';
import {postSmsProvider} from './provider-response';

export type OtpPurpose='login'|'registration'|'password_recovery';
export interface SmsConfiguration {
  mode: 'log' | 'niazpardaz';
  senderLine: string;
  otpTemplate: string;
  otpApproved?: boolean;
  purposeTemplates?: Partial<Record<OtpPurpose,{text:string;approved:boolean}>>;
  announcementTemplate?: string;
  announcementApproved?: boolean;
  inviteTemplate?: string;
  inviteApproved?: boolean;
  encryptedApiKey?: string;
}
export interface SmsDelivery {
  id: string;
  purpose: 'login' | 'registration' | 'password_recovery' | 'announcement' | 'staff_invite';
  recipientMasked: string;
  recipientHash: string;
  provider: SmsConfiguration['mode'];
  status: 'LOGGED' | 'ACCEPTED' | 'FAILED' | 'NOT_CONFIGURED' | 'UNCERTAIN';
  createdAt: string;
  providerResultCode?: number;
  providerBatchId?: string;
  providerAccountRevision?: string;
  deliveryStatus?: number;
  deliveryCheckedAt?: string;
}
export const DEFAULT_SMS_CONFIGURATION: SmsConfiguration = {
  mode: 'log',
  senderLine: '',
  otpTemplate: 'کد تأیید درس‌چین: {code}\nاعتبار: ۲ دقیقه',
};
export function validateSmsTemplate(template: string): boolean {
  const minutes=template.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/(\d+)\s*دقیقه/);
  return (!minutes||Number(minutes[1])===2)&& template.length >= 12 && template.length <= 320 &&
    (template.match(/\{code\}/g) || []).length === 1 &&
    !/\{(?!code\})[^}]+\}/.test(template) &&
    !/(https?:\/\/|www\.)/i.test(template);
}
export function smsApiKey():string{
 const sealed=db.data.smsSettings?.encryptedApiKey;
 return sealed!==undefined?(sealed?openSmsKey(sealed):''):(process.env.NIAZPARDAZ_API_KEY||process.env.NIAZPARDAZ_SMS_API_KEY||'');
}
/** Only public-to-Root settings, never return even the sealed credential. */
export function smsConfiguration():Omit<SmsConfiguration,'encryptedApiKey'> {
 const stored=db.data.smsSettings;
 return {
  mode:stored?.mode||(process.env.SMS_PROVIDER==='niazpardaz'?'niazpardaz':'log'),
  senderLine:stored?.senderLine??process.env.NIAZPARDAZ_SENDER_NUMBER??process.env.NIAZPARDAZ_SMS_FROM??'',
  otpTemplate:stored?.otpTemplate??process.env.NIAZPARDAZ_SMS_OTP_TEMPLATE??'',
  otpApproved:stored?.otpApproved??(!stored&&process.env.NIAZPARDAZ_SMS_OTP_APPROVED==='true'),
  purposeTemplates:stored?.purposeTemplates??{},
  announcementTemplate:stored?.announcementTemplate??'',
  announcementApproved:stored?.announcementApproved===true,
  inviteTemplate:stored?.inviteTemplate??'',
  inviteApproved:stored?.inviteApproved===true,
 };
}
/** Bind report eligibility to the sending provider configuration. */
export function smsProviderAccountRevision(cfg=smsConfiguration(),key=smsApiKey()){
 return crypto.createHash('sha256').update(JSON.stringify([cfg.mode,cfg.senderLine,key])).digest('hex');
}
export function smsReportContext(){
 const cfg=smsConfiguration(),key=smsApiKey();
 return {revision:smsProviderAccountRevision(cfg,key),ready:cfg.mode==='niazpardaz'&&!!key&&/^\+?\d{4,20}$/.test(cfg.senderLine)};
}
export function validateAnnouncementTemplate(text:string){
 return text.length>=3&&text.length<=268&&!/[{}]/.test(text);
}
export function validateInviteTemplate(text:string){
 return text.length>=12&&text.length<=220&&(text.match(/\{password\}/g)||[]).length===1&&(text.match(/\{mobile\}/g)||[]).length===1&&!/[{}]/.test(text.replace('{password}','').replace('{mobile}',''));
}
export function otpPattern(purpose:OtpPurpose,cfg=smsConfiguration()){
 const dedicated=cfg.purposeTemplates?.[purpose];
 return dedicated??{text:cfg.otpTemplate,approved:cfg.otpApproved===true};
}
export function smsReadiness(){
 const cfg=smsConfiguration(),apiKeyConfigured=Boolean(smsApiKey()),senderConfigured=/^\+?\d{4,20}$/.test(cfg.senderLine);
 const base=cfg.mode==='niazpardaz'&&apiKeyConfigured&&senderConfigured;
 return {mode:cfg.mode,senderConfigured,apiKeyConfigured,providerTemplateApproved:cfg.otpApproved===true,
  canDeliver:base&&(['login','registration','password_recovery'] as const).every(p=>{const t=otpPattern(p,cfg);return t.approved&&validateSmsTemplate(t.text);}),
  purposes:Object.fromEntries((['login','registration','password_recovery'] as const).map(p=>{const t=otpPattern(p,cfg);return [p,base&&t.approved&&validateSmsTemplate(t.text)];})),
  announcementReady:base&&cfg.announcementApproved===true&&validateAnnouncementTemplate(cfg.announcementTemplate||''),
  inviteReady:base&&cfg.inviteApproved===true&&validateInviteTemplate(cfg.inviteTemplate||''),
  logMode:cfg.mode==='log'};
}
const maskPhone = (mobile: string) => mobile.replace(/^(09\d{2})\d{4}(\d{3})$/, '$1****$2');
export function recordSmsDelivery(data: Omit<SmsDelivery,'id'|'createdAt'|'recipientMasked'|'recipientHash'> & {recipient:string}) {
  const mobile=normalizeIranianMobile(data.recipient);
  const { recipient, ...safe }=data;
  const item:SmsDelivery={
    ...safe,id:'sms-'+crypto.randomUUID(),createdAt:new Date().toISOString(),
    recipientMasked:maskPhone(mobile),recipientHash:crypto.createHash('sha256').update(mobile).digest('hex'),
  };
  const previous=db.data.smsHistory;
  db.data.smsHistory=[...(previous||[]),item].slice(-5000);
  persistSmsMutation(()=>{db.data.smsHistory=previous;});
  return item;
}
export async function sendOtpSms(mobile: string, code: string, purpose:'login'|'registration'|'password_recovery') {
  const cfg=smsConfiguration();
  const ready=smsReadiness();
  const pattern=otpPattern(purpose,cfg);
  const normalized=normalizeIranianMobile(mobile);
  if (!/^09\d{9}$/.test(normalized) || !/^\d{6}$/.test(code)) {
    throw new Error('INVALID_OTP_SMS_INPUT');
  }
  const template=pattern.text||(cfg.mode==='log'?DEFAULT_SMS_CONFIGURATION.otpTemplate:'');
  if (!validateSmsTemplate(template)) throw new Error('INVALID_SMS_TEMPLATE');
  // Always use only an approved template for live delivery.
  if (cfg.mode === 'log') {
    recordSmsDelivery({recipient:normalized,purpose,provider:cfg.mode,status:'LOGGED'});
    if (process.env.NODE_ENV === 'production') throw new Error('SMS_LOG_MODE_NO_DELIVERY');
    return { mode:'log' as const };
  }
  if (!ready.purposes[purpose]) {
    recordSmsDelivery({recipient:normalized,purpose,provider:cfg.mode,status:'NOT_CONFIGURED'});
    throw new Error('SMS_NOT_CONFIGURED');
  }
  const message=template.replace('{code}',code);
  const providerAccountRevision=smsProviderAccountRevision();
  const result=await sendApprovedBatch([normalized],message);
  recordSmsDelivery({recipient:normalized,purpose,provider:cfg.mode,providerAccountRevision,...result});
  if(result.status==='FAILED')throw new Error('SMS_PROVIDER_REJECTED');
  if(result.status!=='ACCEPTED')throw new Error('SMS_PROVIDER_UNAVAILABLE');
  return {mode:'niazpardaz' as const};
}

/** The fixed SendBatchSms contract was confirmed in Takin's provider contract tests.
 * No pattern identifier goes on the wire. An approval is an operator attestation,
 * not proof of acceptance. Never auto-retry an unknown network outcome. */
export async function sendApprovedBatch(numbers:string[],message:string){
 const cfg=smsConfiguration(),key=smsApiKey();
 if(cfg.mode!=='niazpardaz'||!key||!/^\+?\d{4,20}$/.test(cfg.senderLine)||!numbers.length||numbers.length>100||numbers.some(n=>!/^09\d{9}$/.test(n))||message.length<1||message.length>320)throw Error('SMS_NOT_READY');
 try{
  const json=await postSmsProvider('SendBatchSms',key,{fromNumber:cfg.senderLine,messageContent:message,toNumbers:numbers.join(','),isFlash:false,sendDelay:0}) as {success?:boolean;result?:{resultCode?:number;batchSmsId?:number|string}};
  const code=json?.result?.resultCode,rawBatch=json?.result?.batchSmsId;
  const batch=typeof rawBatch==='string'||typeof rawBatch==='number'?String(rawBatch):'';
  if(json?.success===true&&code===0)return {status:'ACCEPTED' as const,providerResultCode:0,...(validReportBatch(batch)?{providerBatchId:batch}:{})};
  if(typeof code==='number'&&Number.isSafeInteger(code)&&code!==0)return {status:'FAILED' as const,providerResultCode:code};
  return {status:'UNCERTAIN' as const};
 }catch{return {status:'UNCERTAIN' as const};}
}

/** Provider report is read-only. Match only by canonical number hash, never by position.
 * Official JS SDK: getBatchDelivery(batchSmsId,pageIndex,pageSize).
 * Keep raw numeric delivery status separate from ACCEPTED transport state. */
export async function lookupBatchDelivery(batchId:string){
 const cfg=smsConfiguration(),key=smsApiKey();
 if(cfg.mode!=='niazpardaz'||!key||!validReportBatch(batchId))throw Error('SMS_REPORT_NOT_READY');
 // Official SDK 1.0.2 uses POST GetBatchDelivery with numeric batchSmsId,
 // index and count. Do not copy its unbounded response.text() behavior.
 const json=await postSmsProvider('GetBatchDelivery',key,{batchSmsId:Number(batchId),index:1,count:100}) as {success?:boolean;result?:{resultCode?:number;numbers?:unknown;deliveryStatus?:unknown}};
 const result=json?.result;
 if(json?.success!==true||result?.resultCode!==0||!Array.isArray(result.numbers)||!Array.isArray(result.deliveryStatus)||result.numbers.length!==result.deliveryStatus.length||result.numbers.length>100)throw Error('SMS_REPORT_UNAVAILABLE');
 const mapped=new Map<string,number>(),seen=new Set<string>();
 for(let i=0;i<result.numbers.length;i++){
  const raw:unknown=result.numbers[i],status:unknown=result.deliveryStatus[i];
  if(typeof raw!=='string'&&(typeof raw!=='number'||!Number.isSafeInteger(raw)||raw<=0))continue;
  if(String(raw).length>32)continue;
  const mobile=normalizeIranianMobile(String(raw));
  if(!/^09\d{9}$/.test(mobile))continue;
  const digest=crypto.createHash('sha256').update(mobile).digest('hex');
  // Ambiguous even if one of the duplicate entries has an invalid status.
  if(seen.has(digest)){mapped.delete(digest);continue;}
  seen.add(digest);
  if(validDeliveryStatus(status))mapped.set(digest,status);
 }
 return mapped;
}

/** Explicit public projection of operational history; internal matching metadata
 * is not required by the operator interface. */
export function publicSmsHistory(){
 const context=smsReportContext(),now=Date.now();
 return (db.data.smsHistory||[]).slice(-200).reverse().map(row=>({
  id:row.id,purpose:row.purpose,recipientMasked:row.recipientMasked,
  provider:row.provider,status:row.status,createdAt:row.createdAt,
  providerResultCode:row.providerResultCode,deliveryStatus:row.deliveryStatus,
  deliveryCheckedAt:row.deliveryCheckedAt,
  reportAvailable:canReadIndividualReport(row,context,now)
 }));
}

function canReadIndividualReport(row:SmsDelivery,context:ReturnType<typeof smsReportContext>,now:number){
 return context.ready&&row.status==='ACCEPTED'&&row.provider==='niazpardaz'&&validReportBatch(row.providerBatchId)&&row.providerAccountRevision===context.revision&&withinReportWindow(Date.parse(row.createdAt),now);
}
type IndividualReportResult={ok:true;matched:boolean}|{ok:false;status:number;error:string};
const reportFailure=(status:number,error:string):IndividualReportResult=>({ok:false,status,error});
/** Read-only provider lookup for a known history entry. Authorization belongs
 * to the Root-only HTTP route; no arbitrary provider batch input. */
export async function reconcileIndividualDelivery(id:string,lookup=lookupBatchDelivery):Promise<IndividualReportResult>{
 const row=db.data.smsHistory?.find(r=>r.id===id);
 if(!row)return reportFailure(404,'گزارش ارسال یافت نشد.');
 const context=smsReportContext(),now=Date.now();
 if(!canReadIndividualReport(row,context,now))return reportFailure(409,'گزارش با تنظیمات فعلی یا در بازه مجاز قابل استعلام نیست.');
 if(reportRecentlyChecked(row.deliveryCheckedAt,now))return reportFailure(429,'استعلام مجدد پس از یک دقیقه ممکن است.');
 const batch=row.providerBatchId!,recipientHash=row.recipientHash;
 const release=admitDeliveryReport(context.revision,batch,now);
 if(!release)return reportFailure(429,'استعلام مجدد پس از یک دقیقه ممکن است.');
 try{
  const statuses=await lookup(batch);
  const current=smsReportContext();
  if(!db.data.smsHistory?.includes(row)||row.providerBatchId!==batch||row.recipientHash!==recipientHash||current.revision!==context.revision||!canReadIndividualReport(row,current,Date.now()))return reportFailure(409,'گزارش یا تنظیمات تغییر کرده است.');
  const previous={status:row.deliveryStatus,checked:row.deliveryCheckedAt},matched=statuses.get(recipientHash);
  if(validDeliveryStatus(matched))row.deliveryStatus=matched;
  row.deliveryCheckedAt=new Date().toISOString();
  try{persistSmsMutation(()=>{row.deliveryStatus=previous.status;row.deliveryCheckedAt=previous.checked;});}catch(e){return reportFailure(503,smsMutationVisible(e)?'ذخیره گزارش هنوز قطعی نیست؛ وضعیت را دوباره بررسی کنید.':'گزارش ذخیره نشد.');}
  return {ok:true,matched:validDeliveryStatus(matched)};
 }catch{return reportFailure(503,'گزارش نیازپرداز فعلاً در دسترس نیست.');}finally{release();}
}
