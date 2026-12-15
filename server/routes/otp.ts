import { Router } from 'express';
import { db } from '../db/database';
import {saveVisibleMutation} from '../db/persist-mutation';
import {otpDeliveryAllowsVerification} from '../auth/otp-delivery';
import type {OtpChallenge} from '../../src/types';
import {staffAccessBlocked,staffAccessMessage} from '../auth/staff-access';
import {issueRefreshSession} from '../auth/refresh-session';
import { generateToken } from '../middleware/auth';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { sendOtpSms } from '../sms/service';
import svgCaptcha from 'svg-captcha';
import { normalizeIranianMobile } from '../auth/normalize-mobile';
import { validateGuestChallenge } from '../security/turnstile';

export const otpRouter = Router();

const OTP_EXPIRY_MS = 2 * 60 * 1000; // 2 minutes
const CAPTCHA_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Keep short-lived verification state bounded in the JSON database.
 * Expired challenges and consumed challenges outside the password-reset handoff are removable.
 */
function pruneExpiredChallenges(now = Date.now()): boolean {
    const captchaCount = db.captchaChallenges.length;
    const otpCount = db.otpChallenges.length;

    for (let index = db.captchaChallenges.length - 1; index >= 0; index -= 1) {
        const challenge = db.captchaChallenges[index];
        if (!Number.isFinite(challenge.expiresAt) || challenge.expiresAt <= now || challenge.consumedAt) {
            db.captchaChallenges.splice(index, 1);
        }
    }
    for (let index = db.otpChallenges.length - 1; index >= 0; index -= 1) {
        const challenge = db.otpChallenges[index];
        // A verified password-recovery OTP must remain available until the password reset
        // consumes it via recoveredAt; pruning it here would make recovery impossible.
        if (
            !Number.isFinite(challenge.expiresAt) ||
            challenge.expiresAt <= now ||
            (challenge.consumedAt && (challenge.purpose !== 'password_recovery' || challenge.recoveredAt))
        ) db.otpChallenges.splice(index, 1);
    }

    return captchaCount !== db.captchaChallenges.length || otpCount !== db.otpChallenges.length;
}

otpRouter.get('/captcha/generate', (req, res) => {
    const action = req.query.action === undefined ? 'otp' : req.query.action;
    if (action !== 'otp' && action !== 'login' && action !== 'register') {
        return res.status(400).json({ success: false, error: 'نوع چالش امنیتی معتبر نیست.' });
    }
    pruneExpiredChallenges();
    // Bound the pilot's persisted JSON CAPTCHA pool even under repeated guest
    // requests. Never retain an unbounded list of challenge answers in storage.
    if (db.captchaChallenges.length >= 2048) {
        db.data.captchaChallenges = db.captchaChallenges.slice(-2047);
    }
    res.setHeader('Cache-Control', 'no-store');
    const captcha = svgCaptcha.create({
        size: 5,
        ignoreChars: '0o1i',
        noise: 2,
        color: true,
        background: '#f4f4f4'
    });
    const id = crypto.randomUUID();
    
    db.captchaChallenges.push({
        id,
        value: captcha.text, // Kept server-side
        createdAt: Date.now(),
        expiresAt: Date.now() + CAPTCHA_EXPIRY_MS,
        attempts: 0,
        action,
    });
    db.save();
    
    // Only return the challenge ID and the SVG representation
    res.json({ success: true, data: { id, svg: captcha.data } }); 
});

// For testing purposes ONLY: expose CAPTCHA answer if in test environment
if (process.env.NODE_ENV === 'test') {
    otpRouter.get('/captcha/debug/:id', (req, res) => {
        const captcha = db.captchaChallenges.find(c => c.id === req.params.id);
        res.json({ text: captcha?.value });
    });
    otpRouter.get('/debug/:challengeId', (req, res) => {
        const otp = db.otpChallenges.find(o => o.id === req.params.challengeId);
        // Can't return raw OTP easily because it's hashed, but we can intercept it earlier or just use a fixed OTP in test.
        // We'll handle this in tests differently.
        res.json({ hashed: otp?.hashedOtp });
    });
}

function isSupportedOtpPurpose(value: unknown): value is 'login' | 'registration' | 'password_recovery' {
    return value === 'login' || value === 'password_recovery' || value === 'registration';
}

otpRouter.post('/send', async (req, res) => {
    if (pruneExpiredChallenges()) db.save();
    const body = req.body ?? {};
    let { mobile, purpose, captchaId, captchaValue, captchaToken } = body;
    const usingTurnstile = process.env.TURNSTILE_ENABLED === 'true';

    if (
        typeof mobile !== 'string' ||
        typeof purpose !== 'string' ||
        !isSupportedOtpPurpose(purpose) ||
        (!usingTurnstile && !(typeof captchaToken === 'string' && captchaToken.startsWith('local:')) &&
          (typeof captchaId !== 'string' || !captchaId.trim() ||
          typeof captchaValue !== 'string' || !captchaValue.trim()))
    ) {
        return res.status(400).json({ success: false, error: 'پارامترهای نامعتبر' });
    }

    mobile = normalizeIranianMobile(mobile);
    // Do not issue unused sign-up SMS when account ownership verification is
    // intentionally disabled for local/demo pilots.
    if (purpose === 'registration' && process.env.DARSCHYN_REGISTRATION_OTP_REQUIRED !== 'true') {
        return res.status(400).json({ success: false, error: 'تأیید پیامکی ثبت‌نام در این محیط فعال نیست.' });
    }
    if (!/^09\d{9}$/.test(mobile)) {
        return res.status(400).json({ success: false, error: 'شماره موبایل نامعتبر است.' });
    }
    
    // Either provider-verified Turnstile or the legacy local image challenge.
    if (usingTurnstile && !(await validateGuestChallenge(captchaToken, 'otp'))) {
      return res.status(403).json({ success: false, error: 'تأیید «من ربات نیستم» ناموفق بود.' });
    }
    if (!usingTurnstile && typeof captchaToken === 'string' && captchaToken.startsWith('local:')) {
      if (!(await validateGuestChallenge(captchaToken, 'otp'))) {
        return res.status(403).json({ success: false, error: 'کد امنیتی نامعتبر یا مصرف شده است.' });
      }
    } else if (!usingTurnstile) {
    const captcha = db.captchaChallenges.find(c => c.id === captchaId);
    if (!captcha || (captcha.action && captcha.action !== 'otp') || captcha.expiresAt <= Date.now() || captcha.consumedAt) {
        return res.status(400).json({ success: false, error: 'کپچای نامعتبر یا منقضی شده.' });
    }
    
    if (captcha.attempts >= 5) {
         return res.status(429).json({ success: false, error: 'تعداد مجاز تلاش برای این کپچا به پایان رسیده است.' });
    }
    
    if (captcha.value.toLowerCase() !== captchaValue.toLowerCase()) {
        captcha.attempts++;
        db.save();
        return res.status(400).json({ success: false, error: 'کد امنیتی اشتباه است.' });
    }
    
    // Consume CAPTCHA
    captcha.consumedAt = Date.now();
    db.save();
    }

    // A registration code may only go to an unregistered mobile. A valid
    // login/recovery OTP never substitutes for proof of registration ownership.
    if (purpose === 'registration' && db.users.some(u => normalizeIranianMobile(u.mobile) === mobile)) {
        return res.status(409).json({ success: false, error: 'این شماره قبلاً ثبت‌نام شده است.' });
    }

    // A recovery/login OTP request must not reveal whether a submitted number
    // belongs to an active account. For unknown/deactivated numbers we issue an
    // indistinguishable, short-lived decoy challenge and never send an SMS.
    // No token/password reset can be obtained without a real eligible account.
    const account = (purpose === 'login' || purpose === 'password_recovery')
        ? db.users.find(u => normalizeIranianMobile(u.mobile) === mobile)
        : undefined;
    const sendToAccount = purpose === 'registration' || Boolean(account && !account.deactivatedAt);
    
    // Throttle checks
    const recentOtps = db.otpChallenges.filter(o => o.mobile === mobile && o.createdAt > Date.now() - 60000);
    if (recentOtps.length > 0) {
        return res.status(429).json({ success: false, error: 'لطفاً یک دقیقه صبر کنید.' });
    }
    
    // Bounded persisted challenge pool: keep distributed OTP-request abuse from
    // growing a JSON database indefinitely, including decoy account requests.
    if (db.otpChallenges.length >= 4096) {
        return res.status(429).json({ success: false, error: 'ظرفیت موقت کدهای تأیید تکمیل است؛ کمی بعد تلاش کنید.' });
    }

    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const hashedOtp = bcrypt.hashSync(otpCode, 10);
    const id = crypto.randomUUID();
    
    const finalOtp=sendToAccount&&process.env.NODE_ENV==='test'&&process.env.MOCK_OTP_CODE
      ? process.env.MOCK_OTP_CODE : otpCode;
    const challenge:OtpChallenge={
      id,mobile,purpose,hashedOtp:finalOtp===otpCode?hashedOtp:bcrypt.hashSync(finalOtp,10),
      createdAt:Date.now(),expiresAt:Date.now()+OTP_EXPIRY_MS,attempts:0,
      deliveryState:sendToAccount?'pending':'decoy',
    };
    const previous=db.data.otpChallenges;
    db.data.otpChallenges=[...db.otpChallenges,challenge];
    if(saveVisibleMutation(()=>{db.data.otpChallenges=previous;})!=='committed'){
      // An uncertain replacement may already contain the pending verifier.
      // Neither outcome permits a provider call or returning a challenge ID.
      return res.status(500).json({success:false,error:'ثبت کد تأیید ناموفق بود؛ لطفاً دوباره تلاش کنید.'});
    }

    if(sendToAccount){
      try{await sendOtpSms(mobile,finalOtp,purpose);}
      catch{
        // A provider or history failure cannot activate a verifier. Remove
        // the pending row if possible; a retained row stays unusable.
        const before=db.data.otpChallenges;
        db.data.otpChallenges=db.otpChallenges.filter(row=>row.id!==id);
        saveVisibleMutation(()=>{db.data.otpChallenges=before;});
        return res.status(503).json({success:false,error:'ارسال پیامک در دسترس نیست؛ تنظیمات پنل پیامک و سرویس‌دهنده را بررسی کنید.'});
      }
      if(!db.otpChallenges.includes(challenge)||challenge.expiresAt<=Date.now()){
        return res.status(503).json({success:false,error:'اعتبار کد تأیید پایان یافته است؛ دوباره درخواست دهید.'});
      }
      challenge.deliveryState='accepted';
      if(saveVisibleMutation(()=>{challenge.deliveryState='pending';})!=='committed'){
        return res.status(503).json({success:false,error:'ثبت نتیجه ارسال قطعی نیست؛ پس از پایان اعتبار دوباره درخواست دهید.'});
      }
    }

    // Do NOT return the OTP code
    res.json({
      success: true,
      message: purpose === 'registration'
        ? 'کد تأیید ارسال شد.'
        : 'اگر حساب فعال و شرایط ارسال برقرار باشد، کد تأیید برای شماره واردشده ارسال می‌شود.',
      data: { challengeId: id },
    });
});

otpRouter.post('/verify', (req, res) => {
    if (pruneExpiredChallenges()) db.save();
    const body = req.body ?? {};
    let { challengeId, mobile, code, purpose } = body;

    if (
        typeof challengeId !== 'string' ||
        !challengeId.trim() ||
        typeof mobile !== 'string' ||
        typeof purpose !== 'string' ||
        !isSupportedOtpPurpose(purpose) ||
        (typeof code !== 'string' && typeof code !== 'number')
    ) {
        return res.status(400).json({ success: false, error: 'پارامترهای نامعتبر' });
    }

    mobile = normalizeIranianMobile(mobile);
    if (!/^09\d{9}$/.test(mobile) || !/^\d{6}$/.test(String(code))) {
        return res.status(400).json({ success: false, error: 'شماره موبایل یا کد تایید نامعتبر است.' });
    }
    
    // Registration codes are exchanged only during POST /auth/register. The
    // generic verify endpoint must not consume a code without creating an account.
    if (purpose === 'registration') {
        return res.status(400).json({ success: false, error: 'تأیید ثبت‌نام فقط در فرم ایجاد حساب انجام می‌شود.' });
    }
    const challenge = db.otpChallenges.find(c => c.id === challengeId && c.mobile === mobile);
    if (!challenge || !otpDeliveryAllowsVerification(challenge) || challenge.expiresAt <= Date.now() || challenge.consumedAt) {
        return res.status(400).json({ success: false, error: 'کد تایید نامعتبر یا منقضی شده است.' });
    }
    
    if (challenge.purpose !== purpose) {
         return res.status(400).json({ success: false, error: 'هدف کد تایید با درخواست همخوانی ندارد.' });
    }
    
    if (challenge.attempts >= 5) {
        return res.status(429).json({ success: false, error: 'تعداد دفعات مجاز به پایان رسیده است.' });
    }
    
    if (!bcrypt.compareSync(code.toString(), challenge.hashedOtp)) {
        const previousAttempts = challenge.attempts;
        challenge.attempts++;
        if(saveVisibleMutation(()=>{challenge.attempts=previousAttempts;})!=='committed'){
            return res.status(500).json({ success: false, error: 'ذخیرهٔ تلاش تأیید ناموفق بود.' });
        }
        return res.status(400).json({ success: false, error: 'کد تایید اشتباه است.' });
    }

    // Validate account state before consuming a login challenge. A successful
    // login has one durable write for both OTP consumption and its audit event.
    const user = challenge.purpose === 'login'
        ? db.users.find(u => normalizeIranianMobile(u.mobile) === mobile)
        : undefined;
    if (challenge.purpose === 'login' && (!user || user.deactivatedAt)) {
        return res.status(400).json({ success: false, error: 'کد تایید نامعتبر یا منقضی شده است.' });
    }

    if(user&&staffAccessBlocked(user)){
        // A verified OTP does not authorize an unapproved account.
        const old=challenge.consumedAt;
        challenge.consumedAt=Date.now();
        if(saveVisibleMutation(()=>{challenge.consumedAt=old;})!=='committed')return res.status(503).json({success:false,error:'ثبت تأیید کد ناموفق بود.'});
        res.setHeader('Cache-Control','private, no-store');
        return res.status(403).json({success:false,error:staffAccessMessage(user)});
    }
    const previousConsumedAt = challenge.consumedAt;
    const auditCount = db.auditLogs.length;
    challenge.consumedAt = Date.now();
    if (user) {
        db.auditLogs.push({
            id: `log-${crypto.randomUUID()}`,
            adminId: user.id,
            action: 'USER_LOGIN_OTP',
            entityType: 'USER',
            entityId: user.id,
            details: 'ورود با رمز یکبار مصرف',
            createdAt: new Date().toISOString()
        });
    }

    if(saveVisibleMutation(()=>{challenge.consumedAt=previousConsumedAt;db.auditLogs.splice(auditCount);})!=='committed'){
        return res.status(500).json({ success: false, error: 'ثبت تأیید کد ناموفق بود؛ لطفاً دوباره تلاش کنید.' });
    }

    if (user) {
        res.setHeader('Cache-Control','private, no-store');
        issueRefreshSession(req,res,user);
        const token = generateToken({ id: user.id, roles: user.roles, permissions: user.permissions });
        return res.json({
            success: true,
            data: {
                token,
                user: { id: user.id, mobile: user.mobile, name: user.name, roles: user.roles, mustChangePassword:!!user.mustChangePassword, permissions: user.permissions, demandScopes: user.roles.includes('admin')?(user.demandScopes||[]):[] }
            }
        });
    }

    res.json({ success: true, message: 'تایید شد.' });
});
