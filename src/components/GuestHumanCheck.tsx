import React, { useEffect, useId, useRef, useState } from 'react';
import { AuthPreviewNotice, staticAuthPreview } from './AuthPreviewNotice';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import { apiRequest } from '../utils/api';

type TurnstileAPI = {
  render: (element: HTMLElement, options: {
    sitekey: string; action: string; theme: string; size: string;
    callback: (token: string) => void;
    'expired-callback': () => void;
    'error-callback': () => void;
  }) => string;
  remove: (widget: string) => void;
  reset: (widget: string) => void;
};
declare global { interface Window { turnstile?: TurnstileAPI } }
let scriptLoad: Promise<void> | null = null;

function loadTurnstile() {
  if (typeof window === 'undefined') return Promise.reject(new Error('browser required'));
  if (window.turnstile) return Promise.resolve();
  if (!scriptLoad) scriptLoad = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    const fail = () => { clearTimeout(timeout); script.onload = null; script.onerror = null; script.remove(); reject(new Error('Widget unavailable')); };
    const timeout = setTimeout(fail, 15000);
    script.onload = () => {
      if (!window.turnstile) { fail(); return; }
      clearTimeout(timeout); resolve();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  }).catch(error => { scriptLoad = null; throw error; });
  return scriptLoad;
}

/**
 * A real human challenge on guest login/registration and OTP screens.
 * Turnstile is preferred when configured; otherwise we show the existing
 * first-party SVG CAPTCHA. The backend must verify either mode.
 */
type GuestHumanCheckProps = {
  action: 'login' | 'register' | 'otp';
  token: string;
  onToken: (token: string) => void;
};
export const GuestHumanCheck: React.FC<GuestHumanCheckProps> = props =>
  staticAuthPreview ? <AuthPreviewNotice /> : <LiveGuestHumanCheck {...props} />;

const LiveGuestHumanCheck: React.FC<GuestHumanCheckProps> = ({ action, token, onToken }) => {
  const container = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const [settings, setSettings] = useState<{ enabled:boolean; siteKey:string } | null>(null);
  const [configError, setConfigError] = useState(false);
  const [configRetry, setConfigRetry] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const [localCaptcha, setLocalCaptcha] = useState<{ id:string; svg:string } | null>(null);
  const [localAnswer, setLocalAnswer] = useState('');

  useEffect(() => {
    let alive = true;
    setConfigError(false);
    setSettings(null);
    onToken('');
    const controller = new AbortController();
    void apiRequest<{ enabled: boolean; siteKey: string }>('/api/security/challenge', {signal:controller.signal})
      .then(result => {
        if (!alive) return;
        if (result.success && result.data && typeof result.data.enabled === 'boolean' &&
          typeof result.data.siteKey === 'string' && (!result.data.enabled || Boolean(result.data.siteKey.trim()))) {
          setSettings(result.data);
        } else {
          setSettings(null);
          setConfigError(true); // No guessed or fake success on API failures.
        }
      }).catch(() => { if (alive) { setSettings(null); setConfigError(true); } });
    return () => { alive = false; controller.abort(); };
  }, [configRetry]);

  useEffect(() => {
    if (settings?.enabled !== false) return;
    let alive = true;
    setStatus('loading');
    setLocalCaptcha(null);
    setLocalAnswer('');
    onToken('');
    const controller = new AbortController();
    // Reuse the existing OTP image CAPTCHA endpoint; no third-party access needed.
    void apiRequest<{ id:string; svg:string }>(`/api/auth/otp/captcha/generate?action=${encodeURIComponent(action)}`, {signal:controller.signal})
      .then(result => {
        if (!alive) return;
        if (result.success && result.data &&
          typeof result.data.id === 'string' && typeof result.data.svg === 'string') {
          setLocalCaptcha(result.data);
          setStatus('ready');
        } else setStatus('error');
      }).catch(() => { if (alive) setStatus('error'); });
    return () => { alive = false; controller.abort(); };
  }, [settings?.enabled, action, retry]);

  useEffect(() => {
    if (!settings?.enabled) return;
    if (!settings.siteKey) { onToken(''); setStatus('error'); return; }
    let active = true, widget: string | null = null;
    setStatus('loading');
    onToken('');
    void loadTurnstile().then(() => {
      if (!active || !container.current || !window.turnstile) return;
      widget = window.turnstile.render(container.current, {
        sitekey: settings.siteKey, action, theme: 'auto', size: 'flexible',
        callback: value => { if (active) { onToken(value); setStatus('ready'); } },
        'expired-callback': () => { if (active) { onToken(''); setStatus('ready'); } },
        'error-callback': () => { if (active) { onToken(''); setStatus('error'); } },
      });
      setStatus('ready');
    }).catch(() => { if (active) setStatus('error'); });
    return () => {
      active = false;
      if (widget !== null) window.turnstile?.remove(widget);
    };
  }, [settings?.enabled, settings?.siteKey, action, retry]);

  const refresh = () => { onToken(''); setLocalCaptcha(null); setLocalAnswer(''); setStatus('loading'); setRetry(n => n + 1); };
  const localMode = settings?.enabled === false;
  return <section aria-labelledby={headingId} dir="rtl" className="dc-auth-challenge space-y-3 rounded-2xl border p-3">
    <h3 id={headingId} className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
      <ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-300" /> تأیید «من ربات نیستم»
    </h3>
    {!settings ? <div role={configError ? 'alert' : 'status'} className="space-y-2 text-sm leading-7 text-slate-700 dark:text-slate-300">
      {configError ? 'سرویس کپچا در دسترس نیست؛ بدون تأیید امنیتی ورود یا ثبت‌نام انجام نمی‌شود.' : 'در حال بارگذاری تأیید امنیتی…'}
      {configError && <button type="button" className="dc-secondary-action inline-flex min-h-11 items-center gap-2 px-3 text-xs font-bold" onClick={()=>setConfigRetry(n=>n+1)}><RefreshCw aria-hidden="true" className="h-4 w-4"/> تلاش مجدد</button>}
    </div> : <>
    {localMode ? <>
      {localCaptcha && <>
        <div className="flex flex-wrap items-center gap-3">
          <div className="max-w-full overflow-hidden rounded-lg bg-white p-2">
            <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(localCaptcha.svg)}`}
              alt="تصویر کد امنیتی؛ حروف تصویر را در کادر زیر وارد کنید" draggable={false}
              onError={()=>{onToken('');setLocalCaptcha(null);setLocalAnswer('');setStatus('error');}}
              className="h-[65px] max-w-full object-contain" />
          </div>
          <button type="button" onClick={refresh}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-600">
            <RefreshCw className="h-4 w-4" /> تصویر جدید
          </button>
        </div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
          کد داخل تصویر را بنویس
          <input dir="ltr" type="text" autoComplete="off" maxLength={12} value={localAnswer}
            onChange={event => {
              const value = event.target.value.replace(/\s/g, '');
              setLocalAnswer(value);
              onToken(value ? `local:${localCaptcha.id}:${value}` : '');
            }}
            className="darschin-field mt-2 w-full text-base" placeholder="کد امنیتی" />
        </label>
      </>}
    </> : <div ref={container} className="min-h-[65px] min-w-0 max-w-full" />}
    {status === 'error' && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-200">
      <span>بارگذاری تأیید انسان ناموفق بود. اتصال این سرویس را بررسی کن.</span>
      <button type="button" onClick={refresh} className="flex min-h-11 items-center gap-2 rounded-lg border border-rose-200 px-3">
        <RefreshCw className="h-4 w-4" /> تلاش مجدد
      </button>
    </div>}
    {status === 'loading' && <p role="status" className="text-xs text-slate-500 dark:text-slate-300">در حال بارگذاری تأیید امنیتی…</p>}
    {status === 'ready' && !token && <p className="text-xs text-slate-500 dark:text-slate-300">تأیید را تکمیل کن؛ ورود بدون پاسخ معتبر پذیرفته نمی‌شود.</p>}
    </>}
  </section>;
};
