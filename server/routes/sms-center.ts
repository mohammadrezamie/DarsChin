import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { db } from '../db/database';
import { authenticate, requirePermission, requireSuperAdmin, type AuthenticatedRequest } from '../middleware/auth';
import bcrypt from 'bcryptjs';
import {sealSmsKey} from '../sms/secret';
import {persistSmsMutation,smsMutationVisible} from '../sms/persistence';
import {normalizeIranianMobile} from '../auth/normalize-mobile';
import {announcementAudience,announcementFingerprint,announcementRevision,enqueueAnnouncement,publicCampaigns,cancelCampaign,reconcileCampaignDelivery} from '../sms/queue';
import { smsConfiguration, smsReadiness, validateSmsTemplate, validateAnnouncementTemplate, validateInviteTemplate, sendApprovedBatch, recordSmsDelivery, publicSmsHistory, smsProviderAccountRevision, reconcileIndividualDelivery } from '../sms/service';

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
  purposeTemplates:z.object({login:z.object({text:z.string().max(320),approved:z.boolean()}).strict().optional(),registration:z.object({text:z.string().max(320),approved:z.boolean()}).strict().optional(),password_recovery:z.object({text:z.string().max(320),approved:z.boolean()}).strict().optional()}).strict().optional(),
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
  if(Object.values(parsed.data.purposeTemplates??{}).some(t=>t&&(t.text||t.approved)&&!validateSmsTemplate(t.text)))return res.status(400).json({success:false,error:'الگوی اختصاصی کد معتبر نیست.'});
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
    persistSmsMutation(()=>{db.data.smsSettings=previousStored;db.auditLogs.splice(auditCount);});
  } catch(e) {
    return res.status(503).json({success:false,error:smsMutationVisible(e)?'ذخیره تنظیمات هنوز قطعی نیست؛ تنظیمات را دوباره بخوانید.':'تنظیمات پیامک ذخیره نشد.'});
  }
  return res.json({success:true,data:{...smsConfiguration(),readiness:smsReadiness()}});
});
smsCenterRouter.get('/history', (_req,res)=>{
  return res.json({success:true,data:publicSmsHistory()});
});

smsCenterRouter.post('/history/:id/delivery',requireSuperAdmin,async(req,res)=>{
 if(!/^sms-[a-f0-9-]{36}$/.test(req.params.id))return res.status(400).json({success:false,error:'شناسه گزارش معتبر نیست.'});
 const result=await reconcileIndividualDelivery(req.params.id);
 return result.ok===true?res.json({success:true,data:{matched:result.matched}}):res.status(result.status).json({success:false,error:result.error});
});

// Root-only durable campaigns: preview is bound to the exact recipient and configuration snapshot.
const audienceSchema=z.enum(['students','staff','all']);
smsCenterRouter.post('/announcement/preview',requireSuperAdmin,(req,res)=>{
 const parsed=audienceSchema.safeParse(req.body?.audience);
 if(!parsed.success)return res.status(400).json({success:false,error:'گروه گیرنده نامعتبر است.'});
 const recipients=announcementAudience(parsed.data),text=smsConfiguration().announcementTemplate||'';
 return res.json({success:true,data:{count:recipients.length,text,fingerprint:announcementFingerprint(recipients,announcementRevision()),ready:smsReadiness().announcementReady&&recipients.length>0&&recipients.length<=2000}});
});
smsCenterRouter.post('/announcement/send',requireSuperAdmin,(req:AuthenticatedRequest,res)=>{
 const parsed=z.object({audience:audienceSchema,fingerprint:z.string().regex(/^[a-f0-9]{64}$/),confirm:z.literal(true)}).strict().safeParse(req.body);
 if(!parsed.success)return res.status(400).json({success:false,error:'تأیید نهایی الزامی است.'});
 const result=enqueueAnnouncement(parsed.data.audience,parsed.data.fingerprint,req.user!.id);
 if(result.ok===false)return res.status(result.status).json({success:false,error:result.error});
 return res.status(202).json({success:true,data:{id:result.campaign.id,count:result.campaign.recipients.length,status:'QUEUED'}});
});
smsCenterRouter.get('/campaigns',requireSuperAdmin,(_req,res)=>res.json({success:true,data:publicCampaigns()}));
smsCenterRouter.post('/campaigns/:id/cancel',requireSuperAdmin,(req:AuthenticatedRequest,res)=>{
 const result=cancelCampaign(req.params.id,req.user!.id);
 return result.ok===true?res.json({success:true}):res.status(result.status).json({success:false,error:result.error});
});
smsCenterRouter.post('/campaigns/:id/delivery',requireSuperAdmin,async(req,res)=>{
 const parsed=z.object({batch:z.string().regex(/^[1-9]\d{0,14}$/)}).strict().safeParse(req.body);
 if(!parsed.success)return res.status(400).json({success:false,error:'شناسه گزارش معتبر نیست.'});
 const result=await reconcileCampaignDelivery(req.params.id,parsed.data.batch);
 return result.ok===true?res.json({success:true,data:{matched:result.matched}}):res.status(result.status).json({success:false,error:result.error});
});
smsCenterRouter.post('/staff-invite',requireSuperAdmin,async(req:AuthenticatedRequest,res)=>{
 const parsed=z.object({mobile:z.string().max(32),temporaryPassword:z.string().min(12).max(128)}).strict().safeParse(req.body);
 if(!parsed.success||!smsReadiness().inviteReady)return res.status(409).json({success:false,error:'الگوی دعوت تأییدشده یا تنظیمات پیامک موجود نیست.'});
 const mobile=normalizeIranianMobile(parsed.data.mobile),user=db.users.find(u=>u.mobile===mobile&&u.staffTitle&&u.mustChangePassword&&!u.deactivatedAt);
 if(!user?.password||!bcrypt.compareSync(parsed.data.temporaryPassword,user.password))return res.status(400).json({success:false,error:'رمز موقت یا حساب معتبر نیست.'});
 if(user.staffInviteReservedAt||(!user.staffCredentialIssuedAt&&db.auditLogs.some(x=>x.action==='SMS_STAFF_INVITE_RESERVED'&&x.entityId===user.id)))return res.status(409).json({success:false,error:'ارسال این دعوت قبلاً رزرو شده است؛ بدون بررسی دوباره ارسال نکنید.'});
 const text=(smsConfiguration().inviteTemplate||'').replace('{mobile}',mobile).replace('{password}',parsed.data.temporaryPassword);
 if(text.length>268)return res.status(400).json({success:false,error:'متن دعوت بیش از حد طولانی است.'});
 const previousReservation=user.staffInviteReservedAt;
 user.staffInviteReservedAt=new Date().toISOString();
 db.auditLogs.push({id:'sms-invite-'+crypto.randomUUID(),adminId:req.user!.id,action:'SMS_STAFF_INVITE_RESERVED',entityType:'SMS',entityId:user.id,details:'Invitation reserved; no credential stored.',createdAt:new Date().toISOString()});
 try{persistSmsMutation(()=>{if(previousReservation===undefined)delete user.staffInviteReservedAt;else user.staffInviteReservedAt=previousReservation;db.auditLogs.pop();});}catch(e){return res.status(503).json({success:false,error:smsMutationVisible(e)?'رزرو دعوت هنوز قطعی نیست؛ ارسال انجام نشد. این دعوت را تکرار نکنید.':'رزرو دعوت ذخیره نشد.'});}
 const providerAccountRevision=smsProviderAccountRevision();
 const result=await sendApprovedBatch([mobile],text);
 try{recordSmsDelivery({recipient:mobile,purpose:'staff_invite',provider:'niazpardaz',providerAccountRevision,...result});}catch{return res.status(503).json({success:false,error:'نتیجه ثبت نشد؛ ارسال را تکرار نکنید.'});}
 return res.json({success:true,data:result});
});
