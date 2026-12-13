import crypto from 'node:crypto';
import { NiazpardazSmsClient } from 'niazpardazsms';
import {openSmsKey} from './secret';
import { db } from '../db/database';
import { normalizeIranianMobile } from '../auth/normalize-mobile';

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
  db.data.smsHistory ||= [];
  db.data.smsHistory.push(item);
  // Single-process pilot guard: keep a bounded, metadata-only history.
  if (db.data.smsHistory.length>5000) db.data.smsHistory.splice(0,db.data.smsHistory.length-5000);
  db.save();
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
  try {
    const client=new NiazpardazSmsClient(smsApiKey());
    const result=await client.send(cfg.senderLine,normalized,message);
    if (result.resultCode !== 0) {
      recordSmsDelivery({recipient:normalized,purpose,provider:cfg.mode,status:'FAILED',
        providerResultCode:typeof result.resultCode==='number'?result.resultCode:undefined});
      throw new Error('SMS_PROVIDER_REJECTED');
    }
    recordSmsDelivery({recipient:normalized,purpose,provider:cfg.mode,status:'ACCEPTED'});
    return {mode:'niazpardaz' as const};
  } catch(error) {
    // Unknown network outcome can mean delivered or not. Do not retry blindly.
    if (error instanceof Error && error.message === 'SMS_PROVIDER_REJECTED') throw error;
    recordSmsDelivery({recipient:normalized,purpose,provider:cfg.mode,status:'UNCERTAIN'});
    throw new Error('SMS_PROVIDER_UNAVAILABLE');
  }
}

/** The fixed SendBatchSms contract was confirmed in Takin's provider contract tests.
 * No pattern identifier goes on the wire. An approval is an operator attestation,
 * not proof of acceptance. Never auto-retry an unknown network outcome. */
export async function sendApprovedBatch(numbers:string[],message:string){
 const cfg=smsConfiguration(),key=smsApiKey();
 if(cfg.mode!=='niazpardaz'||!key||!/^\+?\d{4,20}$/.test(cfg.senderLine)||!numbers.length||numbers.length>100||numbers.some(n=>!/^09\d{9}$/.test(n))||message.length>268)throw Error('SMS_NOT_READY');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{
  const response=await fetch('https://login.niazpardaz.ir/api/v2/RestWebApi/SendBatchSms',{method:'POST',redirect:'error',headers:{'X-API-Key':key,'Content-Type':'application/json'},body:JSON.stringify({fromNumber:cfg.senderLine,messageContent:message,toNumbers:numbers.join(','),isFlash:false,sendDelay:0}),signal:controller.signal});
  if(!response.ok)return {status:'UNCERTAIN' as const};
  const json=await response.json() as {success?:boolean;result?:{resultCode?:number;batchSmsId?:number|string}};
  const code=json.result?.resultCode;
  if(json.success===true&&code===0)return {status:'ACCEPTED' as const,providerResultCode:0,...(/^\d{1,24}$/.test(String(json.result?.batchSmsId??''))?{providerBatchId:String(json.result?.batchSmsId)}:{})};
  if(typeof code==='number'&&code!==0)return {status:'FAILED' as const,providerResultCode:code};
  return {status:'UNCERTAIN' as const};
 }catch{return {status:'UNCERTAIN' as const};}finally{clearTimeout(timer);}
}
