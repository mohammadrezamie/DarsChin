import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { db } from '../db/database';
import { authenticate, requirePermission, requireSuperAdmin, type AuthenticatedRequest } from '../middleware/auth';
import bcrypt from 'bcryptjs';
import {sealSmsKey} from '../sms/secret';
import {normalizeIranianMobile} from '../auth/normalize-mobile';
import { smsConfiguration, smsReadiness, validateSmsTemplate, validateAnnouncementTemplate, validateInviteTemplate, sendApprovedBatch, recordSmsDelivery } from '../sms/service';

export const smsCenterRouter = Router();
smsCenterRouter.use(authenticate);
smsCenterRouter.use((req: AuthenticatedRequest, res, next) => {
  if (!req.user?.roles.some(role => role === 'admin' || role === 'super-admin')) {
    return res.status(403).json({ success:false,error:'پنل پیامک فقط برای مدیر مجاز است.' });
  }
  next();
});
smsCenterRouter.use(requirePermission('sms.manage'));
smsCenterRouter.use((_req,res,next)=>{res.setHeader('Cache-Control','private, no-store');next();});

const settingsSchema=z.object({
  mode:z.enum(['log','niazpardaz']),
  senderLine:z.string().trim().max(32).regex(/^[0-9+]*$/),
  otpTemplate:z.string().max(320),
  otpApproved:z.boolean().default(false),
  announcementTemplate:z.string().max(268).default(''),announcementApproved:z.boolean().default(false),
  inviteTemplate:z.string().max(220).default(''),inviteApproved:z.boolean().default(false),
  apiKey:z.string().trim().min(8).max(512).optional(),clearApiKey:z.boolean().optional(),
}).strict();

smsCenterRouter.get('/settings', (_req,res)=>{
  return res.json({success:true,data:{...smsConfiguration(),readiness:smsReadiness()}});
});
smsCenterRouter.put('/settings', requireSuperAdmin,(req:AuthenticatedRequest,res)=>{
  const parsed=settingsSchema.safeParse(req.body);
  if (!parsed.success || (parsed.data.otpTemplate&&!validateSmsTemplate(parsed.data.otpTemplate)) || (parsed.data.otpApproved&&!validateSmsTemplate(parsed.data.otpTemplate)) || (parsed.data.announcementApproved&&!validateAnnouncementTemplate(parsed.data.announcementTemplate)) || (parsed.data.inviteApproved&&!validateInviteTemplate(parsed.data.inviteTemplate)) || (parsed.data.apiKey&&parsed.data.clearApiKey)) {
    return res.status(400).json({success:false,error:'تنظیمات پیامک معتبر نیست؛ قالب باید دقیقاً یک {code} داشته باشد.'});
  }
  const before=smsConfiguration(), {apiKey,clearApiKey,...after}=parsed.data;
  if(after.mode==='niazpardaz'&&!/^\+?\d{4,20}$/.test(after.senderLine))return res.status(400).json({success:false,error:'شماره فرستنده معتبر الزامی است.'});
  const previousStored = db.data.smsSettings;
  const auditCount = db.auditLogs.length;
  let encryptedApiKey=previousStored?.encryptedApiKey;
  try{if(apiKey)encryptedApiKey=sealSmsKey(apiKey);else if(clearApiKey)encryptedApiKey='';}catch{return res.status(503).json({success:false,error:'ذخیره امن کلید ممکن نیست.'});}
  db.data.smsSettings={...after,encryptedApiKey};
  db.auditLogs.push({
    id:'sms-config-'+crypto.randomUUID(),adminId:req.user!.id,
    action:'SMS_CENTER_CONFIGURATION_CHANGED',entityType:'SMS',entityId:'configuration',
    // No credentials, OTP, recipient, or message content in audit.
    details:JSON.stringify({from:before.mode,to:after.mode,
      senderChanged:before.senderLine!==after.senderLine,templateChanged:before.otpTemplate!==after.otpTemplate}),
    createdAt:new Date().toISOString(),
  });
  try {
    db.save();
  } catch {
    db.data.smsSettings = previousStored;
    db.auditLogs.splice(auditCount);
    return res.status(503).json({ success:false, error:'تنظیمات پیامک ذخیره نشد.' });
  }
  return res.json({success:true,data:{...smsConfiguration(),readiness:smsReadiness()}});
});
smsCenterRouter.get('/history', (_req,res)=>{
  return res.json({success:true,data:[...(db.data.smsHistory||[])].slice(-200).reverse()});
});

// Root-only bounded announcement batches, with a stale-preview guard and
// durable reservation before contacting the provider. No blind resend.
const audienceSchema=z.enum(['students','staff','all']);
function audience(value:'students'|'staff'|'all'){
 return [...new Set(db.users.filter(u=>u.mobileVerifiedAt&&!u.deactivatedAt&&!u.mustChangePassword&&(!u.staffAccessRequest||u.staffAccessRequest.status==='approved')&&u.id!=='usr-super'&&(value==='all'||(value==='students'?u.roles.includes('student'):u.roles.includes('admin')))).map(u=>normalizeIranianMobile(u.mobile)).filter(n=>/^09\d{9}$/.test(n)))].sort();
}
function fingerprint(numbers:string[],text:string){
 return crypto.createHash('sha256').update(JSON.stringify([numbers,text])).digest('hex');
}
smsCenterRouter.post('/announcement/preview',requireSuperAdmin,(req,res)=>{
 const parsed=audienceSchema.safeParse(req.body?.audience);
 if(!parsed.success)return res.status(400).json({success:false,error:'گروه گیرنده نامعتبر است.'});
 const numbers=audience(parsed.data),text=smsConfiguration().announcementTemplate||'';
 return res.json({success:true,data:{count:numbers.length,text,fingerprint:fingerprint(numbers,text),ready:smsReadiness().announcementReady&&numbers.length>0&&numbers.length<=100}});
});
smsCenterRouter.post('/announcement/send',requireSuperAdmin,async(req:AuthenticatedRequest,res)=>{
 const parsed=z.object({audience:audienceSchema,fingerprint:z.string().regex(/^[a-f0-9]{64}$/),confirm:z.literal(true)}).strict().safeParse(req.body);
 if(!parsed.success)return res.status(400).json({success:false,error:'تأیید نهایی الزامی است.'});
 const numbers=audience(parsed.data.audience),text=smsConfiguration().announcementTemplate||'';
 if(!smsReadiness().announcementReady||!numbers.length||numbers.length>100||fingerprint(numbers,text)!==parsed.data.fingerprint)return res.status(409).json({success:false,error:'الگو یا فهرست گیرندگان تغییر کرده یا آماده نیست؛ دوباره پیش‌نمایش بگیرید. سقف آزمایشی ۱۰۰ گیرنده است.'});
 const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tehran',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
 if(hour>=22||hour<8)return res.status(409).json({success:false,error:'ارسال گروهی در ساعت سکوت غیرفعال است.'});
 const now=Date.now(),recent=db.auditLogs.filter(x=>x.action==='SMS_ANNOUNCEMENT_RESERVED'&&now-Date.parse(x.createdAt)<86400000);
 if(recent.some(x=>x.entityId===parsed.data.fingerprint&&now-Date.parse(x.createdAt)<600000)||recent.reduce((n,x)=>n+(Number(x.details)||0),0)+numbers.length>1000)return res.status(409).json({success:false,error:'ارسال تکراری یا بیش از سقف روزانه مجاز نیست.'});
 const audit={id:'sms-batch-'+crypto.randomUUID(),adminId:req.user!.id,action:'SMS_ANNOUNCEMENT_RESERVED',entityType:'SMS',entityId:parsed.data.fingerprint,details:String(numbers.length),createdAt:new Date().toISOString()};
 db.auditLogs.push(audit);
 try{db.save();}catch{db.auditLogs.pop();return res.status(503).json({success:false,error:'رزرو ارسال ذخیره نشد.'});}
 const result=await sendApprovedBatch(numbers,text);
 try{for(const recipient of numbers)recordSmsDelivery({recipient,purpose:'announcement',provider:'niazpardaz',...result});}catch{return res.status(503).json({success:false,error:'نتیجه ارسال ثبت نشد؛ بدون بررسی تکرار نکنید.'});}
 return res.json({success:true,data:{count:numbers.length,...result}});
});
smsCenterRouter.post('/staff-invite',requireSuperAdmin,async(req:AuthenticatedRequest,res)=>{
 const parsed=z.object({mobile:z.string().max(32),temporaryPassword:z.string().min(12).max(128)}).strict().safeParse(req.body);
 if(!parsed.success||!smsReadiness().inviteReady)return res.status(409).json({success:false,error:'الگوی دعوت تأییدشده یا تنظیمات پیامک موجود نیست.'});
 const mobile=normalizeIranianMobile(parsed.data.mobile),user=db.users.find(u=>u.mobile===mobile&&u.staffTitle&&u.mustChangePassword&&!u.deactivatedAt);
 if(!user?.password||!bcrypt.compareSync(parsed.data.temporaryPassword,user.password))return res.status(400).json({success:false,error:'رمز موقت یا حساب معتبر نیست.'});
 if(db.auditLogs.some(x=>x.action==='SMS_STAFF_INVITE_RESERVED'&&x.entityId===user.id))return res.status(409).json({success:false,error:'ارسال این دعوت قبلاً رزرو شده است؛ بدون بررسی دوباره ارسال نکنید.'});
 const text=(smsConfiguration().inviteTemplate||'').replace('{mobile}',mobile).replace('{password}',parsed.data.temporaryPassword);
 if(text.length>268)return res.status(400).json({success:false,error:'متن دعوت بیش از حد طولانی است.'});
 db.auditLogs.push({id:'sms-invite-'+crypto.randomUUID(),adminId:req.user!.id,action:'SMS_STAFF_INVITE_RESERVED',entityType:'SMS',entityId:user.id,details:'Invitation reserved; no credential stored.',createdAt:new Date().toISOString()});
 try{db.save();}catch{db.auditLogs.pop();return res.status(503).json({success:false,error:'رزرو دعوت ذخیره نشد.'});}
 const result=await sendApprovedBatch([mobile],text);
 try{recordSmsDelivery({recipient:mobile,purpose:'staff_invite',provider:'niazpardaz',...result});}catch{return res.status(503).json({success:false,error:'نتیجه ثبت نشد؛ ارسال را تکرار نکنید.'});}
 return res.json({success:true,data:result});
});
