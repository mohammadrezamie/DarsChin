## Mandatory cohesive development batches (owner directive, December 10, 2026)

**OWN-BATCH-DEVELOPMENT-20261210 — Binding across the entire DarsChin repository.** Develop substantial, coherent product or architecture improvements in each normal work cycle instead of repeatedly making tiny edits and triggering full test gates. A continuation request authorizes advancing the selected milestone as far as safely possible in the current session, not stopping after the first small change.

- Start with the highest-priority milestone, current GitHub/Graphify evidence, dependencies and measurable acceptance criteria. Combine related implementation, integration, UX, tests and documentation into one reviewable end-to-end batch.
- Complete the batch before pushing its candidate for comprehensive CI. Prefer one atomic candidate push and one coordinated set of parallel quality, API, browser, security and relevant research gates. Write tests alongside implementation; use cheap targeted checks when needed to prevent defects, not a full pipeline after every minor edit.
- Do not deliberately fragment a coherent deliverable into micro-PRs, repeated CI runs, or chat-only checkpoints. Do not start another tiny change simply because a gate is running; inspect independent milestone work or consolidate the next coherent batch without canceling necessary evidence.
- Size is measured by a meaningful capability or milestone, not arbitrary line counts or unrelated changes. Keep the scope reviewable and reversible. A narrow urgent security, data-integrity, release-blocking or CI-failure correction may be isolated; record why.
- Quality, privacy, academic approval, Graphify, exact-head verification, branch protection, rollback and separate production authorization remain mandatory. Never skip or weaken a gate, hide failures, or merge an unverified sensitive change to satisfy this cadence. When a batch fails, diagnose and group related fixes, then rerun the necessary gates on the corrected candidate.

This supersedes historical guidance favoring small PRs or per-edit full verification where it conflicts with the batch cadence. See [development guide](docs/DEVELOPMENT.md#cohesive-development-batches) and [owner decision log](docs/OWNER_DECISIONS_FA.md#own-batch-development-20261210-cohesive-development-batches).

## Mandatory Graphify workflow (owner directive, December 9, 2026)

Every development task must use Graphify for the DarsChin repository before editing. Check graph statistics and indexed commit against current GitHub HEAD; inspect affected files/symbols, dependencies, impact and linked tests as appropriate. Confirm graph findings against exact source, especially when the index is behind or edges are inferred. Record indexed SHA, queries, findings, limitations and verification in the PR; consult Graphify PR review when available. Graphify is not a substitute for exact-head tests, security checks, or human review. If unavailable, record the blocker and restore access before proceeding with code changes; do not silently bypass this requirement. Do not query or change unrelated repositories or publish private data. GitHub remains the authoritative decision log.

> **Current owner decision (December 2, 2026):** Write new GitHub documentation, PRs, issues, and development records in English. Keep the application, user-facing help, and fixtures Persian-first and RTL. Follow the [GitHub publication policy](docs/GITHUB_PUBLICATION_LANGUAGE.md). The existing Persian operational rules below still apply; this supersedes only their older GitHub publication-language instruction.


# AGENTS.md — دستورالعمل ثابت توسعهٔ درس‌چین

> **P0 مشترک دو ریپو / 2026-10-26:** [مرزبندی استقرار GitHub روی VPS مشترک و حادثهٔ سرویس](docs/SHARED_VPS_GITHUB_OPERATIONS_2026-10-26_FA.md) را قبل از هر دستور VPS بخوانید. درس‌چین بعد از نصب ۵۵ بار restart شد و health شکست خورد؛ عبارت موفقیت installer معتبر نیست. کاربر خواهان ثبت دستورهای مشترک در **هر دو** ریپوست. قاعدهٔ فقط-خواندنی‌بودن تکین برای **توسعهٔ عملکرد درس‌چین** باقی است؛ ثبت *اسناد امنیتی هم‌سروری* در مخزن تکین فقط بر اساس مجوز صریح صاحب هر دو پروژه مجاز است. هیچ اجرای استقرار/تغییر config روی تکین مجاز نمی‌شود.

> این پرونده برای همهٔ توسعه‌دهندگان و دستیارهای کدنویسی است. **قبل از هر تغییر**، آن را همراه با [دفتر تصمیمات مالک](docs/OWNER_DECISIONS_FA.md)، [راهنمای اصلی](docs/MASTER_PROMPT.md) و [فرایند توسعه](docs/DEVELOPMENT.md) بخوانید. چت یا حافظهٔ دستیار جایگزین GitHub نیست.

## تعهد دائمی امنیت، پیش‌نیاز تمام کارها

**پرسش مالک «من چه کار کنم؟ / کارهای امنیتی مانده چیست؟»:** پیش از هر پاسخ، فایل [چک‌لیست مرحله‌به‌مرحلهٔ شخصی مالک](docs/OWNER_SECURITY_ACTION_CHECKLIST_FA.md) را دوباره بخوان، وضعیت فعلی GitHub/Issue #4 را بررسی کن و اقدامات باز را به ترتیب با مسیر دقیق UI و معیار پذیرش توضیح بده. بدون مدرک هیچ گزینه‌ای را تکمیل‌شده فرض نکن؛ هیچ مقدار Secret را در GitHub Public ثبت نکن.


**برای کارهای امنیتی و اقدام‌های تنها-مالک، سند [ممیزی جامع و اقدام‌های امنیتی مالک](docs/SECURITY_COMPREHENSIVE_AUDIT_AND_OWNER_ACTIONS_20261101_FA.md) را نیز بخوانید.** کد از سمت دستیار قابل اصلاح است ولی تنظیم Ruleset/Rotation/Support با مدرک جداگانه لازم است. سبز بودن تست‌ها به معنای بستن حادثه نیست.

**پیش از هر ویرایش، [منشور دائمی امنیت درس‌چین](docs/PERMANENT_SECURITY_POLICY_FA.md) را بخوانید و گیت‌های آن را رعایت کنید.** هر باگ امنیتی P0 است؛ انتشار رمز/داده، دورزدن مجوز، حذف تست محافظتی یا تغییر production بدون تأیید ممنوع است. `SECURITY.md` و [پروندهٔ Incident باز](docs/SECURITY_INCIDENT_RUNBOOK_20261101_FA.md) نیز لازم‌اند. در PR حتماً تهدید، حداقل دسترسی، خطای دیسک، محرمانگی، تست SHA و rollback را پاسخ دهید. اسکن فایل‌های HEAD یا سبزشدن CI به‌تنهایی گواه پاکی تاریخچه نیست.

## ۱. قرارداد غیرقابل فراموشی: ثبت همهٔ دستورها در GitHub

- **هر خواسته، دستور، اولویت، ایدهٔ پذیرفته‌شده، برنامهٔ توسعه، تغییر تصمیم، اشکال گزارش‌شده و شرط جدیدی که مالک دربارهٔ درس‌چین مطرح می‌کند باید در مخزن GitHub ثبت شود.** حتی وقتی هنوز پیاده نشده، صرفاً شفاهی مطرح شده یا انجامش به آینده موکول شده است.
- به محض دریافت تصمیم تازه، یک یادداشت **تاریخ‌دار** در `docs/OWNER_DECISIONS_FA.md` اضافه یا وضعیت تصمیم مرتبط را به‌روز کنید. موضوع، متن خلاصهٔ خواسته، محدوده، اولویت، وضعیت واقعی (درخواست‌شده/درحال‌پیاده‌سازی/تست‌نشده/تأییدشده/منتشرشده)، مستندات تکمیلی، PR/Issue/Commit مرتبط و موارد نیازمند پرسش را درج کنید.
- وقتی جزئیات طولانی است، سند مشخصی در `docs/` بنویسید و در دفتر تصمیمات و `docs/INDEX.md` به آن پیوند بدهید. تغییرات محصول/معماری/امنیت/تست/UX باید علاوه بر کد، مستند شوند.
- **هیچ خواسته‌ای را صرفاً به علت قدیمی‌شدن پاک نکنید.** اگر دستور جدید جایگزین دستور قبلی شد، هردو باقی بمانند و با «جایگزین‌شده با»/«آخرین تصمیم معتبر» ارتباط داشته باشند؛ اسناد متناقض را با ارجاع صریح به تصمیم جدید اصلاح کنید.
- ثبت روی یک شاخهٔ GitHub با ثبت در `main` متفاوت است: هنگام گزارش، صریح بگویید کدام مورد فقط روی شاخه/PR است و کدام واقعاً merge شده. وضعیت تست، CI، Vercel، استقرار و پذیرش نهایی را حدس نزنید.
- کار را حتی با نبود تست اجراشده ثبت کنید، اما **تغییر حساس بدون گذر از کنترل کیفیت واقعی ادغام نشود**. هر بار پاسخ‌دادن به مالک، تغییرات ثبت‌شده و آنچه هنوز ثبت/ادغام/تأیید نشده روشن باشد.
- دادهٔ هویتی دانشجویان، خروجی خصوصی، رمز، شمارهٔ شخصی، توکن یا متن محرمانه را در اسناد، PR، Issue، لاگ یا fixture عمومی کپی نکنید؛ فقط خلاصهٔ غیرحساس نیازمندی را ثبت کنید.

## ۲. مرزهای دسترسی و تغییر

- **مخزن `mohammadrezamie/tnacompany` فقط خواندنی است.** برای الگوبرداری از طراحی، امنیت یا Local Gate می‌توان آن را مطالعه کرد؛ هیچ عملیات نوشتن، Issue، PR، Commit، Branch، کامنت یا پیکربندی در تکین مجاز نیست.
- مخزن هدف توسعه `mohammadrezamie/DarsChin` است. هر قابلیت ابتدا در شاخهٔ کوتاه‌عمر و PR قابل بازبینی پیاده شود. پس از merge و تأیید، شاخهٔ تمام‌شده طبق امکانات مجاز پاک‌سازی شود. شاخه‌های بی‌هدف انباشته نشوند.
- `main` مرجع نسخهٔ پذیرفته‌شده است؛ دموی Vercel یا یک بیلد READY به‌تنهایی اثبات کارکرد Express، داده، موبایل واقعی و امنیت نیست.
- هیچ عملیات destructive روی سرور، دیتابیس واقعی یا نسخهٔ فروش بدون اجازه و پلن بازگشت انجام ندهید. تست‌ها باید با دادهٔ **مصنوعی و محیط ایزوله** اجرا شوند.

## ۳. کیفیت مقدم بر سرعت

- هدف محصول، استفادهٔ واقعی و فروش است؛ **تمیزی کد، ساختار، آزمون‌پذیری، امنیت و تجربهٔ کاربری بر سرعت پیاده‌سازی اولویت دارند.**
- با محدودیت GitHub Actions، الگوی `Local Gate` مخصوص همین TypeScript/React/Express پروژه را به کار ببرید: تست سریع، TypeScript/Vitest، اعتبارسنجی ساختار، بیلد، API smoke و در صورت تغییر رابط تست مرورگر/موبایل. خروجی هر مرحله و SHA دقیق باید پیش از merge ثبت شود. **وجود اسکریپت مساوی با اجرای آن نیست.**
- اولویت اجرایی پایلوت، **نیازسنجی قابل‌استفاده برای مدیر گروه** طی حدود ۲ تا ۳ هفتهٔ پس از دستور ۲۰۲۶/۱۰/۲۵ است؛ زمان‌بندی هدف است نه وعدهٔ انتشار. امنیت، مجوزهای دادهٔ فردی، گزارش دانشجومحور و تفکیک ورودی‌ها مقدم بر امکانات جانبی‌اند.

## دستورهای جاری مرجع چارت و تجربهٔ دانشجو — ۶ آذر ۱۴۰۵

- پیش از هر تغییر در مدل/فرم چارت، [مرجع وزارت علوم و واردکردن فایل](docs/MINISTRY_CURRICULUM_SOURCE_AND_IMPORT_FA.md) را بخوانید. برنامهٔ مرجع، چارت اجرایی، برنامهٔ پیشنهادی اختیاری و ارائهٔ واقعی درس چهار مفهوم جدا هستند. چهار نمونهٔ مالک دریافت شده‌اند؛ نتیجهٔ بررسی در سند فوق ثبت است. واحدها، روابط، آستانه‌ها و سهمیه‌های انتخابی باید به نسخه/رشته/مقطع/گرایش/ورودی وابسته باشند. قبل از تأیید دامنه و قواعد، هیچ چارت/قانون رسمی جدید seed نکنید.
- پیش از هر تغییر لندینگ/صفحهٔ اول، [مسیر روشن دانشجو](docs/LANDING_STUDENT_JOURNEY_REDESIGN_FA.md) را بخوانید. نام و نشانی درگاه دانشگاه باید از provider قابل پیکربندی بیاید؛ آموزشیار مرجع جاری نیست؛ اتصال معیار تا اثبات API/مجوز نباید زنده ادعا شود.

## ۴. نیازمندی‌های قطعی محصول در برابر قوانین در انتظار تأیید

- مدیر باید بتواند یک فرم نیازسنجی برای یک، چند یا تمام ورودی‌های یک حوزهٔ مجاز بسازد و پاسخ‌ها را بر اساس **چارت صحیح هر ورودی** بررسی کند؛ گرایش مشخصات اختیاری دانشجوست، نه سد دسترسی عمومی. گزارش مدیر هم آمار درس و هم **فهرست هر دانشجو، دروس درخواست‌شدهٔ او، ورودی و خوداظهاری فارغ‌التحصیلی** را با کنترل دسترسی مجزا نمایش دهد.
- تنظیم شروط دروس باید ساده و ردیفی باشد: صفر یا چند پیش‌نیاز و هم‌نیاز، شرط حداقل تعداد واحد پاس‌شده، و ترکیب‌های منطقی؛ نیازمند واردکردن JSON خام نباشد. این‌ها **قابلیت مدل/ویرایشگر** هستند، نه تأیید آستانه‌ها و تبصره‌های رسمی دانشگاه.
- دربارهٔ قوانین واقعی واحد علوم و تحقیقات، کارشناسی مهندسی برق و هر درس، به‌ویژه پروژه، کارآموزی، مردودی، معادلسازی، ترم آخر و گرایش: **هیچ مصوبه یا استثنایی را از خود نسازید**. ثبت پرسش‌ها و تأیید موردبه‌مورد مالک در `docs/ACADEMIC_RULES_INTAKE_FA.md` ضروری است؛ تا تأیید، ادعای مجازبودن قطعی نکنید.
- سابقهٔ تصمیم‌ها و اولویت‌های دقیق در [دفتر تصمیمات](docs/OWNER_DECISIONS_FA.md) است. هر دستور جدید باید آن دفتر را نیز به‌روز کند.

## ۵. چک‌لیست پایان هر نوبت

1. آیا **تمام** خواسته‌ها و تغییر اولویت‌های جدید مالک با وضعیت دقیق در GitHub ثبت شده‌اند؟
2. آیا سند فنی، UX، آزمون و برنامهٔ مرتبط به‌روز و به دفتر تصمیمات پیوند شده است؟
3. Does the PR deliver a coherent milestone with an explanation, exact-head test evidence and verification limitations, following OWN-BATCH-DEVELOPMENT-20261210?
4. آیا دستور جدید با تصمیم قبلی تناقض دارد؟ اگر دارد، جایگزینی را صریح ثبت کرده‌ایم؟
5. آیا مخزن تکین واقعاً دست‌نخورده، اطلاعات خصوصی محفوظ و شاخه‌ها کنترل‌شده مانده‌اند؟


## ۶. تصمیم قطعی متن‌باز و مرزبندی سرور مالک (۲۰۲۶/۱۱/۰۱)

- ریپوی اصلی DarsChin به درخواست مالک **Public و متن‌باز** می‌ماند. قابل clone و نصب روی سرور مستقل است؛ بازگشت به Private یا ساخت مخزن دوم به‌عنوان راه‌حل پیش‌فرض مجاز نیست.
- دادهٔ اصلی، رمزها، JWT، کلید SMS و تنظیمات شخصی هیچ‌گاه وارد Git نشوند. سرور مالک همان checkout اصلی و دادهٔ پایدار خارج Git را استفاده می‌کند؛ نه دو کدبیس متفاوت.
- حالت اختیاری `owner_only` برای API سرور مالک به‌معنی خصوصی‌کردن سورس یا demo استاتیک نیست. اجرا و اعمال تنظیمات واقعی مستلزم هماهنگی اپراتور VPS است.
- هیچ History Rewrite/Force Push بدون برنامهٔ تأییدشدهٔ backup، روابط PR و حفظ اتصال سرور؛ رفع نشت اطلاعات گذشته از طریق rotate/revoke مستقل از عمومی‌ماندن سورس پیگیری شود.
- مرجع: [OWN-068](docs/OWNER_DECISIONS_FA.md) و [راهنمای نصب متن‌باز](docs/SELF_HOSTING_OPEN_SOURCE_FA.md).


> **تکمیل OWN-CURRICULUM-SOURCE-025:** هیچ تعداد ثابت نیمسال، طول دوره، واحد فارغ‌التحصیلی یا نوع بسته برای همهٔ مقاطع فرض نشود. برنامهٔ پیشنهادی مستقل و اختیاری است. ضوابط وزارت علوم، دانشگاه و گروه از نظر نسخه، زمان اثر و دامنه تفکیک شوند؛ تعارض یا استثنا بدون تأیید فعال نشود.
