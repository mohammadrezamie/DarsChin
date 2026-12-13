import type { StudentWorkspaceId } from '../utils/student-workspace-navigation';
import { companionName } from './companion-name';

export const pashoRoutes = ['/', '/help', '/demo', '/demo/student'] as const;
// Historical admin cue remains readable for compatibility, but is never mounted.
export type PashoRoute = typeof pashoRoutes[number] | '/demo/admin';
export type PashoMood = 'welcome' | 'thinking' | 'idle' | 'guide' | 'review' | 'celebrate';
export type PashoHelpTopic = 'offerings' | 'schedule' | 'registration' | 'recommendations' | 'passed' | 'demand' | 'support';
export type PashoCue = { mood: PashoMood; message: string };

export function isPashoPreviewEnabled(staticPreview: unknown, enabled: unknown, pathname: string): pathname is PashoRoute {
  return staticPreview === 'true' && enabled === 'true' && (pashoRoutes as readonly string[]).includes(pathname);
}
const cues: Record<PashoRoute, PashoCue> = {
  '/': { mood: 'welcome', message: 'سلام! من '+companionName.fa+' هستم. بیا ابزارهای برنامه‌ریزی دانشجویی رو با هم کشف کنیم.' },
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

export type PashoJourneyStage = 'profile' | 'history' | 'limits' | 'courses' | 'groups' | 'week' | 'queue' | 'offerings' | 'recommendations' | 'wishlist' | 'registration' | 'demand' | 'support';
export function getPashoJourneyStage(step:number, reviewingWeek:boolean):PashoJourneyStage|undefined {
  if(![0,1,2,3,4,5,6].includes(step))return undefined;
  if(reviewingWeek&&(step===5||step===6))return 'week';
  switch(step){
    case 0:return 'profile';
    case 1:return 'history';
    case 2:return 'limits';
    case 3:case 4:return 'courses';
    case 5:return 'groups';
    case 6:return 'queue';
  }
}
/** Presentation only: committed workspace takes precedence over saved journey.
 * No profile, course identifiers, grades or records cross this boundary. */
export function getPashoDisplayedStage(workspace:StudentWorkspaceId,step:number,reviewingWeek:boolean,registrationStage:'courses'|'preferences',editingConfirmedCourses=false):PashoJourneyStage {
  switch(workspace){
    case 'offerings': return step===0?'profile':step===2?'limits':'offerings';
    case 'schedule': return 'week';
    case 'passed': return 'history';
    case 'recommendations': return 'recommendations';
    case 'wishlist': return 'wishlist';
    case 'demand': return 'demand';
    case 'support': return 'support';
    case 'registration':
      if(reviewingWeek&&(step===5||step===6))return 'week';
      if(editingConfirmedCourses||registrationStage==='courses')return 'courses';
      return step===5?'groups':step===6?'queue':'registration';
  }
}
const journeyCues:Record<PashoJourneyStage,PashoCue>={
  profile:{mood:'guide',message:'بیا اول پروندهٔ تحصیلی رو مرور کنیم؛ اطلاعات نمونه تأیید دانشگاه نیست.'},
  history:{mood:'guide',message:'درس‌هایی رو که واقعاً گذروندی در سوابق بررسی کن.'},
  limits:{mood:'review',message:'شرایط این نیمسال رو از تحلیل همین بخش بررسی کن؛ من سقف واحد تعیین نمی‌کنم.'},
  courses:{mood:'guide',message:'بیا درس‌ها و پیشنهادهای همین صفحه رو مرور کنیم.'},
  groups:{mood:'guide',message:'استاد و ساعت گروه‌های منتخب رو در همین بخش بررسی کن.'},
  week:{mood:'review',message:'بیا جدول هفتگی و زمان کلاس‌ها رو مرور کنیم؛ این پیام تأیید نبودن تداخل نیست.'},
  queue:{mood:'review',message:'به صف ثبت رسیدیم! ترتیب و کدها رو بررسی کن؛ ثبت رسمی هنوز در سامانهٔ دانشگاه انجام می‌شه.'},
  offerings:{mood:'thinking',message:'گروه‌های ارائه‌شده و شرایط هر درس رو در همین بخش بررسی کن.'},
  recommendations:{mood:'thinking',message:'پیشنهادها رو با چارت معتبر، شرایط آموزشی و برنامهٔ خودت مقایسه کن.'},
  wishlist:{mood:'guide',message:'درس‌هایی که می‌خوای بعداً بررسی کنی در سبد علاقه‌مندی قرار می‌گیرن؛ این ثبت درس نیست.'},
  registration:{mood:'guide',message:'درس‌ها و گروه‌های مورد نظرت رو مرور کن؛ ثبت رسمی در سامانهٔ دانشگاه انجام می‌شه.'},
  demand:{mood:'review',message:'فرم نیازسنجی رو بررسی کن؛ اعلام نیاز، تضمین ارائه یا ثبت درس نیست.'},
  support:{mood:'guide',message:'راهنما و گزارش مشکل اینجاست؛ رمز یا اطلاعات محرمانه ارسال نکن.'},
};
export function getPashoJourneyCue(pathname:PashoRoute,stage?:PashoJourneyStage):PashoCue|undefined {
  return pathname==='/demo/student'&&stage&&Object.hasOwn(journeyCues,stage)?journeyCues[stage]:undefined;
}
