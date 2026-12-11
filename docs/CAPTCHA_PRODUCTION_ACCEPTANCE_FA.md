# گیت عملیاتی «من ربات نیستم» در درس‌چین

**تاریخ:** ۲۰۲۶/۱۰/۲۶  
**دامنه:** فقط مخزن `mohammadrezamie/DarsChin`. سایر مخازن، حساب‌های واقعی، VPS و DNS دست‌نخورده‌اند.  
**هدف:** فرم عمومی واقعاً توسط سرور محافظت شود، حتی زمانی که کاربر ایران به سرویس خارجی دسترسی ندارد.

## دو حالت واقعی، بدون تیک ظاهری و جعلی

| پیکربندی | فرم ورود/ثبت‌نام | بازیابی با OTP |
| --- | --- | --- |
| `TURNSTILE_ENABLED=false` | تصویر SVG محلی با شناسهٔ تصادفی، اقدام ثبت‌شده، کد ورودی کاربر، پایان اعتبار ۵ دقیقه، سقف ۵ تلاش و مصرف فقط یک‌بار | تصویر SVG محلی و اعتبارسنجی اجباری پیش از ایجاد چالش OTP |
| `TURNSTILE_ENABLED=true` | ویجت واقعی Cloudflare Turnstile و تأیید سرور با Siteverify، `action` و `hostname` دقیق | همان ویجت با اقدام `otp`؛ بدون عبور خودکار در خطای سرویس‌دهنده |

- مسیر تولید محلی: `GET /api/auth/otp/captcha/generate?action=login|register|otp`؛ نتیجه فقط `id` و SVG است. درخواست اقدام نامعتبر **۴۰۰** است، پاسخ `no-store` دارد، و پاسخ/کد صحیح عمداً به مرورگر ارسال نمی‌شود.
- CAPTCHA ورود قابل مصرف در ثبت‌نام نیست؛ CAPTCHA پیامک هم جای CAPTCHA ورود را نمی‌گیرد. `action` ذخیره‌شده توسط سرور بررسی می‌شود؛ فرم مهمان بدون CAPTCHA یا با پاسخ تکراری **۴۰۳** است.
- تصویر SVG در ورود، ثبت‌نام و بازیابی با `img` از دادهٔ تصویر داخلی نمایش داده می‌شود، نه تزریق `innerHTML`. کنترل دریافت ناموفق وضعیت خطا/تلاش مجدد دارد.
- توکن Turnstile طبق مستندات رسمی **حداکثر ۳۰۰ ثانیه** اعتبار و فقط **یک مصرف** دارد و باید در Siteverify اعتبارسنجی شود. کلید آزمایشی در production ممنوع است. مرجع: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- فعال‌کردن Turnstile نیازمند **کلید عمومی و خصوصی واقعی خود درس‌چین** و `TURNSTILE_ALLOWED_HOSTNAMES` مطابق دامنه‌هاست؛ هیچ کلیدی از مخزن یا سامانهٔ دیگری کپی نمی‌شود.
- اگر اینترنت/سرویس خارجی در ایران کار نکند، از قبل باید حالت محلی را به‌صورت واضح و با `TURNSTILE_ENABLED=false` انتخاب کرد؛ خرابی Turnstile هنگام اجرا **سبب دورزدن خودکار CAPTCHA نمی‌شود**.

## گیت کیفیت این شاخه

- تست‌های واقعی برای درخواست بدون کپچا، خطای اقدام، OTP به‌جای ثبت‌نام، ورود/ثبت‌نام، مصرف یک‌باره، انقضا، محدودیت تلاش، Siteverify و دسترسی شبکه نوشته شده‌اند.
- `scripts/smoke-api.cjs` در **حالت production با پایگاه‌دادهٔ مصنوعی ایزوله** می‌آزماید ورود بدون کپچا ۴۰۳ شود؛ سپس پاسخ محلی صادر و اعتبارسنجی شده، ورود کاربر ساختگی موفق و تکرار همان چالش ۴۰۳ شود. جواب تصویر فقط در fixture موقتی همان تست خوانده می‌شود، هرگز در لاگ نوشته نمی‌شود.
- سندهای وضعیت تست و SHA باید در توضیح PR ثبت شوند؛ **سبزشدن Vercel به‌تنهایی اثبات عملکرد Express یا پیامک نیست**.

## وابستگی‌های ضروری پیش از پذیرش دانشجوی واقعی

1. روی دامنهٔ نهایی، API همان‌مبدأ به Express با HTTPS و پاسخ JSON واقعی متصل باشد. در Preview صرفاً استاتیک، چالش عمداً نمی‌تواند معتبر شود.
2. حفاظت در برابر ارسال انبوه درخواست با rate limit سطح پروکسی و IP واقعیِ قابل اعتماد، پایش وضعیت CAPTCHA و آزمون ایران انجام شود؛ شمار درخواست و محل ذخیرهٔ چالش باید برای افزایش ظرفیت بررسی شوند.
3. پایگاه‌دادهٔ فعلی JSON و چالش‌های محلی آن مناسب **یک فرایند/پایلوت کوچک** هستند؛ برای چند instance یا مقیاس تجاری، storage مشترک با مصرف اتمیک، انقضای TTL، و rate limit مشترک ضروری است. ارتقای RAM به‌تنهایی این محدودیت را رفع نمی‌کند.
4. در بازیابی، علاوه بر CAPTCHA، ارسال/دریافت OTP واقعی از سرویس پیامک باید با اطلاعات محرمانهٔ خصوصی، محدودیت تلاش و وضعیت شکست آزمایش شود. حالت log پیامک واقعی تحویل نمی‌دهد.
5. آزمون دستی TalkBack/VoiceOver و روش دسترس‌پذیر جایگزین برای دانشجوی دارای محدودیت بینایی لازم است؛ کپچای تصویری صرف به‌تنهایی پوشش دسترس‌پذیری کامل ندارد.
6. قبل از انتشار، آزمون مرورگرهای ایران، موبایل واقعی، timeout، قطع اینترنت، مرورگر خصوصی و امنیت تعداد تلاش‌ها مستقل اجرا شود.

**مرزهای تغییر:** هیچ مخزن دیگری، تنظیمات تولید، دیتابیس کاربران واقعی یا کلید خصوصی تغییر نکرده است.

## تکمیل حفاظتی بعد از PR #35 — ۲۰۲۶/۱۰/۲۶

برای جلوگیری از صدور انبوه CAPTCHA و درخواست‌های ناشناسِ زیاد، middleware مستقل `express-rate-limit@8.7.1` برای ایجاد تصویر، ورود، ثبت‌نام و ارسال OTP با کنترل IP دارای IPv6 /56 اضافه شده است. ثبت‌نام همگانی هنوز نیازمند تأیید مالکیت شماره و پایش NAT دانشگاه است. شرح سهمیه‌ها، پروکسی مورداعتماد، مرور انقضا و برنامهٔ store مشترک در [گیت API مهمان و استارت سرویس](GUEST_API_ABUSE_STARTUP_GATE_FA.md) است. راه‌اندازی واقعی VPS و ارسال SMS واقعی با این اصلاح انجام نشده‌اند.

## مکمل امنیت ثبت‌نام — ۲۷ اکتبر ۲۰۲۶

حل CAPTCHA **تأیید مالکیت شمارهٔ موبایل نیست**. برای پایلوت حساب‌های واقعی، بعد از آماده‌شدن ارائه‌دهندهٔ پیامک، کلید `DARSCHYN_REGISTRATION_OTP_REQUIRED=true` را فقط روی env اختصاصی درس‌چین قرار دهید. دو مرحلهٔ امنیتی مستقل‌اند: برای درخواست کد تأیید از چالش `otp` و برای ایجاد حساب از چالش `register` استفاده می‌شود. OTP ثبت‌نام برای همان شماره، با انقضای دو دقیقه، حداکثر پنج تلاش و مصرف فقط یک بار در سرور کنترل می‌شود. `SMS_PROVIDER=log` در production **هرگز** به‌عنوان تحویل واقعی پذیرفته نمی‌شود. جزئیات در [گیت تأیید مالکیت شماره](VERIFIED_REGISTRATION_FA.md).

## December 11, 2026: public preview CAPTCHA incident (#484)

Fresh public GET to https://dars-chin.vercel.app/api/security/challenge returned HTTP 404 HTML (Vercel NOT_FOUND). Vercel project metadata identifies a Vite deployment at main 4e2e5d8e92faf1c82723038cc4bccf16fa89bd14. The checked-in frontend rewrites do not expose Express guest endpoints. GitHub Pages intentionally disables live API access. The old login mounted the challenge only after a separate phone step. Both explain absent CAPTCHA; actual final-domain Express routing/configuration is not confirmed.

Candidate changes: one-screen login, real challenge region from initial render, bounded provider script load, retry on configuration/image errors, explicit static preview notice with no real account fields, registration settings retry and missing-token guard. Isolated browser smoke tests use disposable accounts only and verify first-screen configuration failure and retry, real SVG, UI missing-token prevention, independent backend missing-token rejection, wrong answer, refresh, valid login and role/invitation flow. Static previews never simulate a challenge. No server validation, rate limit, secret, domain or deployment change. The final live origin still requires same-origin HTTPS Express routing and verification; for an Iran pilot prefer the explicitly configured local mode if the external provider is unreliable. Do not invent a fallback token or proxy hostname. The user must separately authorize any production change.

Graphify current main/index 4e2e5d8e92faf1c82723038cc4bccf16fa89bd14; rank_files, GuestHumanCheck neighbors (Login, Register, ForgotPassword, AuthModal, API client) and Login tests_for (weak only) inspected with exact source. Corrected integrated candidate previously passed all four gates; this new head must pass again. The owner incident is recorded in #484, with the candidate on #482. No real credentials or secret were accessed.
