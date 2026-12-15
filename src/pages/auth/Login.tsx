import { productIdentity } from '../../config/product-identity';
import { AuthPageFrame } from '../../components/AuthPageFrame';
import { AuthPreviewNotice, staticAuthPreview } from '../../components/AuthPreviewNotice';
import { isValidIranianMobileInput, normalizeIranianMobileInput } from '../../utils/iranian-mobile';
import { publicDemoEnabled } from '../../config/demo-availability';
import { isFrontendOnlyPreview } from '../../config/preview-boundary';
import { BrandWordmark } from '../../components/BrandWordmark';
import { BrandMark } from '../../components/BrandMark';
import React, { useRef, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { GuestHumanCheck } from '../../components/GuestHumanCheck';
import { demandSurveyPathAfterLogin } from '../../utils/demand-survey-link';

export const Login: React.FC = () => {
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const pending = useRef(false);
  const { login,logoutWarning } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (staticAuthPreview || pending.current) return;
    setError('');
    if (!isValidIranianMobileInput(mobile)) {
      setError('شماره موبایل نامعتبر است. (مثال: 09123456789)');
      return;
    }
    if (!captchaToken) {
      setError('ابتدا تأیید امنیتی را تکمیل کنید.');
      return;
    }
    if (password.length < 6) {
      setError('رمز عبور باید حداقل ۶ کاراکتر باشد.');
      return;
    }

    pending.current = true;
    setIsLoading(true);
    try {
      const result = await login(normalizeIranianMobileInput(mobile), password, captchaToken);
      if (result.success) {
        // Route by the authenticated user's role; never treat a result object as a boolean.
        const isAdmin = result.user?.roles?.includes('super-admin') ||
          result.user?.roles?.includes('admin') ||
          result.user?.permissions?.includes('admin.panel.access');
        navigate(isAdmin ? '/admin' : (demandSurveyPathAfterLogin(location.state) ?? '/dashboard'), { replace: true });
      } else {
        setError(result.error || 'شماره موبایل یا رمز عبور اشتباه است.');
      }
    } catch (err: any) {
      setError(err.message || 'خطایی رخ داد.');
    } finally {
      pending.current = false;
      setIsLoading(false);
      // Provider tokens are one-use; a failed password attempt needs a new challenge.
      setCaptchaToken('');
      setCaptchaAttempt(value => value + 1);
    }
  };

  return (
    <AuthPageFrame>
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Link to="/" aria-label={`صفحهٔ اصلی ${productIdentity.nameFa}`} className="mb-5 inline-flex items-center gap-3 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4">
          <BrandMark className="h-14 w-14" /><BrandWordmark className="text-xl" />
        </Link>
        <h2 className="mb-2 text-right text-2xl font-black leading-snug text-slate-900 dark:text-white sm:text-3xl">
          ورود به حساب کاربری
        </h2>
        <p className="text-right text-sm leading-7 text-slate-600 dark:text-slate-400">
          حساب کاربری ندارید؟{' '}
          <Link to="/register" className="dc-auth-link font-bold">
            ثبت‌نام کنید
          </Link>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="darschin-surface dc-auth-form bg-white px-4 py-6 sm:px-8 sm:py-8 dark:bg-slate-900">
          
          {logoutWarning&&<p role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">{logoutWarning}</p>}
          {error && (
            <div role="alert" className="mb-6 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-xl text-red-600 dark:text-red-400 text-sm font-medium">
              {error}
            </div>
          )}

          {staticAuthPreview ? <AuthPreviewNotice /> : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-mobile" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">شماره موبایل</label>
                <input id="login-mobile" type="tel" autoComplete="tel" inputMode="tel" dir="ltr"
                  value={mobile} disabled={isLoading} onChange={event=>setMobile(normalizeIranianMobileInput(event.target.value))}
                  className="darschin-field dc-auth-field" placeholder="09123456789" />
              </div>
              <div>
                <label htmlFor="login-password" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">رمز عبور</label>
                <input id="login-password" type="password" autoComplete="current-password" dir="ltr"
                  value={password} disabled={isLoading} onChange={event=>setPassword(event.target.value)}
                  className="darschin-field dc-auth-field" placeholder="••••••••" />
              </div>
              <GuestHumanCheck key={captchaAttempt} action="login" token={captchaToken} onToken={setCaptchaToken} />
              <button type="submit" disabled={isLoading}
                className="dc-primary-action flex min-h-12 w-full items-center justify-center px-4 text-sm font-bold focus-visible:ring-2 disabled:opacity-70">
                {isLoading ? <Loader2 aria-label="در حال ورود" className="h-5 w-5 animate-spin" /> : 'ورود'}
              </button>
              <Link to="/forgot-password" className="dc-auth-link inline-flex min-h-11 items-center text-sm font-medium">رمز عبور را فراموش کرده‌اید؟</Link>
            </form>
          )}

        </div>
      </div>
      {publicDemoEnabled && (
      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="dc-auth-demo rounded-2xl border p-4">
          <h3 className="text-base font-black text-teal-950 dark:text-teal-100">فقط می‌خواهی سایت را امتحان کنی؟</h3>
          <p className="mt-1 text-xs leading-6 text-teal-900 dark:text-teal-200">بدون شماره موبایل یا رمز وارد محیط آزمایشی شو. این حساب واقعی نیست و به سرور اطلاعات ارسال نمی‌کند.</p>
          <div className={`mt-3 grid gap-2 ${isFrontendOnlyPreview() ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <Link to="/demo/student" className="flex min-h-12 items-center justify-center rounded-xl dc-primary-action px-2 text-center text-sm font-bold text-white">ورود دمو دانشجو</Link>
            {!isFrontendOnlyPreview() && <Link to="/demo/admin" className="flex min-h-12 items-center justify-center rounded-xl dc-secondary-action px-2 text-center text-sm font-bold">ورود دمو مدیر</Link>}
          </div>
        </div>
      </div>
      )}
    </AuthPageFrame>
  );
};
