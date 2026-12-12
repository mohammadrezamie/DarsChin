export const pashoRoutes = ['/', '/help', '/demo', '/demo/student', '/demo/admin'] as const;
export type PashoRoute = typeof pashoRoutes[number];
export type PashoMood = 'welcome' | 'thinking' | 'idle';
export type PashoHelpTopic = 'offerings' | 'schedule' | 'registration' | 'recommendations' | 'passed' | 'demand' | 'support';
export type PashoCue = { mood: PashoMood; message: string };

export function isPashoPreviewEnabled(staticPreview: unknown, enabled: unknown, pathname: string): pathname is PashoRoute {
  return staticPreview === 'true' && enabled === 'true' && (pashoRoutes as readonly string[]).includes(pathname);
}
const cues: Record<PashoRoute, PashoCue> = {
  '/': { mood: 'welcome', message: 'سلام! من پاشوام. بیا ابزارهای برنامه‌ریزی دانشجویی رو با هم کشف کنیم.' },
  '/help': { mood: 'thinking', message: 'یکی از بخش‌های راهنما رو باز کن تا کنارت باشم.' },
  '/demo': { mood: 'thinking', message: 'اینجا می‌تونیم برنامه‌ریزی رو با داده‌های نمونه تمرین کنیم.' },
  '/demo/student': { mood: 'thinking', message: 'بیا مسیر درس‌ها و برنامه رو در محیط آزمایشی مرور کنیم. این ثبت‌نام رسمی نیست.' },
  '/demo/admin': { mood: 'idle', message: 'این محیط نمونهٔ مدیر گروهه؛ من آرام کنار راهنما می‌مونم.' },
};
const topics: Record<PashoHelpTopic, string> = {
  offerings: 'برای بررسی درس‌ها، مراحل همین راهنما رو دنبال کن.',
  schedule: 'برای مرور ساعت کلاس‌ها از راهنمای برنامهٔ هفتگی استفاده کن.',
  registration: 'صف ثبت برای آماده‌سازی است؛ ثبت نهایی در سامانهٔ رسمی دانشگاه انجام می‌شود.',
  recommendations: 'پیشنهادها رو با چارت معتبر و شرایط خودت بررسی کن.',
  passed: 'برای ثبت درس‌های گذرانده، مراحل همین راهنما رو ببین.',
  demand: 'اعلام نیاز، تضمین ارائه یا ثبت درس نیست.',
  support: 'در گزارش مشکل، رمز یا اطلاعات محرمانه ارسال نکن.',
};
export function getPashoCue(pathname: PashoRoute, topic?: PashoHelpTopic): PashoCue {
  if (pathname === '/help' && topic && Object.hasOwn(topics, topic)) return { mood: 'thinking', message: topics[topic] };
  return cues[pathname];
}
