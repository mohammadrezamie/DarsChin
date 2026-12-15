import {vahedchiProduct} from '../../brand/vahedchi-preview';
import {AuthProgress,AuthPasswordInput,AuthError,useAuthSubmission,useAuthStepFocus,useAuthFeedback} from '../../components/AuthEntryControls';
import {normalizeAuthOtp} from '../../utils/auth-entry-input';
import { brandCopy } from '../../brand/brand-identity';
import { AuthPageFrame } from '../../components/AuthPageFrame';
import { BrandWordmark } from '../../components/BrandWordmark';
import { BrandMark } from '../../components/BrandMark';
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate, Link } from 'react-router-dom';
import { UserPlus, Loader2 } from 'lucide-react';
import { apiRequest } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { GuestHumanCheck } from '../../components/GuestHumanCheck';
import { isValidIranianMobileInput, normalizeIranianMobileInput } from '../../utils/iranian-mobile';

export const Register: React.FC = () => {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const {error,setError,rejectField,clearField,fieldProps}=useAuthFeedback();
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const {busy:isLoading,begin,finish,lock}=useAuthSubmission();
  const [configRetry,setConfigRetry]=useState(0),[configFailed,setConfigFailed]=useState(false);
  const [otpRequired, setOtpRequired] = useState<boolean | null>(null);
  const [otpChallengeId, setOtpChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifiedMobile, setVerifiedMobile] = useState('');
  const [otpCaptchaToken, setOtpCaptchaToken] = useState('');
  const [otpCaptchaAttempt, setOtpCaptchaAttempt] = useState(0);
  const { register } = useAuth();
  const navigate = useNavigate();
  useAuthStepFocus(otpChallengeId?2:1,otpChallengeId?'registration-otp':'register-mobile');

  useEffect(() => {
    let active = true;
    setConfigFailed(false);setOtpRequired(null);setError('');
    void apiRequest<{ registrationOtpRequired: boolean }>('/api/security/challenge').then(result => {
      if (!active) return;
      if (!result.success || typeof result.data?.registrationOtpRequired !== 'boolean') {
        setConfigFailed(true);setError('تنظیمات تأیید شماره از سرور دریافت نشد. اتصال را بررسی و دوباره تلاش کنید.');
        return;
      }
      setOtpRequired(result.data.registrationOtpRequired);
    }).catch(() => {
      if (active) {setConfigFailed(true);setError('دریافت تنظیمات امنیتی ناموفق بود؛ دوباره تلاش کنید.');}
    });
    return () => { active = false; };
  }, [configRetry]);

  const handleMobileChange = (value: string) => {
    if(lock.current.pending)return;
    const normalized = normalizeIranianMobileInput(value);
    setMobile(normalized);clearField('register-mobile');
    if (otpChallengeId && normalized !== verifiedMobile) {
      clearField('registration-otp');
      setVerifiedMobile('');setCaptchaToken('');setCaptchaAttempt(n=>n+1);
      setOtpChallengeId('');
      setOtpCode('');
      setOtpCaptchaToken('');
      setOtpCaptchaAttempt(attempt => attempt + 1);
    }
  };

  const requestRegistrationOtp = async (e: React.FormEvent) => {
    e.preventDefault();if(lock.current.pending)return;
    setError('');
    if(otpRequired!==true||otpChallengeId)return;
    if (!isValidIranianMobileInput(mobile)) return rejectField('register-mobile','شماره موبایل معتبر وارد کنید.');
    if (!otpCaptchaToken) return setError('کد امنیتی را وارد کنید.');
    if(!begin())return;
    try {
      const result = await apiRequest<{ challengeId: string }>('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ mobile, purpose: 'registration', captchaToken: otpCaptchaToken }),
      });
      if (!result.success || !result.data?.challengeId) {
        setError(result.error || 'ارسال کد تأیید انجام نشد.');
        return;
      }
      setVerifiedMobile(mobile);
      setOtpChallengeId(result.data.challengeId);
      setOtpCode('');
    } catch {
      setError('ارتباط با سرویس پیامک برقرار نشد. مجدداً تلاش کنید.');
    } finally {
      setOtpCaptchaToken('');
      setOtpCaptchaAttempt(attempt => attempt + 1);
      finish();
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();if(lock.current.pending)return;
    setError('');

    if (otpRequired === null) return setError('دریافت تنظیمات امنیتی هنوز تکمیل نشده است.');
    if (otpRequired && (!otpChallengeId || verifiedMobile !== mobile || !/^\d{6}$/.test(otpCode))) {
      return otpChallengeId&&verifiedMobile===mobile?rejectField('registration-otp','کد پیامکی باید شش رقم باشد.'):setError('ابتدا کد پیامکی تأیید شماره موبایل را دریافت و وارد کنید.');
    }
    if (!name.trim()) return rejectField('register-name','نام و نام خانوادگی الزامی است.');
    if (!isValidIranianMobileInput(mobile)) return rejectField('register-mobile','شماره موبایل نامعتبر است.');
    if (password.length < 6) return rejectField('register-password','رمز عبور باید حداقل ۶ کاراکتر باشد.');

    if(!begin())return;
    try {
      const res = await register(mobile, password, name, undefined, captchaToken,
        otpRequired ? otpChallengeId : undefined, otpRequired ? otpCode : undefined);

      if (res.success) {
        // Registration returns an authenticated session; do not immediately
        // submit a second password login that would require a second captcha.
        navigate('/dashboard');
      } else {
        setError(res.error || 'خطایی رخ داد.');
      }
    } catch (err: any) {
      setError(err.message || 'ارتباط با سرور برقرار نشد.');
    } finally {
      finish();
      // Provider tokens are one-use; a failed password attempt needs a new challenge.
      setCaptchaToken('');
      setCaptchaAttempt(value => value + 1);
    }
  };

  return (
    <AuthPageFrame>
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        {!vahedchiProduct&&<Link to="/" aria-label={brandCopy("صفحهٔ اصلی درس‌چین")} className="mb-5 inline-flex items-center gap-3 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4">
          <BrandMark className="h-14 w-14" /><BrandWordmark className="text-xl" />
        </Link>}
        <h1 className="mb-2 text-right text-2xl font-black leading-snug text-slate-900 dark:text-white sm:text-3xl">
          ایجاد حساب دانشجویی
        </h1>
        <p className="text-right text-sm leading-7 text-slate-600 dark:text-slate-400">
          قبلاً ثبت‌نام کرده‌اید؟{' '}
          <Link to="/login" className="dc-auth-link font-bold">
            وارد شوید
          </Link>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="darschin-surface dc-auth-form bg-white px-4 py-6 sm:px-8 sm:py-8 dark:bg-slate-900">
          
          <AuthProgress steps={otpRequired?['اطلاعات حساب','تأیید شماره و ثبت‌نام']:['ایجاد و تأیید حساب']} current={otpChallengeId?1:0}/>
          <AuthError message={error}/>
          {otpRequired===null&&<div className="vh-auth-config mb-4 rounded-xl border border-slate-200 p-3 text-sm leading-7 dark:border-slate-700">{configFailed?<button type="button" className="dc-secondary-action min-h-11 rounded-lg px-3 font-bold" onClick={()=>setConfigRetry(n=>n+1)}>دریافت دوباره تنظیمات امنیتی</button>:<p role="status">در حال دریافت تنظیمات امنیتی…</p>}</div>}

          <motion.form 
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={otpRequired && !otpChallengeId ? requestRegistrationOtp : handleRegister} 
            className="space-y-6" aria-busy={isLoading}
          >
            <div>
              <label htmlFor="register-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                نام و نام خانوادگی
              </label>
              <input
                id="register-name" {...fieldProps("register-name")} type="text" autoComplete="name" disabled={isLoading}
                value={name}
                onChange={(e) => {setName(e.target.value);clearField('register-name');}}
                className="darschin-field dc-auth-field"
                placeholder="علی محمدی"
              />
            </div>

            <div>
              <label htmlFor="register-mobile" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                شماره موبایل
              </label>
              <input
                id="register-mobile" {...fieldProps("register-mobile")} type="tel" autoComplete="tel" inputMode="tel" disabled={isLoading}
                dir="ltr"
                value={mobile}
                onChange={(e) => handleMobileChange(e.target.value)}
                className="darschin-field dc-auth-field"
                placeholder="09123456789"
              />
            </div>

            <div>
              <label htmlFor="register-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                رمز عبور
              </label>
              <AuthPasswordInput label="رمز عبور" id="register-password" {...fieldProps("register-password")} autoComplete="new-password" disabled={isLoading}
                dir="ltr"
                value={password}
                onChange={(e) => {setPassword(e.target.value);clearField('register-password');}}
                className="darschin-field dc-auth-field"
                placeholder="••••••••"
              />
            </div>

            {otpRequired && otpChallengeId && (
              <div className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-900 dark:bg-teal-950/30">
                <label htmlFor="registration-otp" className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                  کد شش‌رقمی پیامک‌شده به شماره <bdi dir="ltr">{verifiedMobile}</bdi>
                </label>
                <input id="registration-otp" {...fieldProps("registration-otp")} aria-describedby={fieldProps("registration-otp")["aria-describedby"]?"registration-otp-help auth-form-error":"registration-otp-help"} type="text" dir="ltr" inputMode="numeric"
                  autoComplete="one-time-code" maxLength={6} value={otpCode} disabled={isLoading}
                  onChange={event => {setOtpCode(normalizeAuthOtp(event.target.value));clearField('registration-otp');}}
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-center tracking-[0.4em] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                <p id="registration-otp-help" className="text-xs leading-6 text-slate-600 dark:text-slate-400">
                  این کد دو دقیقه اعتبار دارد. برای شمارهٔ دیگر یا دریافت مجدد، از مرحلهٔ تأیید شماره شروع کنید.
                </p>
                <button type="button" disabled={isLoading} className="min-h-11 text-sm font-semibold text-teal-800 dark:text-teal-300"
                  onClick={() => { if(lock.current.pending)return;setVerifiedMobile('');setOtpChallengeId('');setOtpCode('');setCaptchaToken('');setCaptchaAttempt(n=>n+1);setOtpCaptchaToken('');setOtpCaptchaAttempt(n=>n+1);setError(''); }}>
                  دریافت کد جدید
                </button>
              </div>
            )}
            {otpRequired===null?null:otpRequired && !otpChallengeId
              ? <GuestHumanCheck key={'otp-'+otpCaptchaAttempt} action="otp" token={otpCaptchaToken} onToken={setOtpCaptchaToken} disabled={isLoading} />
              : <GuestHumanCheck key={'register-'+captchaAttempt} action="register" token={captchaToken} onToken={setCaptchaToken} disabled={isLoading} />
            }
            <button
              type="submit"
              disabled={isLoading || otpRequired === null}
              className="w-full flex min-h-12 items-center justify-center py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-bold text-white dc-primary-action focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-600 transition-colors disabled:opacity-70"
            >
              {isLoading ? <><Loader2 className="w-5 h-5 animate-spin inline-block" aria-hidden="true"/> در حال بررسی…</> : otpRequired && !otpChallengeId ? 'دریافت کد تأیید شماره' : 'ثبت‌نام'}
            </button>
          </motion.form>
        </div>
      </div>
    </AuthPageFrame>
  );
};
