import { productIdentity } from '../../config/product-identity';
import { BrandMark } from '../../components/BrandMark';
import { AuthPageFrame } from '../../components/AuthPageFrame';
import { AuthPreviewNotice, staticAuthPreview } from '../../components/AuthPreviewNotice';
import { BrandWordmark } from '../../components/BrandWordmark';
import React, { useState, useRef } from 'react';
import { motion } from 'motion/react';
import { useNavigate, Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { apiRequest } from '../../utils/api';
import { GuestHumanCheck } from '../../components/GuestHumanCheck';
import { isValidIranianMobileInput, normalizeIranianMobileInput } from '../../utils/iranian-mobile';

export const ForgotPassword: React.FC = () => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mobile, setMobile] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [otpCode, setOtpCode] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const pending=useRef(false);
  const begin=()=>{
    if(staticAuthPreview || pending.current)return false;
    pending.current=true;
    setIsLoading(true);
    return true;
  };
  const finish=()=>{pending.current=false;setIsLoading(false);};
  const restart=()=>{
    if(pending.current)return;
    setChallengeId('');
    setOtpCode('');
    setNewPassword('');
    setCaptchaToken('');
    setCaptchaAttempt(n=>n+1);
    setError('');
    setStep(1);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!isValidIranianMobileInput(mobile)) return setError('شماره موبایل نامعتبر است.');
    if (!captchaToken) return setError('لطفاً کد امنیتی را وارد کنید.');

    if(!begin())return;
    try {
      const res = await apiRequest('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ mobile, purpose: 'password_recovery', captchaToken }),
      });

      if (res.success && typeof res.data?.challengeId==='string' && res.data.challengeId) {
        setChallengeId(res.data.challengeId);
        setOtpCode('');
        setStep(2);
      } else {
        setError(res.error || 'دریافت کد تأیید انجام نشد.');
      }
    } catch {
      setError('خطا در ارتباط با سرور.');
    } finally {
      setCaptchaToken('');
      setCaptchaAttempt(n=>n+1);
      finish();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!challengeId || !/^\d{6}$/.test(otpCode)) return setError('کد تایید باید ۶ رقم باشد.');

    if(!begin())return;
    try {
      const res = await apiRequest('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ mobile, challengeId, code: otpCode, purpose: 'password_recovery' }),
      });

      if (res.success) {
        setStep(3);
      } else {
        setError(res.error || 'کد تایید اشتباه است.');
      }
    } catch {
      setError('خطا در ارتباط با سرور.');
    } finally {
      finish();
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!challengeId || newPassword.trim().length < 6) return setError('رمز عبور باید حداقل ۶ کاراکتر باشد.');

    if(!begin())return;
    try {
      const res = await apiRequest('/api/auth/recover-password', {
        method: 'POST',
        body: JSON.stringify({ mobile, newPassword, otpChallengeId: challengeId }),
      });

      if (res.success) {
        navigate('/login');
      } else {
        setError(res.error || 'خطایی رخ داد.');
      }
    } catch {
      setError('خطا در ارتباط با سرور.');
    } finally {
      finish();
    }
  };

  return (
    <AuthPageFrame>
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Link to="/" aria-label={`صفحهٔ اصلی ${productIdentity.nameFa}`} className="mb-5 inline-flex items-center gap-3 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4">
          <BrandMark className="h-14 w-14" /><BrandWordmark className="text-xl" />
        </Link>
        <h2 className="mb-2 text-right text-2xl font-black leading-snug text-slate-900 dark:text-white sm:text-3xl">
          بازیابی رمز عبور
        </h2>
        <p className="text-right text-sm leading-7 text-slate-600 dark:text-slate-400">
          به خاطر آوردید؟{' '}
          <Link to="/login" className="dc-auth-link font-bold">
            وارد شوید
          </Link>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="darschin-surface dc-auth-form bg-white px-4 py-6 sm:px-8 sm:py-8 dark:bg-slate-900">
          
          {error && (
            <div role="alert" className="mb-6 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-xl text-red-600 dark:text-red-400 text-sm font-medium">
              {error}
            </div>
          )}

          {staticAuthPreview ? <AuthPreviewNotice /> : <>
          {step === 1 && (
            <motion.form initial={{ opacity: 0 }} animate={{ opacity: 1 }} onSubmit={handleSendOtp} className="space-y-6">
              <div>
                <label htmlFor="recover-mobile" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">شماره موبایل</label>
                <input id="recover-mobile" type="tel" dir="ltr" value={mobile} disabled={isLoading} autoComplete="tel" inputMode="tel" onChange={(e) => setMobile(normalizeIranianMobileInput(e.target.value))} className="darschin-field dc-auth-field" placeholder="09123456789" />
              </div>
              
              <GuestHumanCheck key={captchaAttempt} action="otp" token={captchaToken} onToken={setCaptchaToken} />

              <button type="submit" disabled={isLoading} className="w-full py-3 px-4 rounded-xl text-white dc-primary-action font-bold focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-70">
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'دریافت کد تایید'}
              </button>
            </motion.form>
          )}

          {step === 2 && (
            <motion.form initial={{ opacity: 0 }} animate={{ opacity: 1 }} onSubmit={handleVerifyOtp} className="space-y-6">
              <div>
                <label htmlFor="recover-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">کد پیامک شده به {mobile}</label>
                <input id="recover-otp" type="text" dir="ltr" value={otpCode} disabled={isLoading} autoComplete="one-time-code" inputMode="numeric" onChange={(e) => setOtpCode(e.target.value.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0)).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660)).replace(/[^0-9]/g,'').slice(0,6))} className="w-full px-4 py-3 text-center tracking-widest text-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-teal-600 dark:text-white" placeholder="------" maxLength={6} autoFocus />
              </div>
              <button type="submit" disabled={isLoading} className="w-full py-3 px-4 rounded-xl text-white dc-primary-action font-bold focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-70">
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'تایید کد'}
              </button>
            </motion.form>
          )}

          {step === 3 && (
            <motion.form initial={{ opacity: 0 }} animate={{ opacity: 1 }} onSubmit={handleResetPassword} className="space-y-6">
              <div>
                <label htmlFor="recover-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">رمز عبور جدید</label>
                <input id="recover-password" type="password" dir="ltr" value={newPassword} disabled={isLoading} autoComplete="new-password" onChange={(e) => setNewPassword(e.target.value)} className="darschin-field dc-auth-field" placeholder="••••••••" autoFocus />
              </div>
              <button type="submit" disabled={isLoading} className="w-full py-3 px-4 rounded-xl text-white dc-primary-action font-bold focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-70">
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'بروزرسانی رمز عبور'}
              </button>
            </motion.form>
          )}
          {step!==1&&<button type="button" disabled={isLoading} onClick={restart}
            className="mt-4 min-h-11 w-full rounded-xl border border-slate-300 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">
            شروع دوباره بازیابی
          </button>}</>}

        </div>
      </div>
    </AuthPageFrame>
  );
};
