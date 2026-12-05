# بازطراحی لندینگ و مسیر روشن دانشجو — ۶ آذر ۱۴۰۵

**OWN-LANDING-024 · اولویت P0 · وضعیت: طراحی و معیار پذیرش؛ منتظر بازبینی بصری مالک.** پیگیری: [Issue #142](https://github.com/mohammadrezamie/DarsChin/issues/142).

## مسئله‌ای که مالک اعلام کرده

لندینگ فعلی از نظر فضای دانشجویی گنگ است و در یک نگاه توضیح نمی‌دهد دانشجو دقیقاً چه کاری با درس‌چین انجام می‌دهد. ظاهر باید حرفه‌ای، مدرن، فناوری‌محور اما مینیمال و آرام باشد. پالت یشمی/زعفرانی و گرادیان‌های رنگی سنگین رد شده‌اند؛ مبنای فعلی سفید/خاکستری با آبی دانشگاهی محدود و سرمه‌ای در تم تاریک است. رنگ‌های تأییدشدهٔ فعلی: `#2455A6`، `#FFFFFF`، `#F5F7FA` و `#17253C`. آموزشیار مسیر قدیمی است؛ معیار درگاه فعلی دانشگاه است، اما درس‌چین نباید به نام/URL/API یک درگاه خاص قفل شود.

## پیام اصلی

پیشنهاد محتوایی برای بازبینی مالک:

**«قبل از انتخاب واحد، مسیر ترمت را روشن کن.»**

درس‌چین به دانشجو کمک می‌کند چارت مرتبط با رشته و ورودی خود را ببیند، وضعیت دروس و پیش‌نیازها را بفهمد، درخواست درس ثبت کند، گزینه‌ها را از نظر تداخل بررسی کند و برنامهٔ شخصی بسازد. درس‌چین به‌جای سامانهٔ رسمی دانشگاه انتخاب واحد قطعی انجام نمی‌دهد، مگر آنکه در آینده اتصال رسمی و مجاز به‌طور مستقل اثبات شود.

## صفحه باید در ۱۰ ثانیه سه پرسش را پاسخ دهد

1. این محصول برای چه کسی است؟ دانشجو و مدیر گروه/مدیر آموزشی.
2. چه مسئله‌ای را حل می‌کند؟ سردرگمی در چارت، درس‌های قابل اخذ، تقاضای درس و تداخل برنامه.
3. از کجا شروع کنم؟ CTA روشن «ورود دانشجو»/«ساخت حساب دانشجو» و مسیر مستقل «ورود مدیر گروه»؛ دمو فقط با برچسب «دادهٔ آزمایشی».

## ساختار پیشنهادی لندینگ

1. **هدر خلوت:** برند، «برای دانشجو»، «برای مدیر گروه»، «راهنما»، تم؛ ورود و CTA اصلی.
2. **Hero:** یک وعدهٔ واقعی، یک توضیح دوخطی، CTA اصلی و ثانویه؛ کنار آن یک تصویر واقعی از جریان محصول (نه mock تزئینی نامرتبط). برچسب روشن نمونه/دمو.
3. **مسیر دانشجو — ۵ گام:** (۱) انتخاب دانشگاه/واحد/مقطع/رشته/ورودی، (۲) نمایش چارت معتبر و گرایش، (۳) بررسی وضعیت دروس/پیش‌نیازها و ثبت تقاضای نیازسنجی، (۴) ساخت/مقایسهٔ برنامه‌های بدون تداخل، (۵) خروجی صف شخصی و مراجعه به درگاه رسمی دانشگاه برای اقدام نهایی.
4. **مسیر مدیر گروه:** تعریف/ورود چارت مصوب و نسخه‌بندی، افزودن شاخهٔ گرایش، برنامهٔ پیشنهادی اختیاری، نیازسنجی چندورودی، گروه‌های واقعی و الگوچینی کمترین روز.
5. **نمای واقعی محصول:** تصویرهای قابل فهم از پنل دانشجو و مدیر، با دادهٔ مصنوعی و اشارهٔ صریح به حالت دمو؛ نمونهٔ ترم پیشنهادی را از برنامهٔ مصوب بصری جدا کن.
6. **اعتماد و شفافیت:** منبع چارت، نسخه/سال ورودی، زمان آخرین بازبینی، منشأ دادهٔ گروه‌ها، وضعیت اتصال درگاه، محدودیت‌ها و حریم خصوصی.
7. **پرسش‌های متداول کوتاه:** آیا درس‌چین جایگزین معیار است؟ خیر. آیا انتخاب واحد رسمی انجام می‌دهد؟ خیر، مگر اتصال رسمی تأیید شود. اگر برنامهٔ پیشنهادی نداریم چه؟ چارت و بقیهٔ قابلیت‌ها همچنان کار می‌کنند. آیا گروه واقعی تضمین می‌شود؟ فقط در صورت دادهٔ معتبر همان نیمسال.
8. **Footer:** درباره، راهنما، حریم خصوصی، تماس، وضعیت سرویس و لینک‌های رسمی قابل پیکربندی.

## مدل تنظیم‌پذیر درگاه دانشگاه

درگاه فعلی معیار است؛ اما UI نباید نام «معیار» را در متن‌های ثابت و چندین کامپوننت تکرار کند. یک پیکربندی مرکزی برای provider لازم است: نام نمایشی، URL رسمی، وضعیت (manual/unverified/verified/disabled)، روش‌های ورودی مجاز (manual/file/connector)، راهنمای دانشجو و تاریخ آخرین تأیید. این پیکربندی فقط متن و مسیر مجاز را کنترل می‌کند؛ از آن API یا اتصال خودکار استنتاج نمی‌شود. جایگزینی درگاه آینده باید بدون بازنویسی موتور چارت و برنامه‌ریزی انجام شود.

## اصول طراحی و لحن

- آبی دانشگاهی `#2455A6` برای اقدام اصلی؛ زمینهٔ سفید `#FFFFFF` و خاکستری روشن `#F5F7FA`؛ سرمه‌ای `#17253C` برای تم شب. بدون گرادیان چندرنگ و کارت‌های رنگی انباشته. نسبت کنتراست محاسبه‌شده برای آبی/سفید ۷٫۱۸:۱، آبی/خاکستری ۶٫۶۹:۱ و سرمه‌ای/سفید ۱۵٫۳۷:۱ است؛ این فقط زوج‌های رنگی مذکور را پوشش می‌دهد و جای آزمون کل اجزای UI را نمی‌گیرد.
- یک Hero، یک CTA غالب، تیترهای کوتاه و فاصلهٔ کافی. به‌جای نمایش هم‌زمان تمام امکانات، مسیر دانشجو را مرحله‌ای روایت کن.
- متن از زبان دانشجو: «چارت من»، «چه درس‌هایی را می‌توانم بردارم؟»، «کدام درس‌ها تداخل دارند؟» نه اصطلاحات داخلی موتور.
- مدیر گروه مسیر جداگانه و حرفه‌ای ببیند؛ قابلیت‌های مدیر نباید دانشجو را سردرگم کند.
- موبایل اول، RTL صحیح، فونت محلی، زوم ۲۰۰٪، کنتراست WCAG 2.2 AA و کاهش حرکت.
- از اعداد، آمار، تعداد دانشگاه/کاربر و ادعای هوشمندی/اتصال زنده بدون دادهٔ قابل اثبات استفاده نشود.

## آزمون پذیرش

- تست ۵ ثانیه‌ای با دانشجوی ناآشنا: بتواند بگوید درس‌چین چه کاری می‌کند و کجا باید شروع کند.
- دانشجو بتواند در موبایل مسیر ۵ گام را دنبال کند و بداند چه چیز رسمی/چه چیز پیشنهادی/چه چیز آزمایشی است.
- مدیر گروه از همان صفحه مسیر مدیریت چارت و الگوچینی را پیدا کند، بدون اینکه دانشجو مجبور به دیدن جزئیات مدیریتی باشد.
- تمام CTAها به مقصد واقعی و مجاز برسند؛ دمو و دادهٔ آزمایشی برچسب واضح داشته باشند.
- اشاره به آموزشیار در محتوای جاری وجود نداشته باشد؛ نام و URL معیار فقط از پیکربندی provider بیاید.
- preview روی SHA دقیق، ۳۲۰/۳۹۰/۷۶۸/۱۴۴۰، روز/شب، مرورگر موبایل و کاهش حرکت؛ تأیید بصری مالک پیش از ادعای تکمیل.

**مرز فعلی:** این سند نیازمندی و طراحی محتواست؛ هنوز لندینگ در این PR تغییر نکرده و نمونه‌های فایل مالک دریافت نشده‌اند.


## December 6, 2026 — visual comfort correction

Owner feedback (#294) supersedes the earlier strict palette requirement: university blue is an accent, not a restriction. The proposed implementation uses a neutral light canvas `#F5F7FA`, white surfaces, graphite dark canvas `#171C24`, elevated dark surfaces `#222A36`, subdued text and a muted blue accent. Remove the conflicting jade/saffron gradients and unnecessary glow. Semantic success, warning and error colors remain independent. Existing legacy teal brand utilities map to blue to keep shared screens coherent; review any exceptional categorical uses. Browser chrome, app shell and PWA metadata use the same palette. Core text contrast and rendered theme checks are included; full component-level visual/contrast review and owner acceptance remain open. No live deployment is claimed.


### Liquid Glass refinement

The owner explicitly requested a richer visual language and Apple-inspired Liquid Glass. This iteration uses bounded translucent navigation and landing panels, inset highlights, restrained optical shadows, blue/violet/aqua accents and a shared original vector logo representing a book and arranged course tiles. Data-heavy cards remain opaque. Reduced-transparency, higher-contrast, print and mobile fallbacks are included. The bundled variable Persian font remains in use with a refined heading hierarchy; a distinct licensed display typeface and optional text-free illustration are future review items. This is a web approximation, not Apple's native rendering engine. Previous CI failure details: four tests pinned the old palette and the browser compared `#fff` to `#ffffff`; assertions now verify the new palette and normalize short hex notation. New-head CI and actual visual review remain pending.


### Preferred concept and text-free artwork policy

The owner prefers the second brand concept: layered course/term tiles topped with a graduation cap, blue/violet/aqua glass and a small gold accent. The initial production-friendly vector reinterpretation replaces the provisional icon on this review branch; the owner has not yet approved the final logo. The Persian wordmark is real Unicode text with locally hosted type, not image-generated lettering. All future generated imagery must be free of text; overlay labels, headings, numbers and controls as live text. Reuse local scalable assets, provide reduced-motion alternatives, and keep interactive controls semantic. No generated raster assets or new typeface binaries are introduced in this slice.


### Product positioning correction and tactile glass controls

Owner clarification: demand is an urgent departmental delivery milestone, not the main product story. The public landing now leads with the academic planning suite (curriculum, rules, recommendations, schedule, records and registration preparation) and places demand as a compact supporting module after the main showcases. Demand functionality and access control are unchanged. Shared action controls use tinted translucent fills, capsule geometry, rim reflection, depth and restrained press feedback, with solid contrast fallbacks. This is an optical CSS web approximation rather than Apple's native refraction engine. No new raster art or typeface in this change. Exact-head CI and live visual review remain pending; do not promote to production.
